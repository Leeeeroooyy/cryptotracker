// Globální proměnné a cache 
let allCoins = [];
let displayedCoins = [];
let favourites = [];
let currentPage = 1;
let coinsPerPage = 24;
let currentTab = 'all'; // all | favourites
const cache = {};

const coinsContainer = document.getElementById('coins-container');
const loader = document.getElementById('loader');
const searchInput = document.getElementById('search');
const sortSelect = document.getElementById('sort');
const pagination = document.getElementById('pagination-controls');
const tabBtns = document.querySelectorAll('.tab-btn');
const themeToggleBtn = document.getElementById('theme-toggle');

// Univerzální fetch s ochranou proti 429 a s cachováním
async function fetchWithRetry(url, options = {}, retries = 5, backoff = 1000) {
    if ((!options.method || options.method === "GET") && cache[url]) {
        return cache[url];
    }
    try {
        const response = await fetch(url, options);
        if (!response.ok) {
            if (response.status === 429 && retries > 0) {
                await new Promise(res => setTimeout(res, backoff));
                return fetchWithRetry(url, options, retries - 1, backoff * 2);
            } else {
                throw new Error(`Error: Status ${response.status}`);
            }
        }
        const data = await response.json();
        if ((!options.method || options.method === "GET")) {
            cache[url] = data;
        }
        return data;
    } catch (error) {
        if (retries > 0) {
            await new Promise(res => setTimeout(res, backoff));
            return fetchWithRetry(url, options, retries - 1, backoff * 2);
        } else {
            throw error;
        }
    }
}

// --- Favorites ---
function loadFavourites() {
    const stored = localStorage.getItem('crypto_favourites');
    favourites = stored ? JSON.parse(stored) : [];
}

function saveFavourites() {
    localStorage.setItem('crypto_favourites', JSON.stringify(favourites));
}

function toggleFavourite(id) {
    const idx = favourites.indexOf(id);
    if (idx > -1) {
        favourites.splice(idx, 1);
    } else {
        favourites.push(id);
    }
    saveFavourites();
    render();
}

// Získávání kryptoměn pomocí CoinGecko
async function loadCoins() {
    showLoader(true);
    try {
        // Maximální počet na stránku
        const url = `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=100&page=1&sparkline=false&locale=cs`;
        allCoins = await fetchWithRetry(url);
        filterAndSort();
    } catch (error) {
        alert(error.message);
    } finally {
        showLoader(false);
    }
}

// Filtrování, vyhledávání, řazení
function filterAndSort() {
    let filtered = [...allCoins];

    // Tab: favourites only
    if (currentTab === 'favourites') {
        filtered = filtered.filter(c => favourites.includes(c.id));
    }

    // Vyhledávání
    const query = searchInput.value.trim().toLowerCase();
    if (query) {
        filtered = filtered.filter(c =>
            c.name.toLowerCase().includes(query) ||
            c.symbol.toLowerCase().includes(query)
        );
    }

    // Sorting
    switch (sortSelect.value) {
        case 'market_cap:desc':
            filtered.sort((a, b) => b.market_cap - a.market_cap);
            break;
        case 'market_cap:asc':
            filtered.sort((a, b) => a.market_cap - b.market_cap);
            break;
        case 'price:desc':
            filtered.sort((a, b) => b.current_price - a.current_price);
            break;
        case 'price:asc':
            filtered.sort((a, b) => a.current_price - b.current_price);
            break;
        case 'name:asc':
            filtered.sort((a, b) => a.name.localeCompare(b.name));
            break;
        case 'name:desc':
            filtered.sort((a, b) => b.name.localeCompare(a.name));
            break;
    }

    displayedCoins = filtered;
    currentPage = 1;
    render();
}

// Vykreslování 
function render() {
    // Pagination logic
    const total = displayedCoins.length;
    const totalPages = Math.max(1, Math.ceil(total / coinsPerPage));
    const page = Math.min(currentPage, totalPages);
    const startIdx = (page - 1) * coinsPerPage;
    const endIdx = Math.min(startIdx + coinsPerPage, total);
    const coinsToShow = displayedCoins.slice(startIdx, endIdx);

    // Render coins
    coinsContainer.innerHTML = '';
    if (coinsToShow.length === 0) {
        coinsContainer.innerHTML = `<div style="grid-column: 1 / -1; text-align:center; padding:2rem;">Žádné měny nenalezeny.</div>`;
        pagination.innerHTML = '';
        return;
    }
    for (const coin of coinsToShow) {
        const card = createCoinCard(coin);
        coinsContainer.appendChild(card);
    }
    renderPagination(page, totalPages);
}

// Vytvoření karty měny 
function createCoinCard(coin) {
    const card = document.createElement('div');
    card.className = 'coin-card';

    // Horní část karty
    card.innerHTML = `
      <div class="coin-header">
        <div class="left">
            <img src="${coin.image}" alt="${coin.symbol}" style="width:32px; height:32px; margin-right:.75rem;">
            <span class="name">${coin.name}</span>
            <span class="symbol">${coin.symbol.toUpperCase()}</span>
        </div>
        <div>
            <button class="fav-btn" aria-label="Oblíbené">
              ${favourites.includes(coin.id) ? '★' : '☆'}
            </button>
        </div>
      </div>
      <div class="coin-body">
        <span class="price">$${coin.current_price.toLocaleString()}</span>
        <span class="market-cap">MC: $${(coin.market_cap || 0).toLocaleString()}</span>
        <span class="change ${coin.price_change_percentage_24h >= 0 ? 'positive' : 'negative'}">
          ${coin.price_change_percentage_24h?.toFixed(2) ?? '0'}%
        </span>
      </div>
      <div class="coin-actions">
        <button class="details-btn">Detaily</button>
      </div>
    `;

    // Tlačítko oblíbených
    card.querySelector('.fav-btn').onclick = () => toggleFavourite(coin.id);

    // Tlačítko detailů
    card.querySelector('.details-btn').onclick = () => openModal(coin);

    return card;
}

// Stránkování
function renderPagination(page, totalPages) {
    pagination.innerHTML = '';
    if (totalPages <= 1) return;
    const prev = document.createElement('button');
    prev.textContent = '←';
    prev.disabled = page <= 1;
    prev.onclick = () => {
        currentPage = Math.max(1, page - 1);
        render();
    };

    const next = document.createElement('button');
    next.textContent = '→';
    next.disabled = page >= totalPages;
    next.onclick = () => {
        currentPage = Math.min(totalPages, page + 1);
        render();
    };

    const pageInfo = document.createElement('span');
    pageInfo.textContent = `${page} / ${totalPages}`;

    pagination.append(prev, pageInfo, next);
}

// --- Loader ---
function showLoader(show) {
    loader.classList.toggle('hidden', !show);
}

// Modal s popisem a novinkami 
async function openModal(coin) {
    const modal = document.getElementById('modal');
    const title = document.getElementById('modal-title');
    const body = document.getElementById('modal-body');
    modal.classList.remove('hidden');
    title.textContent = `${coin.name} (${coin.symbol.toUpperCase()})`;

    // Načítáme detailní informace o měně
    body.innerHTML = `<div style="text-align:center; padding:2rem;">Načítání detailů...</div>`;
    try {
        const details = await fetchWithRetry(
            `https://api.coingecko.com/api/v3/coins/${coin.id}?localization=false`
        );

        // Popis (prvních 400 znaků, odstranění HTML tagů)
        let description = details.description?.cs || details.description?.en || '';
        description = description.replace(/<\/?[^>]+(>|$)/g, ""); 
        if (description.length > 400) description = description.slice(0, 400) + '…';

        // Externí odkazy
        let homepage = details.links.homepage?.[0] || '';
        let twitter = details.links.twitter_screen_name
            ? `https://twitter.com/${details.links.twitter_screen_name}`
            : '';
        let subreddit = details.links.subreddit_url || '';
        let forum = details.links.official_forum_url?.[0] || '';
        let blockchain = details.links.blockchain_site?.[0] || '';

        // Novinky a diskuse (odkazy)
        const newsHTML = renderNews(details);

        body.innerHTML = `
          <div class="description">
            <strong>Popis:</strong><br>
            ${description ? description : '<i>Popis není dostupný.</i>'}
          </div>
          <div style="margin: 0.75rem 0;">
            <b>Odkazy:</b>
            <ul>
              ${homepage ? `<li><a href="${homepage}" target="_blank">Web</a></li>` : ''}
              ${subreddit ? `<li><a href="${subreddit}" target="_blank">Reddit</a></li>` : ''}
              ${blockchain ? `<li><a href="${blockchain}" target="_blank">Blockchain</a></li>` : ''}
            </ul>
          </div>
          ${newsHTML}
          <hr>
          <b>Cena:</b> $${coin.current_price}<br>
          <b>Tržní kapitalizace:</b> $${coin.market_cap?.toLocaleString() || '-'}<br>
          <b>Pořadí dle MC:</b> ${coin.market_cap_rank || '-'}<br>
          <b>Změna 24h:</b> <span class="${coin.price_change_percentage_24h >= 0 ? 'positive' : 'negative'}">
            ${coin.price_change_percentage_24h?.toFixed(2) ?? '0'}%
          </span><br>
          <b>ATH:</b> $${coin.ath?.toLocaleString() || '-'}<br>
          <b>ATL:</b> $${coin.atl?.toLocaleString() || '-'}<br>
          <img src="${coin.image}" alt="${coin.symbol}" style="margin-top:1rem;width:64px;height:64px;">
          <canvas id="modal-chart" class="chart"></canvas>
        `;

        loadChartData(coin.id);

    } catch (error) {
        body.innerHTML = '<div style="color: red;">Chyba načtení detailů.</div>';
    }

    document.getElementById('modal-close').onclick = () => modal.classList.add('hidden');
    modal.onclick = (e) => { if (e.target === modal) modal.classList.add('hidden'); };
}

// Sekce novinek/diskusí
function renderNews(details) {
    const name = details.name;
    // Odkazy na Google News, CryptoPanic
    return `
      <div class="news-feed">
        <h3>Aktuální zprávy a diskuse</h3>
        <div class="news-item">
          <a href="https://news.google.com/search?q=${encodeURIComponent(name)}%20crypto&hl=cs&gl=CZ&ceid=CZ:cs"
             target="_blank">Google Zprávy o "${name}"</a>
        </div>
        <div class="news-item">
          <a href="https://cryptopanic.com/news/${details.symbol.toLowerCase()}" target="_blank">
            CryptoPanic – novinky a analýzy
          </a>
        </div>
        </div>
      </div>
    `;
}

// Graf
async function loadChartData(coinId) {
    const chartEl = document.getElementById('modal-chart');
    if (!chartEl) return;
    try {
        const data = await fetchWithRetry(
            `https://api.coingecko.com/api/v3/coins/${coinId}/market_chart?vs_currency=usd&days=7`
        );
        const labels = data.prices.map(item => new Date(item[0]));
        const prices = data.prices.map(item => item[1]);
        new Chart(chartEl, {
            type: 'line',
            data: {
                labels,
                datasets: [{
                    label: 'Cena',
                    data: prices,
                    fill: false,
                    tension: 0.2,
                }]
            },
            options: {
                plugins: { legend: { display: false } },
                scales: {
                    x: { type: 'time', time: { unit: 'day' } }
                }
            }
        });
    } catch {
        chartEl.replaceWith('Chyba načtení grafu.');
    }
}

// Události
// Záložky
tabBtns.forEach(btn => {
    btn.onclick = () => {
        tabBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentTab = btn.dataset.view;
        filterAndSort();
    };
});

// Vyhledávání
searchInput.addEventListener('input', () => filterAndSort());

// Řazení
sortSelect.addEventListener('change', () => filterAndSort());

// Tmavý režim (theme toggle), ikona 🌙/☀️
themeToggleBtn.onclick = () => {
    const html = document.documentElement;
    const isDark = html.getAttribute('data-theme') === 'dark';
    if (isDark) {
        html.setAttribute('data-theme', '');
        localStorage.setItem('theme', '');
        themeToggleBtn.innerHTML = "🌙";
        themeToggleBtn.setAttribute('aria-label', 'Přepnout na tmavý režim');
    } else {
        html.setAttribute('data-theme', 'dark');
        localStorage.setItem('theme', 'dark');
        themeToggleBtn.innerHTML = "☀️";
        themeToggleBtn.setAttribute('aria-label', 'Přepnout na světlý režim');
    }
};

// Inicializace motivu a ikony při startu
window.addEventListener('DOMContentLoaded', () => {
    loadFavourites();
    const theme = localStorage.getItem('theme');
    if (theme === 'dark') {
        document.documentElement.setAttribute('data-theme', 'dark');
        themeToggleBtn.innerHTML = "☀️";
        themeToggleBtn.setAttribute('aria-label', 'Přepnout na světlý režim');
    } else {
        themeToggleBtn.innerHTML = "🌙";
        themeToggleBtn.setAttribute('aria-label', 'Přepnout na tmavý režim');
    }
    loadCoins();
});
