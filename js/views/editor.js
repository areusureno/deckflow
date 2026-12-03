// Студийный редактор DeckFlow: лёгкий, плавный, с живым 1280×720 холстом,
// клик-редактированием, 1-клик сменой 7 миров + вариантов, Remix, Фото/Wikimedia, AI-правкой и Q&A
import { t, getLang } from '../i18n.js';
import { icon } from '../icons.js';
import { THEMES, LAYOUTS, getTheme, resolveVariant } from '../themes.js';
import { getDeck, saveDeck, downloadDeckJson } from '../storage.js';
import { SHOWCASE_DECKS, cloneShowcaseDeck } from '../demos.js';
import { renderSlideHTML, applyPathEdit, remixSlideLayout, fitSlideBox, esc } from '../renderer.js';
import { compressImageFile } from '../files.js';
import { searchEditorialImages } from '../media.js';
import { refineSlideAI, generateDefenseQA } from '../ai.js?v=3';
import { exportDeckPDF, exportDeckPPTX, exportDeckPNGZip } from '../exporter.js';
import { openPresenter } from './presenter.js';
import { openModal, closeModal, renderWorldCard, showToast } from '../ui.js';
import { haptic } from '../telegram.js';

export async function renderEditor(container, deckId, nav) {
  let deck = await getDeck(deckId);
  let isShowcasePreview = false;

  if (!deck) {
    const sc = SHOWCASE_DECKS.find((d) => d.id === deckId);
    if (sc) {
      deck = structuredClone(sc);
      isShowcasePreview = true;
    }
  }

  if (!deck) {
    nav.goHome();
    return () => {};
  }

  let activeIdx = 0;
  const undoStack = [];
  let cleanupFit = null;
  let saveTimer = null;
  let aiBusy = false;

  // При первой правке витринного дека автоматически создаём личную копию пользователя в IndexedDB
  async function persist() {
    if (isShowcasePreview) {
      const cloned = cloneShowcaseDeck(deck.id) || { ...deck, id: `deck-${Date.now()}` };
      cloned.title = deck.title;
      cloned.theme = deck.theme;
      cloned.variant = deck.variant;
      cloned.slides = deck.slides;
      cloned.qa = deck.qa || [];
      deck = cloned;
      isShowcasePreview = false;
      history.replaceState(null, '', `#edit/${deck.id}`);
    }
    if (deck.slides[0]?.imageUrl) deck.coverThumb = deck.slides[0].imageUrl;
    await saveDeck(deck);
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { persist(); }, 350);
  }

  function pushUndo() {
    undoStack.push(JSON.stringify({ title: deck.title, theme: deck.theme, variant: deck.variant, slides: deck.slides }));
    if (undoStack.length > 25) undoStack.shift();
  }

  function performUndo() {
    if (!undoStack.length) return;
    const prev = JSON.parse(undoStack.pop());
    deck.title = prev.title;
    deck.theme = prev.theme;
    deck.variant = prev.variant;
    deck.slides = prev.slides;
    activeIdx = Math.min(activeIdx, deck.slides.length - 1);
    haptic('light');
    persist();
    render();
  }

  // ── Модалка: Смена одного из 7 визуальных миров и подварианта ──
  function openThemePicker() {
    const lang = getLang();
    const renderBody = () => `
      <div class="worlds-grid" id="ed-worlds-grid">
        ${THEMES.map((th) => renderWorldCard(th, deck.theme, deck.variant, lang, true)).join('')}
      </div>
    `;
    openModal(t('themeBtn'), renderBody(), (panel) => {
      panel.addEventListener('click', (e) => {
        const vBtn = e.target.closest('[data-pick-variant]');
        if (vBtn) {
          e.stopPropagation();
          const [thId, vId] = vBtn.dataset.pickVariant.split(':');
          pushUndo();
          deck.theme = thId;
          deck.variant = vId;
          haptic('select');
          persist();
          render();
          panel.querySelector('.modal-body').innerHTML = renderBody();
          return;
        }
        const card = e.target.closest('[data-pick-theme]');
        if (card) {
          pushUndo();
          deck.theme = card.dataset.pickTheme;
          deck.variant = resolveVariant(deck.theme, deck.variant);
          haptic('select');
          persist();
          render();
          panel.querySelector('.modal-body').innerHTML = renderBody();
        }
      });
    });
  }

  // ── Модалка: Remix (переключение композиции слайда из 12 макетов) ──
  function openRemixModal() {
    const lang = getLang();
    const cur = deck.slides[activeIdx];
    const html = `
      <div class="seg-row" style="gap:10px">
        ${LAYOUTS.map((l) => `
          <button type="button" class="seg-btn ${cur.layout === l.id ? 'active' : ''}" data-remix-to="${l.id}" style="flex:1 1 44%;text-align:left;padding:12px 14px">
            ${esc(l.name[lang] || l.name.ru)}
          </button>
        `).join('')}
      </div>
    `;
    openModal(t('remixBtn'), html, (panel) => {
      panel.querySelectorAll('[data-remix-to]').forEach((btn) => {
        btn.addEventListener('click', () => {
          pushUndo();
          deck.slides[activeIdx] = remixSlideLayout(deck.slides[activeIdx], btn.dataset.remixTo);
          haptic('success');
          persist();
          closeModal();
          render();
        });
      });
    });
  }

  // ── Модалка: Фото (AI Visual Brief + Своё фото + Cmd+V + Поиск в Wikimedia HD) ──
  function openVisualsModal(gallerySlotIdx = null) {
    const slide = deck.slides[activeIdx];
    const isGal = slide.layout === 'gallery' && Array.isArray(slide.gallery);
    const slotIdx = isGal ? (gallerySlotIdx ?? 0) : null;
    const targetObj = isGal ? (slide.gallery[slotIdx] || slide.gallery[0]) : slide;
    const initialQuery = targetObj?.imageQuery || slide.imageQuery || slide.title || '';

    const html = `
      ${isGal ? `
        <div class="seg-row" style="margin-bottom:14px">
          ${slide.gallery.map((g, i) => `
            <button type="button" class="seg-btn ${i === slotIdx ? 'active' : ''}" data-gal-slot="${i}">Фото #${i + 1}</button>
          `).join('')}
        </div>
      ` : ''}

      ${(targetObj?.imageBrief || slide.imageBrief) ? `
        <div class="brief-box">
          <div class="ey">${icon('sparkles', 12)} ${t('visualBriefLabel')}</div>
          <p>${esc(targetObj?.imageBrief || slide.imageBrief)}</p>
        </div>
      ` : ''}

      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">
        <label class="btn btn-sm btn-white" style="cursor:pointer">
          ${icon('upload', 14)} ${t('visualUploadBtn')}
          <input type="file" id="vis-upload" accept="image/*" hidden>
        </label>
        ${!isGal ? `
          <button type="button" class="btn btn-sm btn-glass" id="vis-fit-toggle">
            ${slide.imageFit === 'contain' ? t('visualFitCover') : t('visualFitContain')}
          </button>
        ` : ''}
        ${targetObj?.imageUrl ? `
          <button type="button" class="btn btn-sm btn-danger" id="vis-remove">${icon('trash', 14)} ${t('visualRemove')}</button>
        ` : ''}
      </div>
      <div style="font-size:0.78rem;color:var(--ink-3);margin-bottom:16px">${t('visualPasteHint')}</div>

      <form id="vis-search-form" style="display:flex;gap:8px">
        <input class="input" id="vis-q" value="${esc(initialQuery)}" placeholder="${esc(t('visualSearchPlaceholder'))}" style="padding:10px 13px">
        <button type="submit" class="btn btn-white">${icon('search', 15)} ${t('visualSearchBtn')}</button>
      </form>
      <div class="wiki-grid" id="vis-results">
        <div style="grid-column:1/-1;color:var(--ink-3);font-size:0.84rem;padding:12px 0">Загрузка результатов из Wikimedia Commons…</div>
      </div>
    `;

    openModal(t('visualDrawerTitle'), html, (panel) => {
      const applyImage = (url, caption = '') => {
        pushUndo();
        if (isGal) {
          slide.gallery[slotIdx].imageUrl = url;
        } else {
          slide.imageUrl = url;
          if (!['cover', 'split'].includes(slide.layout)) {
            deck.slides[activeIdx] = remixSlideLayout(slide, 'split');
            deck.slides[activeIdx].imageUrl = url;
          }
          if (caption && !deck.slides[activeIdx].imageCaption) {
            deck.slides[activeIdx].imageCaption = caption;
          }
        }
        haptic('success');
        persist();
        closeModal();
        render();
      };

      panel.querySelectorAll('[data-gal-slot]').forEach((btn) => {
        btn.addEventListener('click', () => openVisualsModal(Number(btn.dataset.galSlot)));
      });

      panel.querySelector('#vis-upload')?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const img = await compressImageFile(file, 1400, 0.85);
        applyImage(img.dataUrl);
      });

      panel.querySelector('#vis-fit-toggle')?.addEventListener('click', () => {
        pushUndo();
        slide.imageFit = slide.imageFit === 'contain' ? 'cover' : 'contain';
        persist();
        closeModal();
        render();
      });

      panel.querySelector('#vis-remove')?.addEventListener('click', () => {
        pushUndo();
        if (isGal) slide.gallery[slotIdx].imageUrl = '';
        else slide.imageUrl = '';
        persist();
        closeModal();
        render();
      });

      const runSearch = async (q) => {
        const grid = panel.querySelector('#vis-results');
        if (!grid) return;
        grid.innerHTML = `<div style="grid-column:1/-1;color:var(--ink-3);font-size:0.84rem;padding:10px 0">Ищем HD-изображения…</div>`;
        const items = await searchEditorialImages(q, 12);
        if (!items.length) {
          grid.innerHTML = `<div style="grid-column:1/-1;color:var(--ink-3);font-size:0.84rem;padding:10px 0">Ничего не найдено — попробуй короткий запрос на английском (напр. «Alexander mosaic» или «Samarkand architecture»).</div>`;
          return;
        }
        grid.innerHTML = items.map((it, i) => `
          <div class="wiki-item" data-wiki-pick="${i}" title="${esc(it.title)}">
            <img src="${esc(it.thumb)}" alt="${esc(it.title)}" loading="lazy">
            <span>${esc(it.title)}</span>
          </div>
        `).join('');
        grid.querySelectorAll('[data-wiki-pick]').forEach((card) => {
          card.addEventListener('click', () => {
            const pick = items[Number(card.dataset.wikiPick)];
            if (pick) applyImage(pick.url, pick.title);
          });
        });
      };

      panel.querySelector('#vis-search-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        runSearch(panel.querySelector('#vis-q').value);
      });

      if (initialQuery) runSearch(initialQuery);
    });
  }

  // ── Модалка: Точечная AI-правка слайда ──
  function openAIPolishModal() {
    const actions = [
      { id: 'shorter', label: t('aiShorter') },
      { id: 'stronger', label: t('aiStronger') },
      { id: 'facts', label: t('aiFacts') },
      { id: 'translate_ru', label: t('aiTranslateRu') },
      { id: 'translate_kz', label: t('aiTranslateKz') },
      { id: 'translate_en', label: t('aiTranslateEn') },
      { id: 'rebuild', label: t('aiRegen') },
    ];
    const html = `
      <div class="seg-row" style="gap:10px">
        ${actions.map((a) => `
          <button type="button" class="seg-btn" data-ai-act="${a.id}" style="flex:1 1 44%;padding:13px 16px;text-align:left">
            ${icon('sparkles', 14)} ${esc(a.label)}
          </button>
        `).join('')}
      </div>
      <div id="ai-polish-status" style="margin-top:14px;font-size:0.84rem;color:var(--ink-2)"></div>
    `;
    openModal(t('aiPolishBtn'), html, (panel) => {
      panel.querySelectorAll('[data-ai-act]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          if (aiBusy) return;
          aiBusy = true;
          const st = panel.querySelector('#ai-polish-status');
          if (st) st.textContent = 'Gemini перерабатывает слайд…';
          panel.querySelectorAll('[data-ai-act]').forEach((b) => { b.disabled = true; });
          try {
            pushUndo();
            deck.slides[activeIdx] = await refineSlideAI(deck.slides[activeIdx], deck, btn.dataset.aiAct);
            haptic('success');
            await persist();
            closeModal();
            render();
            showToast('Слайд обновлён');
          } catch (err) {
            if (st) st.textContent = err.message || 'Ошибка AI';
            haptic('error');
          } finally {
            aiBusy = false;
            panel.querySelectorAll('[data-ai-act]').forEach((b) => { b.disabled = false; });
          }
        });
      });
    });
  }

  // ── Модалка: Речь докладчика (Speaker Notes) + 5 каверзных вопросов к защите ──
  function openNotesModal() {
    const slide = deck.slides[activeIdx];
    const renderQA = () => (deck.qa?.length
      ? deck.qa.map((item) => `
          <div class="qa-card">
            <div class="qa-q">${esc(item.q)}</div>
            <div class="qa-a">${esc(item.a)}</div>
          </div>
        `).join('')
      : `<div style="font-size:0.84rem;color:var(--ink-3)">Нажми кнопку выше — AI придумает 5 реальных вопросов от преподавателя/жюри именно по твоим слайдам.</div>`
    );

    const html = `
      <div class="field">
        <label class="field-label">${t('notesTitle')} (${activeIdx + 1} / ${deck.slides.length})</label>
        <textarea class="textarea" id="ed-notes-area" placeholder="${esc(t('notesPlaceholder'))}">${esc(slide.notes || '')}</textarea>
      </div>
      <div style="margin-top:22px;padding-top:18px;border-top:1px solid var(--border)">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px;flex-wrap:wrap">
          <strong style="font-size:0.94rem">${t('qaTitle')}</strong>
          <button type="button" class="btn btn-sm btn-white" id="ed-qa-btn">${icon('sparkles', 14)} ${t('qaGenBtn')}</button>
        </div>
        <div id="ed-qa-list">${renderQA()}</div>
      </div>
    `;
    openModal(t('notesBtn'), html, (panel) => {
      panel.querySelector('#ed-notes-area')?.addEventListener('input', (e) => {
        deck.slides[activeIdx].notes = e.target.value;
        scheduleSave();
      });
      panel.querySelector('#ed-qa-btn')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true;
        btn.textContent = 'Генерируем вопросы…';
        try {
          deck.qa = await generateDefenseQA(deck);
          await persist();
          const list = panel.querySelector('#ed-qa-list');
          if (list) list.innerHTML = renderQA();
          haptic('success');
        } catch (err) {
          showToast(err.message || 'Ошибка генерации Q&A');
        } finally {
          btn.disabled = false;
          btn.innerHTML = `${icon('sparkles', 14)} ${t('qaGenBtn')}`;
        }
      });
    });
  }

  // ── Модалка: Экспорт (PDF 16:9 / PPTX / PNG ZIP / JSON) ──
  function openExportModal() {
    const html = `
      <button type="button" class="export-card" id="exp-pdf">
        <div>
          <strong>${t('exportPdf')}</strong>
          <span>${t('exportPdfHint')}</span>
        </div>
        <span class="btn btn-sm btn-white">PDF</span>
      </button>
      <button type="button" class="export-card" id="exp-pptx">
        <div>
          <strong>${t('exportPptx')}</strong>
          <span>${t('exportPptxHint')}</span>
        </div>
        <span class="btn btn-sm btn-glass">.pptx</span>
      </button>
      <button type="button" class="export-card" id="exp-png">
        <div>
          <strong>${t('exportPng')}</strong>
          <span>${t('exportPngHint')}</span>
        </div>
        <span class="btn btn-sm btn-glass">ZIP</span>
      </button>
      <button type="button" class="export-card" id="exp-json">
        <div>
          <strong>${t('exportJson')}</strong>
          <span>${t('exportJsonHint')}</span>
        </div>
        <span class="btn btn-sm btn-glass">.json</span>
      </button>
      <div id="exp-status" style="margin-top:8px;font-size:0.82rem;color:var(--ink-2)"></div>
    `;
    openModal(t('exportBtn'), html, (panel) => {
      const setSt = (msg) => {
        const el = panel.querySelector('#exp-status');
        if (el) el.textContent = msg;
      };
      panel.querySelector('#exp-pdf')?.addEventListener('click', async () => {
        closeModal();
        await exportDeckPDF(deck);
      });
      panel.querySelector('#exp-pptx')?.addEventListener('click', async () => {
        setSt('Собираем редактируемый PowerPoint (.pptx)…');
        try {
          await exportDeckPPTX(deck);
          haptic('success');
          showToast('PPTX готов!');
          closeModal();
        } catch (err) {
          setSt(err.message || 'Ошибка экспорта PPTX');
        }
      });
      panel.querySelector('#exp-png')?.addEventListener('click', async () => {
        setSt('Рендерим PNG-слайды…');
        try {
          await exportDeckPNGZip(deck, (cur, tot) => setSt(`Рендер слайда ${cur} из ${tot}…`));
          haptic('success');
          showToast('ZIP со слайдами скачан!');
          closeModal();
        } catch (err) {
          setSt(err.message || 'Ошибка экспорта PNG');
        }
      });
      panel.querySelector('#exp-json')?.addEventListener('click', () => {
        downloadDeckJson(deck);
        haptic('success');
        closeModal();
      });
    });
  }

  // Глобальная вставка фото из буфера (Cmd+V / Ctrl+V) прямо на активный слайд
  async function onPaste(e) {
    if (document.activeElement?.isContentEditable || ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
    const item = [...(e.clipboardData?.items || [])].find((it) => it.type.startsWith('image/'));
    if (!item) return;
    const file = item.getAsFile();
    if (!file) return;
    e.preventDefault();
    const img = await compressImageFile(file, 1400, 0.85);
    pushUndo();
    const slide = deck.slides[activeIdx];
    if (slide.layout === 'gallery' && slide.gallery?.length) {
      const emptySlot = slide.gallery.find((g) => !g.imageUrl) || slide.gallery[0];
      emptySlot.imageUrl = img.dataUrl;
    } else {
      if (!['cover', 'split'].includes(slide.layout)) {
        deck.slides[activeIdx] = remixSlideLayout(slide, 'split');
      }
      deck.slides[activeIdx].imageUrl = img.dataUrl;
    }
    haptic('success');
    showToast('Фото вставлено из буфера');
    await persist();
    closeModal();
    render();
  }

  function onKeyDown(e) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !document.activeElement?.isContentEditable) {
      e.preventDefault();
      performUndo();
    }
  }

  function render() {
    if (cleanupFit) cleanupFit();
    const lang = getLang();
    const th = getTheme(deck.theme);
    const activeSlide = deck.slides[activeIdx];
    const variantLabel = th.variants?.find((v) => v.id === resolveVariant(deck.theme, deck.variant))?.label?.[lang] || '';

    container.innerHTML = `
      <div class="editor-shell">
        <div class="editor-toolbar">
          <div class="editor-toolbar-left">
            <button type="button" class="btn btn-sm btn-glass" id="ed-back">${icon('arrowLeft', 14)} ${t('backHome')}</button>
            <input class="deck-title-input" id="ed-deck-title" value="${esc(deck.title)}" aria-label="Deck title">
          </div>
          <div class="editor-toolbar-right">
            <button type="button" class="btn btn-icon btn-sm btn-glass" id="ed-undo" title="${esc(t('undo'))}" ${undoStack.length ? '' : 'disabled'}>${icon('undo', 15)}</button>
            <button type="button" class="btn btn-sm btn-glass" id="ed-theme">
              ${icon('palette', 14)} ${esc(th.name[lang] || th.name.ru)}${variantLabel ? ` · ${esc(variantLabel)}` : ''}
            </button>
            <button type="button" class="btn btn-sm btn-glass" id="ed-present">${icon('play', 14)} ${t('present')}</button>
            <button type="button" class="btn btn-sm btn-white" id="ed-export">${icon('download', 14)} ${t('exportBtn')}</button>
          </div>
        </div>

        <div class="editor-workspace">
          <!-- Лента слайдов -->
          <aside class="filmstrip" id="ed-filmstrip">
            ${deck.slides.map((s, i) => `
              <div class="thumb-item ${i === activeIdx ? 'active' : ''}" data-thumb-idx="${i}">
                <div class="thumb-meta">
                  <span>${String(i + 1).padStart(2, '0')}</span>
                  <span>${esc(s.layout)}</span>
                </div>
                <div class="thumb-canvas-box">
                  <div class="slide-scaler" style="--slide-scale:0.145">
                    ${renderSlideHTML(s, i, deck.slides.length, deck, { editable: false })}
                  </div>
                </div>
              </div>
            `).join('')}
            <button type="button" class="btn btn-sm btn-glass" id="ed-add-slide" style="margin-top:4px;flex:none">
              ${icon('plus', 14)} ${t('addSlide')}
            </button>
          </aside>

          <!-- Основной 16:9 холст + нижняя док-панель -->
          <div class="stage-column">
            <div class="stage-viewport" id="ed-stage-vp">
              <div class="slide-stage-wrap" id="ed-stage-wrap">
                <div class="slide-scaler" id="ed-stage-scaler">
                  ${renderSlideHTML(activeSlide, activeIdx, deck.slides.length, deck, { editable: true })}
                </div>
              </div>
            </div>

            <div class="stage-dock">
              <div class="dock-bar">
                <button type="button" class="btn btn-sm btn-glass" id="dock-remix">${icon('layout', 14)} ${t('remixBtn')}</button>
                <button type="button" class="btn btn-sm btn-glass" id="dock-visuals">${icon('image', 14)} ${t('visualsBtn')}</button>
                <button type="button" class="btn btn-sm btn-glass" id="dock-ai">${icon('sparkles', 14)} ${t('aiPolishBtn')}</button>
                <button type="button" class="btn btn-sm btn-glass" id="dock-notes">${icon('notes', 14)} ${t('notesBtn')}</button>
                <span class="dock-sep"></span>
                <button type="button" class="btn btn-icon btn-sm btn-ghost" id="dock-up" ${activeIdx === 0 ? 'disabled' : ''}>${icon('arrowUp', 14)}</button>
                <button type="button" class="btn btn-icon btn-sm btn-ghost" id="dock-down" ${activeIdx === deck.slides.length - 1 ? 'disabled' : ''}>${icon('arrowDown', 14)}</button>
                <button type="button" class="btn btn-icon btn-sm btn-ghost" id="dock-dup" title="${esc(t('duplicateDeck'))}">${icon('copy', 14)}</button>
                <button type="button" class="btn btn-icon btn-sm btn-ghost" id="dock-del" ${deck.slides.length <= 1 ? 'disabled' : ''} title="${esc(t('deleteDeck'))}">${icon('trash', 14)}</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    // Масштабирование основного слайда
    cleanupFit = fitSlideBox(
      container.querySelector('#ed-stage-vp'),
      container.querySelector('#ed-stage-wrap'),
      container.querySelector('#ed-stage-scaler')
    );

    // Точный масштаб миниатюр в ленте
    container.querySelectorAll('.thumb-canvas-box').forEach((box) => {
      const sc = box.querySelector('.slide-scaler');
      if (sc) sc.style.setProperty('--slide-scale', String((box.clientWidth || 180) / 1280));
    });

    // Inline клик-редактирование любого текста прямо на слайде
    const scaler = container.querySelector('#ed-stage-scaler');
    scaler?.addEventListener('focusin', (e) => {
      if (e.target.matches('[data-edit]')) pushUndo();
    });
    scaler?.addEventListener('input', (e) => {
      if (!e.target.matches('[data-edit]')) return;
      applyPathEdit(deck.slides[activeIdx], e.target.dataset.edit, e.target.innerText);
      scheduleSave();
    });

    // Клик по плейсхолдеру фото открывает окно выбора/поиска фото
    scaler?.querySelector('.s-media-placeholder')?.addEventListener('click', () => openVisualsModal());

    // Тулбар
    container.querySelector('#ed-back')?.addEventListener('click', () => nav.goHome());
    container.querySelector('#ed-deck-title')?.addEventListener('input', (e) => {
      deck.title = e.target.value;
      scheduleSave();
    });
    container.querySelector('#ed-undo')?.addEventListener('click', performUndo);
    container.querySelector('#ed-theme')?.addEventListener('click', openThemePicker);
    container.querySelector('#ed-present')?.addEventListener('click', () => openPresenter(deck, activeIdx));
    container.querySelector('#ed-export')?.addEventListener('click', openExportModal);

    // Переключение слайдов в ленте
    container.querySelectorAll('[data-thumb-idx]').forEach((item) => {
      item.addEventListener('click', () => {
        activeIdx = Number(item.dataset.thumbIdx);
        haptic('select');
        render();
      });
    });

    // Добавление нового слайда
    container.querySelector('#ed-add-slide')?.addEventListener('click', () => {
      pushUndo();
      const newSlide = {
        id: `sl-${Date.now()}`,
        layout: 'bento',
        eyebrow: 'НОВЫЙ РАЗДЕЛ',
        title: 'Ключевая идея слайда',
        subtitle: '',
        cards: [
          { kicker: '01', title: 'Первый тезис', text: 'Кликни прямо по тексту, чтобы отредактировать.', accent: true },
          { kicker: '02', title: 'Второй тезис', text: 'Смени макет в 1 клик кнопкой «Макет» внизу.' },
          { kicker: '03', title: 'Третий тезис', text: 'Добавь факты или сократи текст через «AI-правка».' },
        ],
        notes: '',
      };
      deck.slides.splice(activeIdx + 1, 0, newSlide);
      activeIdx++;
      haptic('light');
      persist();
      render();
    });

    // Док-панель
    container.querySelector('#dock-remix')?.addEventListener('click', openRemixModal);
    container.querySelector('#dock-visuals')?.addEventListener('click', () => openVisualsModal());
    container.querySelector('#dock-ai')?.addEventListener('click', openAIPolishModal);
    container.querySelector('#dock-notes')?.addEventListener('click', openNotesModal);

    container.querySelector('#dock-up')?.addEventListener('click', () => {
      if (activeIdx <= 0) return;
      pushUndo();
      [deck.slides[activeIdx - 1], deck.slides[activeIdx]] = [deck.slides[activeIdx], deck.slides[activeIdx - 1]];
      activeIdx--;
      haptic('light');
      persist();
      render();
    });

    container.querySelector('#dock-down')?.addEventListener('click', () => {
      if (activeIdx >= deck.slides.length - 1) return;
      pushUndo();
      [deck.slides[activeIdx + 1], deck.slides[activeIdx]] = [deck.slides[activeIdx], deck.slides[activeIdx + 1]];
      activeIdx++;
      haptic('light');
      persist();
      render();
    });

    container.querySelector('#dock-dup')?.addEventListener('click', () => {
      pushUndo();
      const copy = structuredClone(deck.slides[activeIdx]);
      copy.id = `sl-${Date.now()}`;
      deck.slides.splice(activeIdx + 1, 0, copy);
      activeIdx++;
      haptic('light');
      persist();
      render();
    });

    container.querySelector('#dock-del')?.addEventListener('click', () => {
      if (deck.slides.length <= 1) return;
      pushUndo();
      deck.slides.splice(activeIdx, 1);
      activeIdx = Math.max(0, activeIdx - 1);
      haptic('warning');
      persist();
      render();
    });
  }

  window.addEventListener('paste', onPaste);
  window.addEventListener('keydown', onKeyDown);
  render();

  return () => {
    if (cleanupFit) cleanupFit();
    clearTimeout(saveTimer);
    window.removeEventListener('paste', onPaste);
    window.removeEventListener('keydown', onKeyDown);
  };
}
