// Главная точка входа DeckFlow: навигация, Topbar, RU/KZ/EN локализация, настройки AI и Telegram Mini App
import { t, getLang, setLang } from './i18n.js';
import { icon } from './icons.js';
import { initTelegram, setTelegramBack, haptic } from './telegram.js';
import { getSettings, saveSettings } from './storage.js';
import { testAIConnection } from './ai.js?v=3';
import { esc } from './renderer.js';
import { openModal, closeModal, showToast } from './ui.js';
import { renderHome } from './views/home.js';
import { renderCreator } from './views/creator.js?v=3';
import { renderEditor } from './views/editor.js?v=3';

const topbarEl = document.getElementById('topbar');
const appEl = document.getElementById('app');

let activeCleanup = null;
let creatorPreset = {};

const nav = {
  goHome() {
    location.hash = '#home';
  },
  goCreate(preset = {}) {
    creatorPreset = preset || {};
    if (location.hash === '#create') renderRoute();
    else location.hash = '#create';
  },
  goEdit(id) {
    location.hash = `#edit/${encodeURIComponent(id)}`;
  },
};

function openSettingsModal() {
  const s = getSettings();
  const html = `
    <p style="margin:0 0 18px;font-size:0.88rem;color:var(--ink-2);line-height:1.55">${t('settingsSub')}</p>
    <form id="set-form" class="field">
      <div class="field">
        <label class="field-label" for="set-key">${t('apiKeyLabel')}</label>
        <input class="input" id="set-key" type="password" value="${esc(s.geminiKey)}" placeholder="${esc(t('apiKeyPlaceholder'))}" autocomplete="off">
      </div>
      <div class="field">
        <label class="field-label" for="set-edge">${t('edgeUrlLabel')}</label>
        <input class="input" id="set-edge" type="url" value="${esc(s.edgeUrl)}" placeholder="https://...supabase.co/functions/v1/ai-slides">
      </div>
      <div id="set-test-out" style="font-size:0.83rem;line-height:1.45;color:var(--ink-2);min-height:18px"></div>
      <div style="display:flex;justify-content:space-between;gap:10px;margin-top:8px;flex-wrap:wrap">
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-sm btn-glass" id="set-test">${icon('sparkles', 14)} Проверить связь</button>
          <button type="button" class="btn btn-sm btn-glass" id="set-clear">${t('clearKey')}</button>
        </div>
        <button type="submit" class="btn btn-white">${icon('check', 15)} ${t('saveSettings')}</button>
      </div>
    </form>
  `;
  openModal(t('settingsTitle'), html, (panel) => {
    const out = panel.querySelector('#set-test-out');
    panel.querySelector('#set-test')?.addEventListener('click', async () => {
      saveSettings({
        geminiKey: panel.querySelector('#set-key').value.trim(),
        edgeUrl: panel.querySelector('#set-edge').value.trim(),
      });
      if (out) { out.style.color = 'var(--ink-2)'; out.textContent = 'Проверяем подключение…'; }
      const res = await testAIConnection();
      if (out) {
        out.style.color = res.ok ? 'var(--emerald)' : 'var(--danger)';
        out.textContent = res.msg;
      }
      renderTopbar();
    });
    panel.querySelector('#set-clear')?.addEventListener('click', () => {
      saveSettings({ geminiKey: '' });
      panel.querySelector('#set-key').value = '';
      showToast(t('savedToast'));
      renderTopbar();
    });
    panel.querySelector('#set-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      saveSettings({
        geminiKey: panel.querySelector('#set-key').value.trim(),
        edgeUrl: panel.querySelector('#set-edge').value.trim(),
      });
      haptic('success');
      showToast(t('savedToast'));
      closeModal();
      renderTopbar();
    });
  });
}

function renderTopbar() {
  const lang = getLang();
  const s = getSettings();
  const hasAI = Boolean(s.geminiKey || s.edgeUrl);

  topbarEl.innerHTML = `
    <a href="#home" class="brand" id="brand-link">
      <span class="brand-mark">
        <img src="./assets/icon.svg" alt="" width="20" height="20">
      </span>
      <span>${t('brand')}</span>
      <span class="brand-sub">Studio</span>
    </a>

    <div class="topbar-nav">
      <div class="lang-switch" role="group" aria-label="Language">
        ${['ru', 'kz', 'en'].map((lg) => `
          <button type="button" class="${lang === lg ? 'active' : ''}" data-set-lang="${lg}">${lg.toUpperCase()}</button>
        `).join('')}
      </div>

      <button type="button" class="btn btn-sm btn-glass" id="top-settings-btn">
        ${hasAI ? '<span class="ai-dot"></span>' : icon('key', 14)}
        <span>${t('navSettings')}</span>
      </button>

      <button type="button" class="btn btn-sm btn-white" id="top-create-btn">
        ${icon('plus', 15)} <span>${t('navCreate')}</span>
      </button>
    </div>
  `;

  topbarEl.querySelectorAll('[data-set-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setLang(btn.dataset.setLang);
      haptic('select');
      renderTopbar();
      renderRoute();
    });
  });

  topbarEl.querySelector('#top-settings-btn')?.addEventListener('click', openSettingsModal);
  topbarEl.querySelector('#top-create-btn')?.addEventListener('click', () => nav.goCreate());
}

function parseRoute() {
  const raw = (location.hash || '#home').slice(1);
  const segs = raw.split('/').filter(Boolean).map(decodeURIComponent);
  return { name: segs[0] || 'home', arg: segs[1] || '' };
}

async function renderRoute() {
  if (typeof activeCleanup === 'function') {
    activeCleanup();
    activeCleanup = null;
  }

  const { name, arg } = parseRoute();

  if (name === 'create') {
    setTelegramBack(true, () => nav.goHome());
    activeCleanup = renderCreator(appEl, nav, creatorPreset);
  } else if (name === 'edit' && arg) {
    setTelegramBack(true, () => nav.goHome());
    activeCleanup = await renderEditor(appEl, arg, nav);
  } else {
    setTelegramBack(false);
    activeCleanup = await renderHome(appEl, nav);
  }
}

initTelegram();
document.documentElement.lang = getLang() === 'kz' ? 'kk' : getLang();
renderTopbar();
renderRoute();

window.addEventListener('hashchange', () => {
  renderRoute();
  window.scrollTo({ top: 0, behavior: 'instant' });
});
