const CATEGORY_OPTIONS = {
  blog: [
    { value: 'noticias', label: '📰 Notícias (Blog Etecétera)', prefix: '/etc/' },
    { value: 'lancamentos', label: '🚀 Lançamentos (Blog Etecétera)', prefix: '/etc/' },
  ],
  review: [
    { value: 'digital', label: '🎮 Jogos Digitais', prefix: '/resenhas/jogos-digitais/' },
    { value: 'livros', label: '📖 Livros', prefix: '/resenhas/livros/' },
    { value: 'quadrinhos', label: '📚 Quadrinhos', prefix: '/resenhas/quadrinhos/' },
    { value: 'filmes', label: '🎬 Filmes / Séries', prefix: '/resenhas/filmes-series/' },
    { value: 'tabuleiro', label: '♟️ Jogos de Tabuleiro', prefix: '/jogos-tabuleiro/' },
  ],
};

let state = {
  mode: 'create',
  originalId: null,
  originalKind: null,
  originalCategory: null,
  slugManual: false,
  htmlMode: false,
  savedRange: null,
  imageModalMode: 'single',
  activeImageSlot: 1,
  listFilter: 'all',
  blogPosts: [],
  catalog: [],
  images: [],
  todayDate: '',
};

const visualEditor = document.getElementById('visual-editor');
const htmlEditor = document.getElementById('html-editor');

document.execCommand('defaultParagraphSeparator', false, 'p');

// ── INIT ──────────────────────────────────────────────────
async function loadData() {
  const res = await fetch('/api/posts');
  const data = await res.json();
  state.blogPosts = data.blogPosts || [];
  state.catalog = data.catalog || [];
  state.images = data.images || [];
  state.todayDate = data.todayDate || '';

  document.getElementById('posts-count').textContent = state.blogPosts.length + state.catalog.length;
  if (!document.getElementById('post-date').value) {
    document.getElementById('post-date').value = state.todayDate;
  }
  renderPostsList();
  refreshGitBadge();
}

async function refreshGitBadge() {
  try {
    const res = await fetch('/api/git-status');
    const data = await res.json();
    const lines = (data.stdout || '').split('\n').filter(Boolean);
    document.getElementById('git-badge').textContent = lines.length > 0 ? `(${lines.length})` : '';
  } catch {}
}

// ── TABS ──────────────────────────────────────────────────
function switchTab(tab) {
  document.getElementById('tab-editor').classList.toggle('active', tab === 'editor');
  document.getElementById('tab-posts').classList.toggle('active', tab === 'posts');
  document.getElementById('view-editor').classList.toggle('hidden', tab !== 'editor');
  document.getElementById('view-posts').classList.toggle('hidden', tab !== 'posts');
  if (tab === 'posts') renderPostsList();
}

// ── KIND & CATEGORY ───────────────────────────────────────
function onKindChange(preserveCat) {
  const kind = document.getElementById('post-kind').value;
  const catSelect = document.getElementById('post-category');
  const opts = CATEGORY_OPTIONS[kind];
  const prev = catSelect.value;

  catSelect.innerHTML = opts.map(o => `<option value="${o.value}">${o.label}</option>`).join('');
  if (preserveCat && opts.some(o => o.value === preserveCat)) {
    catSelect.value = preserveCat;
  } else if (opts.some(o => o.value === prev)) {
    catSelect.value = prev;
  }

  document.getElementById('review-fields').classList.toggle('hidden', kind !== 'review');
  if (state.mode === 'create') {
    document.getElementById('post-show-banner').checked = (kind === 'blog');
  }
  updateUrlPreview();
}

function updateUrlPreview() {
  const kind = document.getElementById('post-kind').value;
  const cat = document.getElementById('post-category').value;
  const opt = CATEGORY_OPTIONS[kind].find(o => o.value === cat) || CATEGORY_OPTIONS[kind][0];
  document.getElementById('url-prefix').textContent = opt.prefix;
  document.getElementById('boardgame-fields').classList.toggle('hidden', !(kind === 'review' && cat === 'tabuleiro'));
}

// ── SLUG & READ TIME ──────────────────────────────────────
function slugify(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

document.getElementById('post-h1').addEventListener('input', (e) => {
  if (state.mode === 'create' && !state.slugManual) {
    document.getElementById('post-slug').value = slugify(e.target.value);
  }
});

document.getElementById('post-slug').addEventListener('input', () => {
  state.slugManual = true;
});

function regenerateSlug() {
  state.slugManual = false;
  document.getElementById('post-slug').value = slugify(document.getElementById('post-h1').value);
}

visualEditor.addEventListener('input', () => {
  const text = (visualEditor.innerText || '').trim();
  const words = text ? text.split(/\s+/).length : 0;
  const mins = Math.max(1, Math.ceil(words / 180));
  document.getElementById('post-readtime').value = `${mins} min de leitura`;
});

// ── TOOLBAR ACTIONS ───────────────────────────────────────
function saveSelection() {
  const sel = window.getSelection();
  if (sel && sel.rangeCount > 0) {
    const range = sel.getRangeAt(0);
    if (visualEditor.contains(range.commonAncestorContainer)) {
      state.savedRange = range.cloneRange();
    }
  }
}

function restoreSelection() {
  visualEditor.focus();
  if (state.savedRange) {
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(state.savedRange);
  }
}

visualEditor.addEventListener('mouseup', saveSelection);
visualEditor.addEventListener('keyup', saveSelection);

function execCmd(cmd, value = null) {
  if (state.htmlMode) return showToast('Saia do modo HTML para usar os botões visuais.', 'error');
  visualEditor.focus();
  document.execCommand(cmd, false, value);
  saveSelection();
}

function formatBlock(tag) {
  execCmd('formatBlock', `<${tag}>`);
}

function insertLinkPrompt() {
  if (state.htmlMode) return;
  saveSelection();
  const url = prompt('Digite a URL do link (ex: https://...):', 'https://');
  if (url) {
    restoreSelection();
    document.execCommand('createLink', false, url);
  }
}

function toggleHtmlMode() {
  const btn = document.getElementById('btn-toggle-html');
  if (!state.htmlMode) {
    htmlEditor.value = visualEditor.innerHTML;
    visualEditor.style.display = 'none';
    htmlEditor.style.display = 'block';
    btn.style.background = 'var(--orange)';
    btn.style.color = '#fff';
    state.htmlMode = true;
  } else {
    visualEditor.innerHTML = htmlEditor.value;
    htmlEditor.style.display = 'none';
    visualEditor.style.display = 'block';
    btn.style.background = '';
    btn.style.color = '';
    state.htmlMode = false;
  }
}

function insertHtmlAtCursor(htmlStr) {
  if (state.htmlMode) {
    const start = htmlEditor.selectionStart || htmlEditor.value.length;
    htmlEditor.value = htmlEditor.value.slice(0, start) + '\n' + htmlStr + '\n' + htmlEditor.value.slice(start);
    return;
  }
  restoreSelection();
  document.execCommand('insertHTML', false, htmlStr + '<p><br></p>');
  saveSelection();
}

// ── COVER & INLINE IMAGES ─────────────────────────────────
function refreshCoverPreview() {
  const val = document.getElementById('post-cover').value.trim();
  const box = document.getElementById('cover-preview-box');
  if (!val) {
    box.innerHTML = '<span class="cover-preview-placeholder">Nenhuma capa selecionada</span>';
    return;
  }
  const src = /^(https?:)?\/\//i.test(val) || val.startsWith('/') ? val : '/' + val.replace(/^(\.\.\/)+/, '');
  box.innerHTML = `<img src="${src}" alt="Capa" onerror="this.parentElement.innerHTML='<span class=cover-preview-placeholder>Imagem não encontrada</span>'">`;
}

async function uploadBase64Image(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await fetch('/api/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filename: file.name, dataUrl: reader.result }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Falha no upload');
        if (!state.images.includes(json.path)) state.images.unshift(json.path);
        resolve(json);
      } catch (err) {
        reject(err);
      }
    };
    reader.readAsDataURL(file);
  });
}

async function uploadCoverFile(input) {
  const file = input.files && input.files[0];
  if (!file) return;
  try {
    showToast('Enviando imagem de capa...', 'success');
    const res = await uploadBase64Image(file);
    document.getElementById('post-cover').value = res.path;
    refreshCoverPreview();
    showToast('Capa enviada para images/ com sucesso!', 'success');
  } catch (e) {
    showToast(e.message, 'error');
  }
  input.value = '';
}

function openCoverGalleryPicker() {
  const grid = document.getElementById('cover-gallery-grid');
  grid.innerHTML = state.images.map(imgPath => `
    <div class="gallery-picker-item" onclick="selectCoverFromGallery('${imgPath}')">
      <img src="/${imgPath}" alt="${imgPath}">
      <span>${imgPath.replace('images/', '')}</span>
    </div>
  `).join('') || '<p>Nenhuma imagem encontrada em images/.</p>';
  openModal('cover-gallery-modal');
}

function selectCoverFromGallery(imgPath) {
  document.getElementById('post-cover').value = imgPath;
  refreshCoverPreview();
  closeModal('cover-gallery-modal');
}

function openImageModal(mode) {
  saveSelection();
  state.imageModalMode = mode;
  state.activeImageSlot = 1;
  document.getElementById('image-modal-title').textContent =
    mode === 'row' ? '🖼️🖼️ Inserir 2 Imagens Lado a Lado' : '🖼️ Inserir Imagem no Texto';
  document.getElementById('img-slot-2').classList.toggle('hidden', mode !== 'row');
  document.getElementById('inline-img-1').value = '';
  document.getElementById('inline-cap-1').value = '';
  document.getElementById('inline-img-2').value = '';
  document.getElementById('inline-cap-2').value = '';

  document.getElementById('inline-img-1').onfocus = () => { state.activeImageSlot = 1; };
  document.getElementById('inline-img-2').onfocus = () => { state.activeImageSlot = 2; };

  const grid = document.getElementById('inline-gallery-grid');
  grid.innerHTML = state.images.map(imgPath => `
    <div class="gallery-picker-item" onclick="pickInlineGallery('${imgPath}')">
      <img src="/${imgPath}" alt="${imgPath}">
      <span>${imgPath.replace('images/', '')}</span>
    </div>
  `).join('');
  openModal('image-modal');
}

function pickInlineGallery(imgPath) {
  const slot = state.imageModalMode === 'row' && document.getElementById('inline-img-1').value.trim() ? 2 : state.activeImageSlot;
  document.getElementById(`inline-img-${slot}`).value = imgPath;
}

async function uploadInlineImage(input, slot) {
  const file = input.files && input.files[0];
  if (!file) return;
  try {
    const res = await uploadBase64Image(file);
    document.getElementById(`inline-img-${slot}`).value = res.path;
    showToast('Imagem salva em images/!', 'success');
  } catch (e) {
    showToast(e.message, 'error');
  }
  input.value = '';
}

function toPreviewImgSrc(val) {
  if (!val) return '';
  if (/^(https?:)?\/\//i.test(val) || val.startsWith('/')) return val;
  return '/' + val.replace(/^(\.\.\/)+/, '');
}

function buildImgFigureHtml(src, cap) {
  const capHtml = cap ? `<div class="review-img-caption">${escapeAttr(cap)}</div>` : '';
  return `<div class="review-img-wrap"><img src="${toPreviewImgSrc(src)}" alt="${escapeAttr(cap || 'Imagem da matéria')}" class="gallery-thumb">${capHtml}</div>`;
}

function confirmInsertImage() {
  const src1 = document.getElementById('inline-img-1').value.trim();
  const cap1 = document.getElementById('inline-cap-1').value.trim();
  if (!src1) return showToast('Selecione ou envie a Imagem 1.', 'error');

  if (state.imageModalMode === 'row') {
    const src2 = document.getElementById('inline-img-2').value.trim();
    const cap2 = document.getElementById('inline-cap-2').value.trim();
    if (!src2) return showToast('Selecione ou envie a Imagem 2 para colocar lado a lado.', 'error');
    insertHtmlAtCursor(`<div class="review-img-row">${buildImgFigureHtml(src1, cap1)}${buildImgFigureHtml(src2, cap2)}</div>`);
  } else {
    insertHtmlAtCursor(buildImgFigureHtml(src1, cap1));
  }
  closeModal('image-modal');
}

// ── YOUTUBE EMBED ─────────────────────────────────────────
function openVideoModal() {
  saveSelection();
  document.getElementById('youtube-url-input').value = '';
  openModal('video-modal');
}

function extractYoutubeId(url) {
  const match = String(url).match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  return match ? match[1] : null;
}

function confirmInsertVideo() {
  const rawUrl = document.getElementById('youtube-url-input').value.trim();
  const vid = extractYoutubeId(rawUrl);
  if (!vid) return showToast('Link do YouTube inválido.', 'error');
  const embedUrl = `https://www.youtube.com/embed/${vid}`;
  const html = `<div class="video-embed-container"><iframe src="${embedUrl}" title="Vídeo YouTube" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div>`;
  insertHtmlAtCursor(html);
  closeModal('video-modal');
}

// ── PUBLISH / SAVE ────────────────────────────────────────
async function publishPost() {
  const h1Title = document.getElementById('post-h1').value.trim();
  const cardTitle = document.getElementById('post-card-title').value.trim();
  const slug = document.getElementById('post-slug').value.trim() || slugify(h1Title);
  const kind = document.getElementById('post-kind').value;
  const category = document.getElementById('post-category').value;
  const bodyHtml = state.htmlMode ? htmlEditor.value : visualEditor.innerHTML;

  if (!h1Title) return showToast('Digite o título da matéria ou resenha.', 'error');
  if (!slug) return showToast('Defina um slug válido para a URL.', 'error');

  let tagline = document.getElementById('post-tagline').value.trim();
  if (!tagline) {
    const plain = (visualEditor.innerText || '').replace(/\s+/g, ' ').trim();
    tagline = plain.length > 180 ? plain.slice(0, 177) + '...' : plain;
  }

  const payload = {
    mode: state.mode,
    originalId: state.originalId,
    originalKind: state.originalKind,
    originalCategory: state.originalCategory,
    kind,
    category,
    id: slug,
    title: cardTitle || h1Title,
    h1Title,
    tagline,
    metaDescription: document.getElementById('post-meta-desc').value.trim() || tagline,
    cover: document.getElementById('post-cover').value.trim(),
    author: document.getElementById('post-author').value.trim() || 'Resenhas & Etc',
    date: document.getElementById('post-date').value.trim() || state.todayDate,
    readTime: document.getElementById('post-readtime').value.trim() || '5 min de leitura',
    featured: document.getElementById('post-featured').checked,
    featuredMain: document.getElementById('post-featured-main').checked,
    showBanner: document.getElementById('post-show-banner').checked,
    rating: document.getElementById('post-rating').value,
    ageRating: document.getElementById('post-age').value.trim(),
    isRentable: document.getElementById('post-rentable').checked,
    marketPrice: document.getElementById('post-market-price').value,
    rental7: document.getElementById('post-rental-7').value,
    rental15: document.getElementById('post-rental-15').value,
    affiliateLink: document.getElementById('post-affiliate').value.trim(),
    bodyHtml,
  };

  const btn = document.getElementById('btn-publish');
  btn.disabled = true;
  btn.textContent = 'Salvando...';

  try {
    const res = await fetch('/api/publish', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.error || 'Erro ao publicar.');

    state.mode = 'edit';
    state.originalId = slug;
    state.originalKind = kind;
    state.originalCategory = category;
    state.slugManual = true;
    document.getElementById('editing-banner').classList.remove('hidden');
    document.getElementById('editing-id-label').textContent = slug;
    document.getElementById('legacy-warning').classList.add('hidden');
    btn.textContent = '💾 Salvar Alterações';

    const viewBtn = document.getElementById('btn-view-live');
    viewBtn.href = result.url;
    viewBtn.classList.remove('hidden');

    showToast(`✅ ${result.message} (${result.filePath})`, 'success');
    await loadData();
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = state.mode === 'edit' ? '💾 Salvar Alterações' : '🚀 Publicar no Site';
  }
}

// ── LIST, EDIT & DELETE ───────────────────────────────────
function setListFilter(filter, btnEl) {
  state.listFilter = filter;
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  renderPostsList();
}

function renderPostsList() {
  const container = document.getElementById('posts-list-container');
  const query = (document.getElementById('list-search').value || '').toLowerCase().trim();

  let items = [
    ...state.blogPosts.map(p => ({ ...p, kind: 'blog' })),
    ...state.catalog.map(c => ({ ...c, kind: 'review' })),
  ];

  if (state.listFilter !== 'all') {
    items = items.filter(i => i.kind === state.listFilter);
  }
  if (query) {
    items = items.filter(i => (i.title || '').toLowerCase().includes(query) || (i.id || '').toLowerCase().includes(query));
  }

  if (items.length === 0) {
    container.innerHTML = '<p style="color: var(--text-muted); padding: 1.5rem; text-align: center;">Nenhuma publicação encontrada.</p>';
    return;
  }

  container.innerHTML = items.map(item => {
    const thumb = toPreviewImgSrc(item.cover) || '/images/icone.png';
    const kindLabel = item.kind === 'blog' ? (item.categoryLabel || 'Blog') : `Resenha (${item.category})`;
    return `
      <div class="post-row">
        <img src="${thumb}" alt="" class="post-row-thumb" onerror="this.src='/images/icone.png'">
        <div class="post-row-info">
          <div class="post-row-title">${escapeAttr(item.title)}</div>
          <div class="post-row-meta">
            <span class="pill">${escapeAttr(kindLabel)}</span>
            ${item.featuredMain ? '<span class="pill pill-orange">🌟 Destaque Principal</span>' : ''}
            ${item.featured ? '<span class="pill pill-green">Em destaque</span>' : ''}
            <span><code>${escapeAttr(item.computedUrl)}</code></span>
          </div>
        </div>
        <div class="post-row-actions">
          <a href="${item.computedUrl}" target="_blank" class="btn btn-secondary btn-sm">👁️ Ver</a>
          <button class="btn btn-primary btn-sm" onclick="editPost('${item.kind}', '${item.id}')">✏️ Editar</button>
          <button class="btn btn-danger btn-sm" onclick="deletePost('${item.kind}', '${item.id}', '${item.category}')">🗑️</button>
        </div>
      </div>
    `;
  }).join('');
}

async function editPost(kind, id) {
  try {
    const res = await fetch(`/api/post?kind=${encodeURIComponent(kind)}&id=${encodeURIComponent(id)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Erro ao carregar artigo');

    const item = data.item;
    state.mode = 'edit';
    state.originalId = item.id;
    state.originalKind = kind;
    state.originalCategory = item.category;
    state.slugManual = true;

    document.getElementById('post-kind').value = kind;
    onKindChange(item.category);

    document.getElementById('post-h1').value = data.h1Title || item.title;
    document.getElementById('post-card-title').value = (data.h1Title && data.h1Title !== item.title) ? item.title : '';
    document.getElementById('post-slug').value = item.id;
    document.getElementById('post-tagline').value = item.tagline || item.excerpt || '';
    document.getElementById('post-meta-desc').value = data.metaDescription || '';
    document.getElementById('post-cover').value = item.cover || '';
    refreshCoverPreview();

    document.getElementById('post-author').value = data.author || item.author || 'Resenhas & Etc';
    document.getElementById('post-date').value = data.date || item.date || state.todayDate;
    document.getElementById('post-readtime').value = data.readTime || item.readTime || '5 min de leitura';
    document.getElementById('post-featured').checked = Boolean(item.featured);
    document.getElementById('post-featured-main').checked = Boolean(item.featuredMain);
    document.getElementById('post-show-banner').checked = Boolean(data.showBanner);

    if (kind === 'review') {
      document.getElementById('post-rating').value = item.rating || 4.0;
      document.getElementById('post-age').value = item.ageRating || '';
      document.getElementById('post-rentable').checked = Boolean(item.isRentable);
      document.getElementById('post-market-price').value = item.marketPrice || '';
      document.getElementById('post-rental-7').value = item.rental7 || '';
      document.getElementById('post-rental-15').value = item.rental15 || '';
      document.getElementById('post-affiliate').value = item.affiliateLink || '';
    }

    if (state.htmlMode) toggleHtmlMode();
    visualEditor.innerHTML = data.bodyHtml || '';

    document.getElementById('editing-banner').classList.remove('hidden');
    document.getElementById('editing-id-label').textContent = item.id;
    document.getElementById('legacy-warning').classList.toggle('hidden', !data.legacyTemplate);
    document.getElementById('btn-publish').textContent = '💾 Salvar Alterações';

    const viewBtn = document.getElementById('btn-view-live');
    viewBtn.href = item.url || (kind === 'blog' ? `/etc/${item.id}` : `${CATEGORY_OPTIONS[kind].find(o => o.value === item.category).prefix}${item.id}`);
    viewBtn.classList.remove('hidden');

    switchTab('editor');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function deletePost(kind, id, category) {
  if (!confirm(`Tem certeza que deseja excluir "${id}"? Isso removerá o arquivo HTML, o catálogo e o sitemap.`)) return;
  try {
    const res = await fetch('/api/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, id, category }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Erro ao excluir');
    showToast('Publicação excluída com sucesso.', 'success');
    if (state.mode === 'edit' && state.originalId === id) resetForm();
    await loadData();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function resetForm() {
  state.mode = 'create';
  state.originalId = null;
  state.originalKind = null;
  state.originalCategory = null;
  state.slugManual = false;
  if (state.htmlMode) toggleHtmlMode();

  document.getElementById('post-h1').value = '';
  document.getElementById('post-card-title').value = '';
  document.getElementById('post-slug').value = '';
  document.getElementById('post-tagline').value = '';
  document.getElementById('post-meta-desc').value = '';
  document.getElementById('post-cover').value = '';
  refreshCoverPreview();
  visualEditor.innerHTML = '';
  document.getElementById('post-date').value = state.todayDate;
  document.getElementById('post-author').value = 'Resenhas & Etc';
  document.getElementById('post-readtime').value = '5 min de leitura';
  document.getElementById('post-featured').checked = true;
  document.getElementById('post-featured-main').checked = false;
  document.getElementById('editing-banner').classList.add('hidden');
  document.getElementById('legacy-warning').classList.add('hidden');
  document.getElementById('btn-view-live').classList.add('hidden');
  document.getElementById('btn-publish').textContent = '🚀 Publicar no Site';
  onKindChange();
}

// ── GIT PUSH ──────────────────────────────────────────────
async function openGitModal() {
  openModal('git-modal');
  const pre = document.getElementById('git-status-pre');
  pre.textContent = 'Verificando alterações...';
  try {
    const res = await fetch('/api/git-status');
    const data = await res.json();
    pre.textContent = data.stdout || 'Nenhuma alteração local pendente.';
  } catch (e) {
    pre.textContent = 'Erro ao consultar git status.';
  }
}

async function executeGitPush() {
  const btn = document.getElementById('btn-git-push');
  const msg = document.getElementById('git-commit-msg').value.trim();
  btn.disabled = true;
  btn.textContent = 'Enviando...';
  try {
    const res = await fetch('/api/git-push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: msg }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.stderr || data.error || 'Falha no git push.');
    showToast(data.message, 'success');
    closeModal('git-modal');
    refreshGitBadge();
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = '🚀 Enviar para GitHub';
  }
}

// ── UTILS ─────────────────────────────────────────────────
function openModal(id) { document.getElementById(id).classList.add('open'); }
function closeModal(id) { document.getElementById(id).classList.remove('open'); }
function escapeAttr(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

let toastTimer = null;
function showToast(msg, type = 'success') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = `toast show ${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.classList.remove('show'); }, 4500);
}

onKindChange();
loadData();
