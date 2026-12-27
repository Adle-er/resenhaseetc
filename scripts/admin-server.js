// ============================================================
// RESENHAS & ETC — BACKEND EDITORIAL LOCAL (scripts/admin-server.js)
// Uso: npm run admin  (ou: node scripts/admin-server.js)
// ============================================================

const http = require('http');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFile } = require('child_process');

const ROOT_DIR = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT) || 3333;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

const REVIEW_CATEGORY_META = {
  digital: {
    folder: path.join('resenhas', 'jogos-digitais'),
    urlBase: '/resenhas/jogos-digitais',
    listUrl: '/resenhas/jogos',
    label: 'Jogos Digitais',
    badge: '🎮 Resenha',
    navActive: 'resenhas',
    depth: 2,
  },
  livros: {
    folder: path.join('resenhas', 'livros'),
    urlBase: '/resenhas/livros',
    listUrl: '/resenhas/livros',
    label: 'Livros',
    badge: '📖 Resenha',
    navActive: 'resenhas',
    depth: 2,
  },
  quadrinhos: {
    folder: path.join('resenhas', 'quadrinhos'),
    urlBase: '/resenhas/quadrinhos',
    listUrl: '/resenhas/quadrinhos',
    label: 'Quadrinhos',
    badge: '📚 Resenha',
    navActive: 'resenhas',
    depth: 2,
  },
  filmes: {
    folder: path.join('resenhas', 'filmes-series'),
    urlBase: '/resenhas/filmes-series',
    listUrl: '/resenhas/filmes-series',
    label: 'Filmes / Séries',
    badge: '🎬 Resenha',
    navActive: 'resenhas',
    depth: 2,
  },
  tabuleiro: {
    folder: 'jogos-tabuleiro',
    urlBase: '/jogos-tabuleiro',
    listUrl: '/jogos-tabuleiro',
    label: 'Jogos de Tabuleiro',
    badge: '♟️ Jogo de Tabuleiro',
    navActive: 'tabuleiro',
    depth: 1,
  },
};

const BLOG_CATEGORY_META = {
  noticias: { label: '📰 Notícias', listUrl: '/etc/noticias' },
  lancamentos: { label: '🚀 Lançamentos', listUrl: '/etc/lancamentos' },
};

// ── HELPERS ──────────────────────────────────────────────────

function slugify(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDatePtBr(dateObj = new Date()) {
  const months = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
  ];
  const day = String(dateObj.getDate()).padStart(2, '0');
  const month = months[dateObj.getMonth()];
  const year = dateObj.getFullYear();
  return `${day} de ${month}, ${year}`;
}

function todayIso() {
  return new Date().toISOString().split('T')[0];
}

function getRelPrefix(depth) {
  return depth === 2 ? '../../' : depth === 1 ? '../' : '';
}

function getTargetLocation(kind, category, id) {
  if (kind === 'blog') {
    return {
      relHtmlPath: path.join('etc', `${id}.html`),
      absHtmlPath: path.join(ROOT_DIR, 'etc', `${id}.html`),
      url: `/etc/${id}`,
      depth: 1,
    };
  }
  const meta = REVIEW_CATEGORY_META[category] || REVIEW_CATEGORY_META.digital;
  return {
    relHtmlPath: path.join(meta.folder, `${id}.html`),
    absHtmlPath: path.join(ROOT_DIR, meta.folder, `${id}.html`),
    url: `${meta.urlBase}/${id}`,
    depth: meta.depth,
  };
}

function readDataFile() {
  const dataPath = path.join(ROOT_DIR, 'js', 'data.js');
  const raw = fs.readFileSync(dataPath, 'utf8');
  const sandbox = {};
  vm.runInNewContext(`${raw}\nthis.__EXPORT = { CATEGORIES, BLOG_POSTS, CATALOG };`, sandbox);
  return {
    raw,
    categories: sandbox.__EXPORT.CATEGORIES || [],
    blogPosts: sandbox.__EXPORT.BLOG_POSTS || [],
    catalog: sandbox.__EXPORT.CATALOG || [],
  };
}

function writeDataFile(blogPosts, catalog) {
  const dataPath = path.join(ROOT_DIR, 'js', 'data.js');
  const content = `// ============================================================
// RESENHAS & ETC — CATÁLOGO DE DADOS
// ============================================================
// JOGOS DE TABULEIRO: possuem isRentable, affiliateLink, preços.
// DEMAIS CATEGORIAS (digital, quadrinhos, livros, filmes, blog):
//   são SOMENTE RESENHA / BLOG — sem preço, sem aluguel, sem afiliado.
//   Marque reviewOnly: true nesses itens.
// ============================================================

// ─── METADADOS DAS CATEGORIAS ───────────────────────────
const CATEGORIES = [
  { id: "todos", label: "Todos", icon: "🎲" },
  { id: "tabuleiro", label: "Jogos de tabuleiro", icon: "♟️" },
  { id: "digital", label: "Jogos digitais", icon: "🎮" },
  { id: "quadrinhos", label: "Quadrinhos", icon: "📚" },
  { id: "livros", label: "Livros", icon: "📖" },
  { id: "filmes", label: "Filmes / Séries", icon: "🎬" },
  { id: "etc", label: "Etecétera (Blog)", icon: "✨" },
];

// ─── POSTAGENS DO BLOG (ETECÉTERA) ──────────────────────
const BLOG_POSTS = ${JSON.stringify(blogPosts, null, 2)};

// ─── DATAS BLOQUEADAS DE DEMONSTRAÇÃO ──────────────────
function getDemoBlockedDates(gameId) {
  const now = new Date();
  const m = now.getMonth();
  const y = now.getFullYear();
  const seeds = { catan: [3, 4, 5, 12, 13, 18, 25, 26], "ticket-to-ride": [7, 8, 14, 20, 21], pandemic: [1, 2, 9, 16, 22, 23], dixit: [10, 17, 24], coup: [6, 15] };
  const days = seeds[gameId] || [5, 6, 12, 19, 20];
  return days.map(d => \`\${y}-\${String(m + 1).padStart(2, '0')}-\${String(d).padStart(2, '0')}\`);
}

// ─── CATÁLOGO DE RESENHAS E JOGOS ───────────────────────
const CATALOG = ${JSON.stringify(catalog, null, 2)};
`;
  fs.writeFileSync(dataPath, content, 'utf8');
}

function syncEtcJs(blogPosts) {
  const etcPath = path.join(ROOT_DIR, 'js', 'etc.js');
  if (!fs.existsSync(etcPath)) return;
  let content = fs.readFileSync(etcPath, 'utf8');

  const fallbackPosts = blogPosts.map((p) => ({
    id: p.id,
    title: p.title,
    category: p.category,
    categoryLabel: p.categoryLabel,
    date: p.date,
    readTime: p.readTime,
    author: p.author,
    cover: p.cover,
    excerpt: p.excerpt || p.tagline || '',
    featured: Boolean(p.featured),
    url: p.url || `/etc/${p.id}`,
  }));

  const blockRegex = /window\.BLOG_POSTS\s*=\s*\[[\s\S]*?\];/;
  const replacement = `window.BLOG_POSTS = ${JSON.stringify(fallbackPosts, null, 2).replace(/\n/g, '\n  ')};`;
  if (blockRegex.test(content)) {
    content = content.replace(blockRegex, replacement);
    fs.writeFileSync(etcPath, content, 'utf8');
  }
}

function updateSitemap({ addUrl, removeUrl }) {
  const sitemapPath = path.join(ROOT_DIR, 'sitemap.xml');
  if (!fs.existsSync(sitemapPath)) return;
  let xml = fs.readFileSync(sitemapPath, 'utf8');
  const fullPrefix = 'https://www.resenhaseetc.com.br';

  if (removeUrl) {
    const escaped = (fullPrefix + removeUrl).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const removeRegex = new RegExp(`\\s*<url>\\s*<loc>${escaped}</loc>[\\s\\S]*?</url>`, 'g');
    xml = xml.replace(removeRegex, '');
  }

  if (addUrl) {
    const targetLoc = `${fullPrefix}${addUrl}`;
    const today = todayIso();
    const escapedLoc = targetLoc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const existingRegex = new RegExp(`(<url>\\s*<loc>${escapedLoc}</loc>\\s*<lastmod>)([^<]*)(</lastmod>[\\s\\S]*?</url>)`);
    if (existingRegex.test(xml)) {
      xml = xml.replace(existingRegex, `$1${today}$3`);
    } else if (xml.includes('</urlset>')) {
      const entry = `  <url>\n    <loc>${targetLoc}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.8</priority>\n  </url>\n</urlset>`;
      xml = xml.replace('</urlset>', entry);
    }
  }

  fs.writeFileSync(sitemapPath, xml, 'utf8');
}

function normalizeBodyForStorage(html, prefix) {
  if (!html) return '';
  return html
    .replace(/(src=["'])\/(images\/[^"']+["'])/gi, `$1${prefix}$2`)
    .replace(/(src=["'])(?:\.\.\/)+(images\/[^"']+["'])/gi, `$1${prefix}$2`);
}

function normalizeBodyForEditor(html) {
  if (!html) return '';
  return html.replace(/(src=["'])(?:\.\.\/)+(images\/[^"']+["'])/gi, '$1/$2');
}

function resolveCoverForHtml(cover, prefix) {
  if (!cover) return '';
  if (/^(https?:)?\/\//i.test(cover)) return cover;
  const clean = cover.replace(/^\/+/, '').replace(/^(?:\.\.\/)+/, '');
  return `${prefix}${clean}`;
}

function buildStarsString(rating) {
  const num = Number(rating) || 0;
  const full = Math.round(num);
  return '★'.repeat(Math.min(5, Math.max(0, full))) + '☆'.repeat(Math.max(0, 5 - full));
}

function buildDigitalReviewHtml(payload) {
  const {
    id,
    title,
    h1Title,
    metaDescription,
    tagline,
    cover,
    rating,
    ageRating,
    affiliateLink,
    bodyHtml,
  } = payload;

  const loc = getTargetLocation('review', 'digital', id);
  const prefix = getRelPrefix(loc.depth);
  const displayH1 = h1Title || title;
  const seoDesc = metaDescription || tagline || displayH1;
  const coverSrc = resolveCoverForHtml(cover, prefix);
  const safeBody = normalizeBodyForStorage(bodyHtml, prefix);
  const ratingNum = Number(rating) || 4.0;
  const stars = buildStarsString(ratingNum);
  const buyHref = affiliateLink && affiliateLink !== '#' ? escapeHtml(affiliateLink) : '#';

  const quickInfoItems = [];
  if (payload.releaseDate) {
    quickInfoItems.push(`
                    <div class="quick-info-item" role="listitem">
                        <span class="quick-info-label">📆 Lançamento</span>
                        <span class="quick-info-value" id="qi-release">${escapeHtml(payload.releaseDate)}</span>
                    </div>`);
  }
  if (payload.platforms) {
    quickInfoItems.push(`
                    <div class="quick-info-item" role="listitem">
                        <span class="quick-info-label">🕹️ Plataformas</span>
                        <span class="quick-info-value" id="qi-platforms">${escapeHtml(payload.platforms)}</span>
                    </div>`);
  }
  if (ageRating) {
    quickInfoItems.push(`
                    <div class="quick-info-item" role="listitem">
                        <span class="quick-info-label">🔞 Idade</span>
                        <span class="quick-info-value" id="qi-age">${escapeHtml(ageRating)}</span>
                    </div>`);
  }

  return `<!DOCTYPE html>
<html lang="pt-BR">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${escapeHtml(displayH1)} — Resenhas &amp; Etc</title>
    <meta name="description" content="${escapeHtml(seoDesc)}">
    <link rel="stylesheet" href="${prefix}css/style.css?v=2">
    <link rel="icon" type="image/png" href="${prefix}images/icone.png">
</head>

<body>

    <!-- ═══════════════════════════════════════════
       HERO
  ════════════════════════════════════════════ -->
    <section class="banner-section"
        style="position: relative; background: url('${prefix}bg-banner.jpg') center/cover no-repeat; border-bottom: 1px solid var(--border); height: 380px; display: flex; align-items: center; justify-content: center; padding: 2rem;">
        <a href="/">
            <img src="${prefix}logo-banner.png" alt="Logo Resenhas e Etc"
                style="max-width: 100%; max-height: 100%; object-fit: contain;">
        </a>
    </section>

    <!-- ═══════════════════════════════════════════
       MAIN NAVIGATION
  ════════════════════════════════════════════ -->
    <nav class="main-nav" role="navigation" aria-label="Navegação Principal">
        <ul class="nav-menu">
            <li><a href="/">Início</a></li>
            <li class="dropdown">
                <a href="javascript:void(0)" class="no-pointer">Resenhas ▾</a>
                <ul class="dropdown-menu">
                    <li><a href="/resenhas/livros">Livros</a></li>
                    <li><a href="/resenhas/jogos">Jogos</a></li>
                    <li><a href="/resenhas/quadrinhos">Quadrinhos</a></li>
                    <li><a href="/resenhas/filmes-series">Filmes/Séries</a></li>
                </ul>
            </li>
            <li class="dropdown">
                <a href="/jogos-tabuleiro">Jogos de tabuleiro ▾</a>
                <ul class="dropdown-menu">
                    <li><a href="/jogos-tabuleiro">Catálogo</a></li>
                    <li><a href="javascript:void(0)" onclick="alert('Página em construção!')">Como funciona</a></li>
                    <li><a href="javascript:void(0)" onclick="alert('Página em construção!')">Alugar agora</a></li>
                    <li><a href="javascript:void(0)" onclick="alert('Página em construção!')">Planos</a></li>
                </ul>
            </li>
            <li><a href="/sobre">Sobre</a></li>
            <li><a href="/etc">Etecétera</a></li>
        </ul>
    </nav>

    <script>
        window.filterCategory = function (cat) { window.location.href = '/index.html?cat=' + cat; };
    </script>

    <!-- ═══════════════════════════════════════════
       DETAIL CONTAINER
  ════════════════════════════════════════════ -->
    <main class="detail-container" id="detail-container">

        <nav aria-label="breadcrumb" class="breadcrumb-container">
            <ul class="breadcrumb">
                <li><a href="/">Início</a></li>
                <li><a href="/resenhas/jogos" id="breadcrumb-category">Jogos Digitais</a></li>
                <li class="active" aria-current="page" id="breadcrumb-title">${escapeHtml(title)}</li>
            </ul>
        </nav>

        <div class="detail-grid">

            <!-- ── LEFT: Cover + Quick Info ── -->
            <div class="detail-cover-wrap">
                <img id="detail-cover" src="${escapeHtml(coverSrc)}" alt="${escapeHtml(title)}" class="detail-cover"
                    loading="eager">
                ${quickInfoItems.length > 0 ? `<div class="detail-quick-info" role="list" aria-label="Informações rápidas">${quickInfoItems.join('')}
                </div>` : ''}
            </div>

            <!-- ── RIGHT: Info + Synopsis ── -->
            <div class="detail-info">

                <!-- Header -->
                <div class="detail-header">
                    <div class="detail-badges">
                        <span class="detail-badge" id="detail-cat-badge">🎮 Jogos digitais</span>
                    </div>
                    <h1 class="detail-title" id="detail-title">${escapeHtml(displayH1)}</h1>
                    <div class="detail-rating" aria-label="Avaliação">
                        <div class="stars" id="detail-stars" aria-hidden="true">${stars}</div>
                        <span class="rating-text" id="detail-rating-text">${ratingNum.toFixed(1)} / 5.0</span>
                    </div>
                    ${tagline ? `<p class="detail-desc" id="detail-desc">${escapeHtml(tagline)}</p>` : ''}
                </div>

                <!-- ── ABOUT GAME SECTION ── -->
                <section class="detail-block synopsis-section" aria-label="Sobre o jogo">
                    <div id="detail-synopsis" class="detail-synopsis">
                        ${safeBody}
                    </div>
                </section>

                <!-- ── ACTIONS (COMPRAR) ── -->
                <section class="actions-section"
                    style="margin-top: 2rem; display: flex; justify-content: flex-end; gap: 1rem; align-items: center; flex-wrap: wrap;">
                    <a href="${buyHref}" class="btn-primary" id="btn-buy"
                        style="background: var(--orange); color: var(--white); font-size: 1rem; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; padding: .25rem .7rem; border-radius: 50px; line-height: normal;">Ver
                        onde comprar</a>
                </section>

            </div><!-- /detail-info -->
        </div><!-- /detail-grid -->
    </main>

    <style>
        .review-img-row {
            display: flex;
            gap: 1.25rem;
            margin: 2rem 0;
        }
        .review-img-row .review-img-wrap {
            flex: 1;
            margin: 0;
        }
        @media (max-width: 640px) {
            .review-img-row {
                flex-direction: column;
            }
        }
        .video-embed-container {
            position: relative;
            padding-bottom: 56.25%;
            height: 0;
            overflow: hidden;
            max-width: 100%;
            margin: 2rem 0;
            border-radius: var(--radius);
            box-shadow: var(--shadow-sm);
            background: #000;
        }
        .video-embed-container iframe {
            position: absolute;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            border: 0;
        }
        .lightbox-overlay {
            background: rgba(255, 107, 0, 0.08);
            backdrop-filter: blur(4px);
            -webkit-backdrop-filter: blur(4px);
        }
        .lightbox-overlay .lightbox-img {
            border-radius: var(--radius-lg, 12px);
            box-shadow: 0 20px 50px rgba(0, 0, 0, 0.35), 0 0 40px rgba(255, 107, 0, 0.25);
            border: 3px solid rgba(255, 255, 255, 0.95);
        }
        .gallery-thumb {
            cursor: zoom-in;
        }
    </style>

    <!-- FOOTER -->
    <footer role="contentinfo">
        <div class="footer-inner">
            <div class="footer-brand">
                <div class="footer-logo">🎲 Resenhas &amp; Etc</div>
                <p>Seu portal de referência para jogos de tabuleiro, digitais, quadrinhos, livros e filmes.</p>
            </div>
            <div class="footer-col">
                <h4>Navegação</h4>
                <ul>
                    <li><a href="/">Voltar a página inicial</a></li>
                    <li><a href="/#tabuleiro">Jogos de tabuleiro</a></li>
                    <li><a href="/#digital">Jogos digitais</a></li>
                </ul>
            </div>
            <div class="footer-col">
                <h4>Contato</h4>
                <ul>
                    <li><a href="/sobre">Sobre nós</a></li>
                    <li><a href="#">WhatsApp</a></li>
                    <li><a href="#">Instagram</a></li>
                    <li><a href="#">E-mail</a></li>
                </ul>
            </div>
        </div>
        <div class="footer-bottom">
            <span>© 2026 Resenhas &amp; Etc. Todos os direitos reservados.</span>
        </div>
    </footer>

    <script src="${prefix}js/data.js?v=2"></script>
    <script src="${prefix}js/game.js?v=2"></script>
    <script src="${prefix}js/nav.js?v=2"></script>
</body>

</html>
`;
}

function buildArticleHtml(payload) {
  if (payload.kind === 'review' && payload.category === 'digital') {
    return buildDigitalReviewHtml(payload);
  }
  const {
    kind,
    category,
    id,
    title,
    h1Title,
    metaDescription,
    tagline,
    cover,
    author,
    date,
    readTime,
    rating,
    ageRating,
    isRentable,
    marketPrice,
    rental7,
    rental15,
    affiliateLink,
    bodyHtml,
    showBanner,
  } = payload;

  const loc = getTargetLocation(kind, category, id);
  const prefix = getRelPrefix(loc.depth);
  const displayH1 = h1Title || title;
  const seoDesc = metaDescription || tagline || displayH1;
  const coverSrc = resolveCoverForHtml(cover, prefix);
  const safeBody = normalizeBodyForStorage(bodyHtml, prefix);

  let badgeText = '📰 Notícias';
  let crumbParentHref = '/etc';
  let crumbParentLabel = 'Etecétera';
  let backHref = '/etc';
  let backLabel = '← Voltar para o Etecétera';
  let navResenhasStyle = '';
  let navEtcStyle = '';

  if (kind === 'blog') {
    const bMeta = BLOG_CATEGORY_META[category] || BLOG_CATEGORY_META.noticias;
    badgeText = bMeta.label;
    navEtcStyle = ' style="color: var(--orange); font-weight: 700;"';
  } else {
    const rMeta = REVIEW_CATEGORY_META[category] || REVIEW_CATEGORY_META.digital;
    badgeText = rMeta.badge;
    crumbParentHref = rMeta.listUrl;
    crumbParentLabel = rMeta.label;
    backHref = rMeta.listUrl;
    backLabel = `← Mais em ${rMeta.label}`;
    if (rMeta.navActive === 'resenhas') {
      navResenhasStyle = ' style="color: var(--orange); font-weight: 700;"';
    }
  }

  const bannerBlock = showBanner
    ? `
  <!-- ═══════════════════════════════════════════
       HERO BANNER
  ════════════════════════════════════════════ -->
  <section class="banner-section"
    style="position: relative; background: url('${prefix}bg-banner.jpg') center/cover no-repeat; border-bottom: 1px solid var(--border); height: 380px; display: flex; align-items: center; justify-content: center; padding: 2rem;">
    <a href="/">
      <img src="${prefix}logo-banner.png" alt="Logo Resenhas e Etc"
        style="max-width: 100%; max-height: 100%; object-fit: contain;">
    </a>
  </section>
`
    : '';

  const starsHtml =
    kind === 'review' && rating
      ? `<span style="color: var(--orange); font-weight: 700;">${buildStarsString(rating)} (${Number(rating).toFixed(1)}/5)</span>`
      : '';

  let boardGameBox = '';
  if (kind === 'review' && category === 'tabuleiro') {
    const details = [];
    if (ageRating) details.push(`<span>🔞 ${escapeHtml(ageRating)}</span>`);
    if (marketPrice) details.push(`<span>🏷️ Preço médio: R$ ${Number(marketPrice).toFixed(2).replace('.', ',')}</span>`);
    if (isRentable && rental7) details.push(`<span>🎲 Aluguel 7 dias: R$ ${Number(rental7).toFixed(2).replace('.', ',')}</span>`);
    if (isRentable && rental15) details.push(`<span>🎲 Aluguel 15 dias: R$ ${Number(rental15).toFixed(2).replace('.', ',')}</span>`);

    if (details.length > 0 || (affiliateLink && affiliateLink !== '#')) {
      boardGameBox = `
        <div style="margin: 2rem 0; padding: 1.25rem 1.5rem; background: var(--grey-0); border: 1px solid var(--border); border-left: 4px solid var(--orange); border-radius: var(--radius-sm); display: flex; flex-wrap: wrap; gap: 1rem; align-items: center; justify-content: space-between;">
          <div style="display: flex; flex-wrap: wrap; gap: 1rem; font-size: 0.95rem; font-weight: 600; color: var(--text);">
            ${details.join('')}
          </div>
          ${affiliateLink && affiliateLink !== '#' ? `<a href="${escapeHtml(affiliateLink)}" target="_blank" rel="noopener noreferrer" style="background: var(--orange); color: var(--white); padding: 0.6rem 1.25rem; border-radius: 50px; font-weight: 700; text-decoration: none;">Comprar jogo →</a>` : ''}
        </div>
      `;
    }
  }

  return `<!DOCTYPE html>
<html lang="pt-BR">

<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(displayH1)} — Resenhas &amp; Etc</title>
  <meta name="description" content="${escapeHtml(seoDesc)}">
  <link rel="stylesheet" href="${prefix}css/style.css?v=2">
  <link rel="icon" type="image/png" href="${prefix}images/icone.png">
</head>

<body>
${bannerBlock}
  <!-- ═══════════════════════════════════════════
       MAIN NAVIGATION
  ════════════════════════════════════════════ -->
  <nav class="main-nav" role="navigation" aria-label="Navegação Principal">
    <ul class="nav-menu">
      <li><a href="/">Início</a></li>
      <li class="dropdown">
        <a href="javascript:void(0)" class="no-pointer"${navResenhasStyle}>Resenhas ▾</a>
        <ul class="dropdown-menu">
          <li><a href="/resenhas/livros">Livros</a></li>
          <li><a href="/resenhas/jogos">Jogos</a></li>
          <li><a href="/resenhas/quadrinhos">Quadrinhos</a></li>
          <li><a href="/resenhas/filmes-series">Filmes/Séries</a></li>
        </ul>
      </li>
      <li class="dropdown">
        <a href="/jogos-tabuleiro">Jogos de tabuleiro ▾</a>
        <ul class="dropdown-menu">
          <li><a href="/jogos-tabuleiro">Catálogo</a></li>
          <li><a href="javascript:void(0)" onclick="alert('Página em construção!')">Como funciona</a></li>
          <li><a href="javascript:void(0)" onclick="alert('Página em construção!')">Alugar agora</a></li>
          <li><a href="javascript:void(0)" onclick="alert('Página em construção!')">Planos</a></li>
        </ul>
      </li>
      <li><a href="/sobre">Sobre</a></li>
      <li><a href="/etc"${navEtcStyle}>Etecétera</a></li>
    </ul>
  </nav>

  <script>
    window.filterCategory = function (cat) { window.location.href = '/?cat=' + cat; };
  </script>

  <!-- ═══════════════════════════════════════════
       MAIN CONTENT
  ════════════════════════════════════════════ -->
  <main class="main-content" id="main-content" aria-live="polite">
    <div style="max-width: 860px; margin: 2.5rem auto; padding: 0 1.2rem;">

      <!-- Breadcrumb -->
      <nav aria-label="breadcrumb" class="breadcrumb-container" style="margin-bottom: 2rem;">
        <ul class="breadcrumb">
          <li><a href="/" style="color: var(--orange); text-decoration: none; font-weight: 600;">Início</a></li>
          <li><a href="${crumbParentHref}" style="color: var(--orange); text-decoration: none; font-weight: 600;">${escapeHtml(crumbParentLabel)}</a></li>
          <li class="active" aria-current="page" style="color: var(--text); font-weight: 600;">${escapeHtml(title)}</li>
        </ul>
      </nav>

      <!-- Article Card -->
      <article style="background: var(--white); padding: 3rem 2.5rem; border-radius: var(--radius-lg); border: 1px solid var(--border); box-shadow: var(--shadow-sm);">

        <div style="display: flex; gap: 1rem; align-items: center; margin-bottom: 1.2rem; flex-wrap: wrap;">
          <span class="blog-badge" style="position: static; display: inline-block;">
            ${escapeHtml(badgeText)}
          </span>
          <span style="font-size: 0.88rem; color: var(--text-muted); font-weight: 500;">📅 ${escapeHtml(date)}</span>
          <span style="font-size: 0.88rem; color: var(--text-muted); font-weight: 500;">⏱️ ${escapeHtml(readTime || '5 min de leitura')}</span>
          ${starsHtml}
        </div>

        <h1 style="font-size: clamp(1.8rem, 4vw, 2.5rem); font-weight: 900; color: var(--text); line-height: 1.2; margin-bottom: 1.2rem;">
          ${escapeHtml(displayH1)}
        </h1>

        <div style="font-size: 1rem; color: var(--text-secondary); margin-bottom: 2rem; padding-bottom: 1.2rem; border-bottom: 1px solid var(--border); font-weight: 500;">
          Por <strong>${escapeHtml(author || 'Resenhas & Etc')}</strong>
        </div>

        ${coverSrc ? `<!-- Featured Image -->
        <div style="margin-bottom: 2.5rem; border-radius: var(--radius); overflow: hidden; box-shadow: var(--shadow-sm);">
          <img src="${escapeHtml(coverSrc)}" alt="${escapeHtml(title)}" style="width: 100%; max-height: 480px; object-fit: cover; display: block;">
        </div>` : ''}

        ${boardGameBox}

        <!-- Article Content -->
        <div class="article-body-content" style="font-size: 1.1rem; line-height: 1.8; color: var(--text);">
          ${safeBody}
        </div>

        <!-- Article Footer Navigation -->
        <div style="margin-top: 3.5rem; padding-top: 2rem; border-top: 1px solid var(--border); display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem;">
          <a href="${backHref}" style="display: inline-flex; align-items: center; gap: 0.5rem; background: var(--orange); color: var(--white); padding: 0.75rem 1.8rem; border-radius: 50px; font-weight: 700; text-decoration: none; transition: var(--transition);">
            ${backLabel}
          </a>
          ${starsHtml ? `<span style="color: var(--text-muted); font-size: 0.95rem; font-weight: 600;">Avaliação: ${starsHtml}</span>` : `<span style="color: var(--text-muted); font-size: 0.92rem; font-weight: 500;">Compartilhe essa notícia com seus amigos geeks! 🎮</span>`}
        </div>

      </article>
    </div>
  </main>

  <!-- ═══════════════════════════════════════════
       FOOTER
  ════════════════════════════════════════════ -->
  <footer role="contentinfo">
    <div class="footer-inner">
      <div class="footer-brand">
        <div class="footer-logo">🎲 Resenhas &amp; Etc</div>
        <p>Seu portal de referência para jogos de tabuleiro, digitais, quadrinhos, livros e filmes. Resenhas honestas, dicas e aluguel de jogos.</p>
      </div>
      <div class="footer-col">
        <h4>Categorias</h4>
        <ul>
          <li><a href="#" onclick="filterCategory('tabuleiro');return false;">Jogos de tabuleiro</a></li>
          <li><a href="#" onclick="filterCategory('digital');return false;">Jogos digitais</a></li>
          <li><a href="#" onclick="filterCategory('quadrinhos');return false;">Quadrinhos</a></li>
          <li><a href="#" onclick="filterCategory('livros');return false;">Livros</a></li>
          <li><a href="#" onclick="filterCategory('filmes');return false;">Filmes</a></li>
        </ul>
      </div>
      <div class="footer-col">
        <h4>Aluguel</h4>
        <ul>
          <li><a href="#" onclick="filterCategory('tabuleiro');return false;">Como funciona</a></li>
          <li><a href="#" onclick="filterCategory('tabuleiro');return false;">Jogos disponíveis</a></li>
          <li><a href="#">Regras de aluguel</a></li>
          <li><a href="#">Frete e entrega</a></li>
        </ul>
      </div>
      <div class="footer-col">
        <h4>Contato &amp; Blog</h4>
        <ul>
          <li><a href="/sobre">Sobre nós</a></li>
          <li><a href="/etc">Blog Etecétera</a></li>
          <li><a href="#">WhatsApp</a></li>
          <li><a href="#">Instagram</a></li>
          <li><a href="#">E-mail</a></li>
        </ul>
      </div>
    </div>
    <div class="footer-bottom">
      <span>© 2026 Resenhas &amp; Etc. Todos os direitos reservados.</span>
      <span>Feito com 🎲 para amantes de jogos e cultura</span>
    </div>
  </footer>

  <style>
    .review-img-row {
      display: flex;
      gap: 1.25rem;
      margin: 2rem 0;
    }
    .review-img-row .review-img-wrap {
      flex: 1;
      margin: 0;
    }
    @media (max-width: 640px) {
      .review-img-row {
        flex-direction: column;
      }
    }
    .article-body-content h2 {
      font-size: 1.55rem;
      font-weight: 800;
      color: var(--text);
      margin: 2rem 0 1rem;
    }
    .article-body-content h3 {
      font-size: 1.25rem;
      font-weight: 700;
      color: var(--text);
      margin: 1.5rem 0 0.75rem;
    }
    .article-body-content p {
      margin-bottom: 1.25rem;
    }
    .article-body-content ul,
    .article-body-content ol {
      margin: 1.25rem 0;
      padding-left: 1.5rem;
      display: flex;
      flex-direction: column;
      gap: 0.6rem;
    }
    .article-body-content blockquote {
      margin: 1.5rem 0;
      padding: 1rem 1.25rem;
      background: var(--grey-0);
      border-left: 4px solid var(--orange);
      border-radius: var(--radius-sm);
      font-style: italic;
      color: var(--text-secondary);
    }
    .video-embed-container {
      position: relative;
      padding-bottom: 56.25%;
      height: 0;
      overflow: hidden;
      max-width: 100%;
      margin: 2rem 0;
      border-radius: var(--radius);
      box-shadow: var(--shadow-sm);
      background: #000;
    }
    .video-embed-container iframe {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      border: 0;
    }
    .lightbox-overlay-custom {
      position: fixed;
      inset: 0;
      background: rgba(255, 107, 0, 0.08);
      backdrop-filter: blur(4px);
      -webkit-backdrop-filter: blur(4px);
      z-index: 99999;
      display: flex;
      align-items: center;
      justify-content: center;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.25s ease;
      padding: 1.5rem;
    }
    .lightbox-overlay-custom.active {
      opacity: 1;
      pointer-events: auto;
    }
    .lightbox-overlay-custom img {
      max-width: 90vw;
      max-height: 85vh;
      object-fit: contain;
      border-radius: var(--radius-lg, 12px);
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.35), 0 0 40px rgba(255, 107, 0, 0.2);
      border: 3px solid rgba(255, 255, 255, 0.95);
      cursor: zoom-out;
    }
    .article-body-content img,
    .gallery-thumb {
      cursor: zoom-in;
      transition: transform 0.25s ease;
    }
    .article-body-content img:hover,
    .gallery-thumb:hover {
      transform: scale(1.02);
    }
  </style>

  <script>
    document.addEventListener('DOMContentLoaded', () => {
      const overlay = document.createElement('div');
      overlay.className = 'lightbox-overlay-custom';
      overlay.setAttribute('aria-hidden', 'true');
      overlay.innerHTML = '<img src="" alt="Imagem em destaque">';
      document.body.appendChild(overlay);
      const lbImg = overlay.querySelector('img');
      document.querySelectorAll('.article-body-content img, .gallery-thumb').forEach(img => {
        img.addEventListener('click', (e) => {
          e.stopPropagation();
          lbImg.src = img.currentSrc || img.src;
          lbImg.alt = img.alt || 'Imagem da matéria';
          overlay.classList.add('active');
          overlay.setAttribute('aria-hidden', 'false');
        });
      });
      overlay.addEventListener('click', () => {
        overlay.classList.remove('active');
        overlay.setAttribute('aria-hidden', 'true');
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && overlay.classList.contains('active')) {
          overlay.classList.remove('active');
          overlay.setAttribute('aria-hidden', 'true');
        }
      });
    });
  </script>

  <script src="${prefix}js/nav.js?v=2"></script>
</body>

</html>
`;
}

function extractBalancedDivInner(html, openTagRegex) {
  const match = openTagRegex.exec(html);
  if (!match) return '';
  const startIdx = match.index + match[0].length;
  const tagRegex = /<\/?div\b[^>]*>/gi;
  tagRegex.lastIndex = startIdx;
  let depth = 1;
  let m;
  while ((m = tagRegex.exec(html)) !== null) {
    if (m[0].startsWith('</')) {
      depth--;
      if (depth === 0) {
        return html.slice(startIdx, m.index).trim();
      }
    } else if (!m[0].endsWith('/>')) {
      depth++;
    }
  }
  return '';
}

function extractEditableContentFromHtml(html) {
  const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const descMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i);
  const dateMatch = html.match(/📅\s*([^<\n]+)/);
  const readTimeMatch = html.match(/⏱️\s*([^<\n]+)/);
  const authorMatch = html.match(/Por\s*<strong>([\s\S]*?)<\/strong>/i);
  const hasBanner = /class=["']banner-section["']/i.test(html);

  const openTagRegexes = [
    /<div[^>]+class=["'][^"']*article-body-content[^"']*["'][^>]*>/i,
    /<div[^>]+class=["'][^"']*blog-article-body[^"']*["'][^>]*>/i,
    /<div[^>]+id=["']detail-synopsis["'][^>]*>/i,
  ];

  let bodyHtml = '';
  for (const regex of openTagRegexes) {
    bodyHtml = extractBalancedDivInner(html, regex);
    if (bodyHtml) break;
  }

  return {
    h1Title: h1Match ? h1Match[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() : '',
    metaDescription: descMatch ? descMatch[1].trim() : '',
    date: dateMatch ? dateMatch[1].trim() : '',
    readTime: readTimeMatch ? readTimeMatch[1].trim() : '',
    author: authorMatch ? authorMatch[1].replace(/<[^>]+>/g, '').trim() : '',
    showBanner: hasBanner,
    bodyHtml: normalizeBodyForEditor(bodyHtml),
    legacyTemplate: /id=["']detail-synopsis["']/i.test(html),
  };
}

// ── HTTP UTILITIES ───────────────────────────────────────────

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > 25 * 1024 * 1024) {
        reject(new Error('Arquivo ou payload muito grande (máx 25MB).'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch (e) {
        reject(new Error('JSON inválido recebido no servidor.'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function runGit(args) {
  return new Promise((resolve) => {
    execFile('git', args, { cwd: ROOT_DIR }, (error, stdout, stderr) => {
      resolve({
        ok: !error,
        stdout: (stdout || '').trim(),
        stderr: (stderr || '').trim(),
        error: error ? error.message : null,
      });
    });
  });
}

// ── API HANDLERS ─────────────────────────────────────────────

async function handleApi(req, res, urlObj) {
  const pathname = urlObj.pathname;

  if (req.method === 'GET' && pathname === '/api/posts') {
    const { blogPosts, catalog } = readDataFile();
    const imagesDir = path.join(ROOT_DIR, 'images');
    const images = fs.existsSync(imagesDir)
      ? fs
          .readdirSync(imagesDir)
          .filter((f) => /\.(png|jpe?g|webp|gif|svg)$/i.test(f))
          .map((f) => `images/${f}`)
      : [];

    const enrich = (item, kind) => {
      const loc = getTargetLocation(kind, item.category, item.id);
      return {
        ...item,
        kind,
        computedUrl: item.url || loc.url,
        hasHtmlFile: fs.existsSync(loc.absHtmlPath),
      };
    };

    return sendJson(res, 200, {
      blogPosts: blogPosts.map((p) => enrich(p, 'blog')),
      catalog: catalog.map((c) => enrich(c, 'review')),
      images,
      todayDate: formatDatePtBr(),
    });
  }

  if (req.method === 'GET' && pathname === '/api/post') {
    const kind = urlObj.searchParams.get('kind') || 'blog';
    const id = urlObj.searchParams.get('id') || '';
    const { blogPosts, catalog } = readDataFile();
    const item =
      kind === 'blog'
        ? blogPosts.find((p) => p.id === id)
        : catalog.find((c) => c.id === id);

    if (!item) {
      return sendJson(res, 404, { error: 'Artigo não encontrado.' });
    }

    const loc = getTargetLocation(kind, item.category, item.id);
    let extracted = {
      h1Title: item.title,
      metaDescription: item.tagline || item.excerpt || '',
      date: item.date || formatDatePtBr(),
      readTime: item.readTime || '5 min de leitura',
      author: item.author || 'Resenhas & Etc',
      showBanner: kind === 'blog',
      bodyHtml: `<p>${escapeHtml(item.tagline || item.excerpt || '')}</p>`,
      legacyTemplate: false,
    };

    if (fs.existsSync(loc.absHtmlPath)) {
      const html = fs.readFileSync(loc.absHtmlPath, 'utf8');
      const parsed = extractEditableContentFromHtml(html);
      extracted = {
        h1Title: parsed.h1Title || extracted.h1Title,
        metaDescription: parsed.metaDescription || extracted.metaDescription,
        date: parsed.date || extracted.date,
        readTime: parsed.readTime || extracted.readTime,
        author: parsed.author || extracted.author,
        showBanner: parsed.showBanner,
        bodyHtml: parsed.bodyHtml || extracted.bodyHtml,
        legacyTemplate: item.category === 'digital' ? false : parsed.legacyTemplate,
      };
    }

    return sendJson(res, 200, {
      item,
      kind,
      ...extracted,
    });
  }

  if (req.method === 'POST' && pathname === '/api/upload') {
    const body = await readJsonBody(req);
    const { filename, dataUrl } = body;
    if (!filename || !dataUrl) {
      return sendJson(res, 400, { error: 'Nome do arquivo e imagem são obrigatórios.' });
    }

    const match = String(dataUrl).match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
    if (!match) {
      return sendJson(res, 400, { error: 'Formato de imagem inválido.' });
    }

    const extFromMime = match[1].replace('jpeg', 'jpg').replace('svg+xml', 'svg');
    const parsedName = path.parse(filename);
    const safeBase = slugify(parsedName.name) || `imagem-${Date.now()}`;
    const ext = (parsedName.ext || `.${extFromMime}`).toLowerCase();
    const allowedExt = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg']);
    const finalExt = allowedExt.has(ext) ? ext : `.${extFromMime}`;

    const imagesDir = path.join(ROOT_DIR, 'images');
    if (!fs.existsSync(imagesDir)) fs.mkdirSync(imagesDir, { recursive: true });

    let finalName = `${safeBase}${finalExt}`;
    let counter = 1;
    while (fs.existsSync(path.join(imagesDir, finalName))) {
      finalName = `${safeBase}-${counter}${finalExt}`;
      counter++;
    }

    const buffer = Buffer.from(match[2], 'base64');
    fs.writeFileSync(path.join(imagesDir, finalName), buffer);

    return sendJson(res, 200, {
      ok: true,
      path: `images/${finalName}`,
      previewUrl: `/images/${finalName}`,
      filename: finalName,
    });
  }

  if (req.method === 'POST' && pathname === '/api/publish') {
    const payload = await readJsonBody(req);
    const kind = payload.kind === 'review' ? 'review' : 'blog';
    const category = payload.category || (kind === 'blog' ? 'noticias' : 'digital');
    const title = String(payload.title || '').trim();
    const id = slugify(payload.id || title);

    if (!title || !id) {
      return sendJson(res, 400, { error: 'Título e slug da URL são obrigatórios.' });
    }

    const { blogPosts, catalog } = readDataFile();

    // Check duplicate ID on create
    const isEdit = payload.mode === 'edit';
    if (!isEdit) {
      const existsInBlog = kind === 'blog' && blogPosts.some((p) => p.id === id);
      const existsInCatalog = kind === 'review' && catalog.some((c) => c.id === id);
      if (existsInBlog || existsInCatalog) {
        return sendJson(res, 409, {
          error: `Já existe uma publicação com a URL "${id}". Altere o slug ou edite a existente.`,
        });
      }
    }

    // Handle removing old file/entry if editing and ID or kind/category changed
    let oldUrlToRemove = null;
    if (isEdit && payload.originalId) {
      const oldKind = payload.originalKind || kind;
      const oldCat = payload.originalCategory || category;
      const oldLoc = getTargetLocation(oldKind, oldCat, payload.originalId);
      const newLoc = getTargetLocation(kind, category, id);
      if (oldLoc.absHtmlPath !== newLoc.absHtmlPath && fs.existsSync(oldLoc.absHtmlPath)) {
        fs.unlinkSync(oldLoc.absHtmlPath);
        oldUrlToRemove = oldLoc.url;
      }
    }

    // Clear featuredMain from all existing items if new one is marked featuredMain
    if (payload.featuredMain) {
      blogPosts.forEach((p) => {
        p.featuredMain = false;
      });
      catalog.forEach((c) => {
        c.featuredMain = false;
      });
    }

    const targetLoc = getTargetLocation(kind, category, id);
    const targetDir = path.dirname(targetLoc.absHtmlPath);
    if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

    const formattedDate = payload.date || formatDatePtBr();
    const readTime = payload.readTime || '5 min de leitura';
    const author = payload.author || 'Resenhas & Etc';
    const cleanCover = (payload.cover || '').replace(/^\/+/, '');
    const tagline = String(payload.tagline || '').trim();

    if (kind === 'blog') {
      const bMeta = BLOG_CATEGORY_META[category] || BLOG_CATEGORY_META.noticias;
      const entry = {
        id,
        title,
        category,
        categoryLabel: bMeta.label,
        date: formattedDate,
        readTime,
        author,
        cover: cleanCover || 'images/icone.png',
        tagline,
        excerpt: tagline,
        featured: Boolean(payload.featured),
        featuredMain: Boolean(payload.featuredMain),
        isBlog: true,
        url: targetLoc.url,
      };

      const filteredBlog = blogPosts.filter((p) => p.id !== (payload.originalId || id) && p.id !== id);
      if (isEdit) {
        const oldIdx = blogPosts.findIndex((p) => p.id === (payload.originalId || id));
        if (oldIdx >= 0 && payload.originalKind === 'blog') {
          filteredBlog.splice(Math.min(oldIdx, filteredBlog.length), 0, entry);
        } else {
          filteredBlog.unshift(entry);
        }
      } else {
        filteredBlog.unshift(entry);
      }

      const finalCatalog =
        isEdit && payload.originalKind === 'review'
          ? catalog.filter((c) => c.id !== payload.originalId)
          : catalog;

      writeDataFile(filteredBlog, finalCatalog);
      syncEtcJs(filteredBlog);
    } else {
      const entry = {
        id,
        title,
        category,
        tagline,
        cover: cleanCover || 'images/icone.png',
        rating: Number(payload.rating) || 4.0,
        featured: Boolean(payload.featured),
      };

      if (payload.featuredMain) entry.featuredMain = true;
      if (category === 'tabuleiro') {
        entry.coverDetail = entry.cover;
        if (payload.ageRating) entry.ageRating = payload.ageRating;
        if (payload.marketPrice) entry.marketPrice = Number(payload.marketPrice);
        if (payload.rental7) entry.rental7 = Number(payload.rental7);
        if (payload.rental15) entry.rental15 = Number(payload.rental15);
        entry.affiliateLink = payload.affiliateLink || '#';
        entry.isRentable = Boolean(payload.isRentable);
      } else {
        entry.reviewOnly = true;
        if (payload.ageRating) entry.ageRating = payload.ageRating;
      }

      const filteredCatalog = catalog.filter((c) => c.id !== (payload.originalId || id) && c.id !== id);
      if (isEdit) {
        const oldIdx = catalog.findIndex((c) => c.id === (payload.originalId || id));
        if (oldIdx >= 0 && payload.originalKind === 'review') {
          filteredCatalog.splice(Math.min(oldIdx, filteredCatalog.length), 0, entry);
        } else {
          filteredCatalog.unshift(entry);
        }
      } else {
        filteredCatalog.unshift(entry);
      }

      const finalBlog =
        isEdit && payload.originalKind === 'blog'
          ? blogPosts.filter((p) => p.id !== payload.originalId)
          : blogPosts;

      writeDataFile(finalBlog, filteredCatalog);
      if (isEdit && payload.originalKind === 'blog') {
        syncEtcJs(finalBlog);
      }
    }

    const html = buildArticleHtml({
      ...payload,
      kind,
      category,
      id,
      title,
      date: formattedDate,
      readTime,
      author,
      cover: cleanCover,
    });
    fs.writeFileSync(targetLoc.absHtmlPath, html, 'utf8');

    updateSitemap({ addUrl: targetLoc.url, removeUrl: oldUrlToRemove });

    return sendJson(res, 200, {
      ok: true,
      url: targetLoc.url,
      filePath: targetLoc.relHtmlPath.replace(/\\/g, '/'),
      message: isEdit ? 'Publicação atualizada com sucesso!' : 'Publicação criada com sucesso!',
    });
  }

  if (req.method === 'POST' && pathname === '/api/delete') {
    const { kind, id, category } = await readJsonBody(req);
    if (!id) return sendJson(res, 400, { error: 'ID não informado.' });

    const { blogPosts, catalog } = readDataFile();
    const loc = getTargetLocation(kind, category, id);

    if (kind === 'blog') {
      const nextBlog = blogPosts.filter((p) => p.id !== id);
      writeDataFile(nextBlog, catalog);
      syncEtcJs(nextBlog);
    } else {
      const nextCatalog = catalog.filter((c) => c.id !== id);
      writeDataFile(blogPosts, nextCatalog);
    }

    if (fs.existsSync(loc.absHtmlPath)) {
      fs.unlinkSync(loc.absHtmlPath);
    }
    updateSitemap({ removeUrl: loc.url });

    return sendJson(res, 200, { ok: true, message: 'Publicação removida com sucesso.' });
  }

  if (req.method === 'GET' && pathname === '/api/git-status') {
    const status = await runGit(['status', '--short']);
    return sendJson(res, 200, status);
  }

  if (req.method === 'POST' && pathname === '/api/git-push') {
    const { message } = await readJsonBody(req);
    const commitMsg = String(message || '').trim() || `Publicação via painel local (${todayIso()})`;

    const addRes = await runGit(['add', '-A']);
    if (!addRes.ok) return sendJson(res, 500, { ok: false, step: 'git add', ...addRes });

    const statusRes = await runGit(['status', '--short']);
    if (!statusRes.stdout) {
      return sendJson(res, 200, { ok: true, message: 'Nenhuma alteração pendente para enviar.' });
    }

    const commitRes = await runGit(['commit', '-m', commitMsg]);
    if (!commitRes.ok) return sendJson(res, 500, { ok: false, step: 'git commit', ...commitRes });

    const pushRes = await runGit(['push']);
    if (!pushRes.ok) return sendJson(res, 500, { ok: false, step: 'git push', ...pushRes });

    return sendJson(res, 200, {
      ok: true,
      message: 'Alterações enviadas para o GitHub! A Vercel atualizará o site em instantes.',
      output: `${commitRes.stdout}\n${pushRes.stdout}`.trim(),
    });
  }

  return sendJson(res, 404, { error: 'Rota API não encontrada.' });
}

// ── STATIC + CLEAN URL SERVER ────────────────────────────────

function resolveStaticFile(pathname) {
  let cleanPath = decodeURIComponent(pathname).split('?')[0];
  if (cleanPath === '/' || cleanPath === '') {
    return path.join(ROOT_DIR, 'index.html');
  }

  const normalized = cleanPath.replace(/^\/+/, '');
  const direct = path.join(ROOT_DIR, normalized);

  // Prevent directory traversal outside ROOT_DIR
  if (!direct.startsWith(ROOT_DIR)) return null;

  if (fs.existsSync(direct) && fs.statSync(direct).isFile()) {
    return direct;
  }
  if (fs.existsSync(`${direct}.html`) && fs.statSync(`${direct}.html`).isFile()) {
    return `${direct}.html`;
  }
  if (fs.existsSync(path.join(direct, 'index.html'))) {
    return path.join(direct, 'index.html');
  }
  return null;
}

const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url, `http://localhost:${PORT}`);
    const pathname = urlObj.pathname;

    if (pathname.startsWith('/api/')) {
      return await handleApi(req, res, urlObj);
    }

    if (pathname === '/admin' || pathname === '/admin/') {
      const uiPath = path.join(__dirname, 'admin-ui.html');
      const html = fs.readFileSync(uiPath, 'utf8');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(html);
    }

    if (pathname === '/admin-ui.js' || pathname === '/scripts/admin-ui.js') {
      const jsPath = path.join(__dirname, 'admin-ui.js');
      const js = fs.readFileSync(jsPath, 'utf8');
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
      return res.end(js);
    }

    const staticFile = resolveStaticFile(pathname);
    if (!staticFile) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 - Página não encontrada');
    }

    const ext = path.extname(staticFile).toLowerCase();
    const mime = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': mime });
    fs.createReadStream(staticFile).pipe(res);
  } catch (err) {
    console.error('[admin-server]', err);
    sendJson(res, 500, { error: err.message || 'Erro interno no servidor.' });
  }
});

server.listen(PORT, () => {
  console.log('\n====================================================');
  console.log('  ✍️  PAINEL EDITORIAL — RESENHAS & ETC');
  console.log('====================================================');
  console.log(`  Painel Editor : http://localhost:${PORT}/admin`);
  console.log(`  Preview Site  : http://localhost:${PORT}/`);
  console.log('  Pressione Ctrl+C para encerrar o servidor.');
  console.log('====================================================\n');

  if (process.argv.includes('--open') && process.platform === 'win32') {
    execFile('cmd', ['/c', 'start', '', `http://localhost:${PORT}/admin`], () => {});
  }
});
