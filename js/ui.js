// Общие UI-примитивы DeckFlow: Toast, Модальное окно и мини-превью 7 визуальных миров
import { icon } from './icons.js';
import { esc } from './renderer.js';
import { resolveVariant } from './themes.js';

let toastTimer = null;
export function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = String(msg || '');
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
}

let modalCleanup = null;

export function closeModal() {
  const bg = document.getElementById('modal-bg');
  if (!bg || bg.hidden) return;
  bg.classList.remove('open');
  document.body.classList.remove('no-scroll');
  if (modalCleanup) {
    modalCleanup();
    modalCleanup = null;
  }
  setTimeout(() => {
    if (!bg.classList.contains('open')) {
      bg.hidden = true;
      const panel = document.getElementById('modal-panel');
      if (panel) panel.innerHTML = '';
    }
  }, 220);
}

export function openModal(title, bodyHtml, onBind = null) {
  const bg = document.getElementById('modal-bg');
  const panel = document.getElementById('modal-panel');
  if (!bg || !panel) return;

  panel.innerHTML = `
    <div class="modal-head">
      <h3>${esc(title)}</h3>
      <button type="button" class="btn btn-icon btn-sm btn-glass" data-close-modal aria-label="Close">
        ${icon('close', 16)}
      </button>
    </div>
    <div class="modal-body">${bodyHtml}</div>
  `;

  bg.hidden = false;
  document.body.classList.add('no-scroll');
  requestAnimationFrame(() => bg.classList.add('open'));

  const onBgClick = (e) => {
    if (e.target === bg || e.target.closest('[data-close-modal]')) closeModal();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') closeModal();
  };

  bg.addEventListener('click', onBgClick);
  window.addEventListener('keydown', onKey);
  modalCleanup = () => {
    bg.removeEventListener('click', onBgClick);
    window.removeEventListener('keydown', onKey);
  };

  if (typeof onBind === 'function') onBind(panel);
}

// Единая эстетичная карточка дизайн-мира (используется на Главной, в Мастере и в Редакторе)
export function renderWorldCard(theme, selectedTheme, selectedVariant, lang = 'ru', compact = false) {
  const isSel = selectedTheme === theme.id;
  const activeVar = resolveVariant(theme.id, isSel ? selectedVariant : theme.defaultVariant);
  const vObj = theme.variants?.find((v) => v.id === activeVar);
  const pv = vObj ? vObj.preview : theme.preview;

  const sampleIndex = theme.id === 'antiquity'
    ? 'IV · XII'
    : theme.id === 'heritage'
      ? '✦ 04 / 12'
      : theme.id === 'linear'
        ? '04 // 12'
        : '04 / 12';

  const headFont = (theme.id === 'antiquity' || theme.id === 'heritage' || theme.id === 'consulting')
    ? "'Cormorant Garamond', 'Lora', Georgia, serif"
    : "'Manrope', 'Inter', sans-serif";

  const frameBorder = theme.id === 'antiquity' || theme.id === 'heritage'
    ? `box-shadow: inset 0 0 0 1px ${pv.accent}66;`
    : '';

  return `
    <div class="world-card ${isSel ? 'selected' : ''}" data-pick-theme="${theme.id}" role="button" tabindex="0">
      <div class="world-mini-slide" style="background:${pv.bg};color:${pv.ink};${frameBorder}">
        <div class="world-mini-top">
          <span style="color:${pv.accent}">${esc(theme.id.toUpperCase())}</span>
          <span>${sampleIndex}</span>
        </div>
        <div class="world-mini-title" style="font-family:${headFont}">
          ${esc(theme.name[lang] || theme.name.ru)}
        </div>
        <div class="world-mini-bars">
          <span style="width:42%;background:${pv.accent}"></span>
          <span style="width:24%;background:${pv.ink};opacity:0.22"></span>
          <span style="width:14%;background:${pv.ink};opacity:0.12"></span>
        </div>
      </div>

      <div class="world-card-info">
        <div class="world-card-name">${esc(theme.name[lang] || theme.name.ru)}</div>
        <div class="world-card-tag">${esc(theme.tag[lang] || theme.tag.ru)}</div>
        ${compact ? '' : `<div class="world-card-desc">${esc(theme.desc[lang] || theme.desc.ru)}</div>`}
      </div>

      ${theme.variants ? `
        <div class="variant-pills">
          ${theme.variants.map((v) => `
            <button type="button" class="variant-pill ${activeVar === v.id ? 'active' : ''}" data-pick-variant="${theme.id}:${v.id}">
              ${esc(v.label[lang] || v.label.ru)}
            </button>
          `).join('')}
        </div>
      ` : ''}
    </div>
  `;
}
