// Главный экран DeckFlow (Google Flow Cinema Gallery: Hero Banner + парящий "+ Новый проект" + Витрина + 7 миров)
import { t, getLang } from '../i18n.js';
import { icon } from '../icons.js';
import { THEMES, getTheme } from '../themes.js';
import { SHOWCASE_DECKS, cloneShowcaseDeck } from '../demos.js';
import { listDecks, saveDeck, deleteDeck } from '../storage.js';
import { esc, renderSlideHTML } from '../renderer.js';
import { renderWorldCard, showToast } from '../ui.js';
import { haptic } from '../telegram.js';

function renderDeckThumb(deck) {
  if (deck.coverThumb) {
    return `<img class="deck-thumb-img" src="${esc(deck.coverThumb)}" alt="${esc(deck.title)}" loading="lazy">`;
  }
  const cover = deck.slides?.[0];
  if (!cover) return '';
  // Живая миниатюра первого слайда (скейлится под ширину карточки через ResizeObserver)
  return `
    <div class="live-card-thumb" data-live-thumb>
      <div class="slide-scaler" style="--slide-scale:0.28">
        ${renderSlideHTML(cover, 0, deck.slides.length, deck, { editable: false })}
      </div>
    </div>
  `;
}

function renderDeckCard(deck, lang) {
  const th = getTheme(deck.theme);
  const count = deck.slides?.length || 0;
  return `
    <article class="deck-card" data-deck-card="${esc(deck.id)}">
      <div class="deck-thumb" data-open-deck="${esc(deck.id)}" data-is-showcase="${deck.isShowcase ? '1' : '0'}">
        ${renderDeckThumb(deck)}
        <div class="deck-thumb-scrim"></div>
        <div class="deck-thumb-badges">
          <span class="pill-badge">${esc(th.name[lang] || th.name.ru)}</span>
          <span class="pill-badge">${esc(t('slidesCount', count))}</span>
        </div>
      </div>
      <div class="deck-card-body">
        <h3 class="deck-card-title" data-open-deck="${esc(deck.id)}" data-is-showcase="${deck.isShowcase ? '1' : '0'}">${esc(deck.title)}</h3>
        <div class="deck-card-meta">${esc(deck.subtitle || deck.author || '')}</div>
        <div class="deck-card-actions">
          <button type="button" class="btn btn-sm btn-white" data-open-deck="${esc(deck.id)}" data-is-showcase="${deck.isShowcase ? '1' : '0'}">
            ${t('openDeck')} ${icon('arrowRight', 14)}
          </button>
          <div style="display:flex;gap:6px">
            ${deck.isShowcase ? `
              <button type="button" class="btn btn-sm btn-glass" data-clone-showcase="${esc(deck.id)}" title="${esc(t('duplicateDeck'))}">
                ${icon('copy', 14)} ${t('duplicateDeck')}
              </button>
            ` : `
              <button type="button" class="btn btn-icon btn-sm btn-glass" data-del-deck="${esc(deck.id)}" title="${esc(t('deleteDeck'))}">
                ${icon('trash', 14)}
              </button>
            `}
          </div>
        </div>
      </div>
    </article>
  `;
}

export async function renderHome(container, nav) {
  const lang = getLang();
  const userDecks = await listDecks();

  container.innerHTML = `
    <div class="home-wrap">
      <!-- Google Flow Cinema Hero -->
      <section class="hero-stage">
        <div class="hero-banner">
          <img class="hero-bg" src="./assets/hero-banner.jpg" alt="DeckFlow Studio">
          <div class="hero-scrim"></div>
          <div class="hero-content">
            <div class="hero-eyebrow">${icon('sparkles', 13)} ${t('heroEyebrow')}</div>
            <h1 class="hero-title">${t('heroTitle')}</h1>
            <p class="hero-sub">${t('heroSub')}</p>
            <div class="hero-actions">
              <button type="button" class="btn btn-lg btn-white" id="hero-create-btn">
                ${icon('sparkles', 17)} ${t('heroCta')}
              </button>
              <button type="button" class="btn btn-lg btn-glass" id="hero-explore-btn">
                ${t('heroExplore')}
              </button>
            </div>
          </div>
        </div>

        <!-- Знаковый парящий стеклянный "+ Новый проект" как в Google Flow -->
        <button type="button" class="flow-create-float" id="float-create-btn">
          <span class="plus-ring">${icon('plus', 18)}</span>
          <span>${t('newProject')}</span>
        </button>
      </section>

      <!-- Твои проекты -->
      <section>
        <div class="section-head">
          <div>
            <h2>${t('sectionMyDecks')}</h2>
          </div>
          <div style="display:flex;gap:8px;align-items:center">
            <label class="btn btn-sm btn-glass" style="cursor:pointer">
              ${icon('upload', 14)} ${t('importJson')}
              <input type="file" id="import-json-input" accept=".json,application/json" hidden>
            </label>
          </div>
        </div>
        ${userDecks.length ? `
          <div class="deck-grid">
            ${userDecks.map((d) => renderDeckCard(d, lang)).join('')}
          </div>
        ` : `
          <div class="empty-strip">
            <span>${t('emptyMyDecks')}</span>
            <button type="button" class="btn btn-sm btn-white" id="empty-create-btn">${icon('plus', 15)} ${t('newProject')}</button>
          </div>
        `}
      </section>

      <!-- Витрина дизайн-миров (3 студийных примера) -->
      <section id="showcase-section">
        <div class="section-head">
          <div>
            <h2>${t('sectionShowcase')}</h2>
            <p>${t('sectionShowcaseSub')}</p>
          </div>
        </div>
        <div class="deck-grid">
          ${SHOWCASE_DECKS.map((d) => renderDeckCard(d, lang)).join('')}
        </div>
      </section>

      <!-- 7 визуальных миров -->
      <section id="worlds-section">
        <div class="section-head">
          <div>
            <h2>${t('sectionWorlds')}</h2>
            <p>${t('sectionWorldsSub')}</p>
          </div>
        </div>
        <div class="worlds-grid" id="home-worlds-grid">
          ${THEMES.map((th) => renderWorldCard(th, '', th.defaultVariant || '', lang, false)).join('')}
        </div>
      </section>
    </div>
  `;

  // Автоскейлинг живых миниатюр слайдов внутри карточек
  const ros = [];
  container.querySelectorAll('[data-live-thumb]').forEach((box) => {
    const scaler = box.querySelector('.slide-scaler');
    if (!scaler) return;
    const sync = () => {
      const w = box.parentElement?.clientWidth || 320;
      scaler.style.setProperty('--slide-scale', String(w / 1280));
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(box.parentElement);
    ros.push(ro);
  });

  // События Hero и кнопок создания
  const goCreate = (preset = {}) => {
    haptic('light');
    nav.goCreate(preset);
  };
  container.querySelector('#hero-create-btn')?.addEventListener('click', () => goCreate());
  container.querySelector('#float-create-btn')?.addEventListener('click', () => goCreate());
  container.querySelector('#empty-create-btn')?.addEventListener('click', () => goCreate());
  container.querySelector('#hero-explore-btn')?.addEventListener('click', () => {
    container.querySelector('#showcase-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  // Открытие презентаций (свои или витрина)
  container.querySelectorAll('[data-open-deck]').forEach((el) => {
    el.addEventListener('click', () => {
      haptic('select');
      nav.goEdit(el.dataset.openDeck);
    });
  });

  // Клонирование витрины
  container.querySelectorAll('[data-clone-showcase]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const copy = cloneShowcaseDeck(btn.dataset.cloneShowcase);
      if (!copy) return;
      await saveDeck(copy);
      haptic('success');
      showToast(t('savedToast'));
      nav.goEdit(copy.id);
    });
  });

  // Удаление своего проекта
  container.querySelectorAll('[data-del-deck]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await deleteDeck(btn.dataset.delDeck);
      haptic('warning');
      renderHome(container, nav);
    });
  });

  // Импорт .deckflow.json
  container.querySelector('#import-json-input')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (!Array.isArray(parsed.slides) || !parsed.slides.length) throw new Error('Invalid deck file');
      parsed.id = `deck-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      parsed.isShowcase = false;
      const saved = await saveDeck(parsed);
      haptic('success');
      showToast(t('savedToast'));
      nav.goEdit(saved.id);
    } catch {
      showToast('Некорректный файл проекта (.json)');
    }
  });

  // Клик по миру на Главной -> переход в Мастер с предвыбранным стилем и вариантом
  const selectedVariants = {};
  container.querySelector('#home-worlds-grid')?.addEventListener('click', (e) => {
    const varBtn = e.target.closest('[data-pick-variant]');
    if (varBtn) {
      e.stopPropagation();
      const [themeId, varId] = varBtn.dataset.pickVariant.split(':');
      selectedVariants[themeId] = varId;
      const th = getTheme(themeId);
      const card = varBtn.closest('.world-card');
      if (card) {
        const tmp = document.createElement('div');
        tmp.innerHTML = renderWorldCard(th, themeId, varId, lang, false);
        card.replaceWith(tmp.firstElementChild);
      }
      haptic('select');
      return;
    }
    const card = e.target.closest('[data-pick-theme]');
    if (card) {
      const themeId = card.dataset.pickTheme;
      goCreate({ theme: themeId, variant: selectedVariants[themeId] || getTheme(themeId).defaultVariant || '' });
    }
  });

  return () => ros.forEach((r) => r.disconnect());
}
