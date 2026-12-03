// 3-шаговый мастер создания презентации DeckFlow (упор на максимальное качество, не на спешку)
// Шаг 1: Бриф, файлы (PDF/DOCX/TXT/фото), собственные фото, режим/плотность/визуалы/мир
// Шаг 2: Интерактивная режиссура и план (Outline)
// Шаг 3: Студийная сборка и автоподбор HD-визуалов
import { t, getLang } from '../i18n.js';
import { icon } from '../icons.js';
import { THEMES, LAYOUTS, getTheme, resolveVariant } from '../themes.js';
import { parseSourceFile, compressImageFile } from '../files.js';
import { generateOutline, generateFullDeck } from '../ai.js?v=3';
import { saveDeck } from '../storage.js';
import { esc } from '../renderer.js';
import { renderWorldCard, showToast } from '../ui.js';
import { haptic } from '../telegram.js';

export function renderCreator(container, nav, preset = {}) {
  const uiLang = getLang();

  const state = {
    step: 1, // 1 = Brief, 2 = Outline, 3 = Assembly
    loading: false,
    assemblyStage: 1,
    brief: {
      topic: '',
      wishes: '',
      files: [],
      ownPhotos: [],
      mode: preset.mode || 'academic',
      density: 'balanced',
      lang: uiLang,
      slideCount: 8,
      academicStrict: true,
      visualMode: 'web', // 'web' | 'prompts' | 'user'
      theme: preset.theme || 'antiquity',
      variant: resolveVariant(preset.theme || 'antiquity', preset.variant),
    },
    outline: null,
    directorNote: '',
  };

  function renderStepper() {
    const steps = [
      { n: 1, label: t('step1Label') },
      { n: 2, label: t('step2Label') },
      { n: 3, label: t('step3Label') },
    ];
    return `
      <div class="stepper">
        ${steps.map((s) => {
          const cls = state.step === s.n ? 'active' : state.step > s.n ? 'done' : '';
          return `
            <div class="step-chip ${cls}">
              <span class="step-num">${state.step > s.n ? icon('check', 13) : `0${s.n}`}</span>
              <span>${esc(s.label)}</span>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  function renderStep1() {
    const b = state.brief;
    const modes = [
      { id: 'academic', label: t('modeAcademic') },
      { id: 'history', label: t('modeHistory') },
      { id: 'defense', label: t('modeDefense') },
      { id: 'it', label: t('modeIT') },
      { id: 'pitch', label: t('modePitch') },
    ];
    const densities = [
      { id: 'minimal', label: t('densityMinimal') },
      { id: 'balanced', label: t('densityBalanced') },
      { id: 'detailed', label: t('densityDetailed') },
    ];
    const counts = [6, 8, 10, 12, 15];

    container.innerHTML = `
      <div class="creator-wrap">
        ${renderStepper()}

        <div class="creator-head">
          <h1>${t('creatorTitle')}</h1>
          <p>${t('creatorSub')}</p>
        </div>

        <!-- 1. Контент, промпт, файлы -->
        <div class="studio-panel">
          <div class="field">
            <label class="field-label" for="cr-topic">${t('topicLabel')}</label>
            <textarea class="textarea" id="cr-topic" placeholder="${esc(t('topicPlaceholder'))}">${esc(b.topic)}</textarea>
          </div>

          <div class="field">
            <label class="field-label" for="cr-wishes">${t('wishesLabel')}</label>
            <textarea class="textarea textarea-sm" id="cr-wishes" placeholder="${esc(t('wishesPlaceholder'))}">${esc(b.wishes)}</textarea>
          </div>

          <div class="field">
            <div class="field-label">${t('filesLabel')}</div>
            <div class="dropzone" id="cr-file-drop">
              <div class="dropzone-title">${icon('file', 16)} PDF · DOCX · TXT · MD · JPG/PNG</div>
              <div class="dropzone-sub">${t('filesHint')}</div>
              <input type="file" id="cr-file-input" accept=".pdf,.docx,.txt,.md,.csv,image/*" multiple hidden>
            </div>
            ${b.files.length ? `
              <div class="file-chips">
                ${b.files.map((f, i) => `
                  <span class="file-chip">
                    ${icon(f.kind === 'image' ? 'image' : 'file', 13)}
                    <span>${esc(f.name)}</span>
                    <button type="button" data-rm-file="${i}" aria-label="Remove">${icon('close', 13)}</button>
                  </span>
                `).join('')}
              </div>
            ` : ''}
          </div>
        </div>

        <!-- 2. Формат, плотность, язык, точность -->
        <div class="studio-panel">
          <div class="field">
            <div class="field-label">${t('modeLabel')}</div>
            <div class="seg-row">
              ${modes.map((m) => `
                <button type="button" class="seg-btn ${b.mode === m.id ? 'active' : ''}" data-mode="${m.id}">${esc(m.label)}</button>
              `).join('')}
            </div>
          </div>

          <div class="form-grid-2">
            <div class="field">
              <div class="field-label">${t('densityLabel')}</div>
              <div class="seg-row">
                ${densities.map((d) => `
                  <button type="button" class="seg-btn ${b.density === d.id ? 'active' : ''}" data-density="${d.id}">${esc(d.label)}</button>
                `).join('')}
              </div>
            </div>

            <div class="field">
              <div class="field-label">${t('slideLangLabel')} & ${t('slideCountLabel')}</div>
              <div class="seg-row">
                ${['ru', 'kz', 'en'].map((lg) => `
                  <button type="button" class="seg-btn ${b.lang === lg ? 'active' : ''}" data-slang="${lg}">${lg.toUpperCase()}</button>
                `).join('')}
                <span style="width:1px;background:var(--border);margin:0 4px"></span>
                ${counts.map((c) => `
                  <button type="button" class="seg-btn ${b.slideCount === c ? 'active' : ''}" data-scount="${c}">${c}</button>
                `).join('')}
              </div>
            </div>
          </div>

          <div class="field" style="margin-top:16px">
            <div class="toggle-row" id="cr-academic-toggle" role="switch" aria-checked="${b.academicStrict}">
              <div>
                <div style="font-weight:600;font-size:0.88rem">${t('academicStrict')}</div>
                <div style="font-size:0.78rem;color:var(--ink-2)">${t('academicStrictHint')}</div>
              </div>
              <span class="switch ${b.academicStrict ? 'on' : ''}"></span>
            </div>
          </div>
        </div>

        <!-- 3. Работа с изображениями (3 режима из ответа #10) -->
        <div class="studio-panel">
          <div class="field">
            <div class="field-label">${t('visualModeLabel')}</div>
            <div class="choice-grid-3">
              <button type="button" class="choice-card ${b.visualMode === 'web' ? 'active' : ''}" data-vmode="web">
                <strong>${icon('globe', 15)} ${t('visualWeb')}</strong>
                <span>${t('visualWebHint')}</span>
              </button>
              <button type="button" class="choice-card ${b.visualMode === 'prompts' ? 'active' : ''}" data-vmode="prompts">
                <strong>${icon('sparkles', 15)} ${t('visualPrompts')}</strong>
                <span>${t('visualPromptsHint')}</span>
              </button>
              <button type="button" class="choice-card ${b.visualMode === 'user' ? 'active' : ''}" data-vmode="user">
                <strong>${icon('image', 15)} ${t('visualUser')}</strong>
                <span>${t('visualUserHint')}</span>
              </button>
            </div>
          </div>

          ${b.visualMode === 'user' || b.ownPhotos.length ? `
            <div class="field" style="margin-top:16px">
              <div class="field-label">${t('ownPhotosLabel')}</div>
              <div class="dropzone" id="cr-photo-drop">
                <div class="dropzone-title">${icon('upload', 16)} ${t('visualUploadBtn')}</div>
                <div class="dropzone-sub">${t('ownPhotosHint')}</div>
                <input type="file" id="cr-photo-input" accept="image/*" multiple hidden>
              </div>
              ${b.ownPhotos.length ? `
                <div class="own-photos-grid">
                  ${b.ownPhotos.map((p, i) => `
                    <div class="own-photo-card">
                      <img src="${esc(p.dataUrl)}" alt="${esc(p.name)}">
                      <div class="own-photo-foot">
                        <input type="text" data-photo-cap="${i}" value="${esc(p.caption)}" placeholder="Подпись (необяз.)">
                        <button type="button" class="btn btn-icon btn-sm btn-ghost" data-rm-photo="${i}">${icon('trash', 14)}</button>
                      </div>
                    </div>
                  `).join('')}
                </div>
              ` : ''}
            </div>
          ` : ''}
        </div>

        <!-- 4. Выбор из 7 визуальных миров (+ подварианты Мрамор/Обсидиан и Лазурит/Пергамент) -->
        <div class="studio-panel">
          <div class="field">
            <div class="field-label">${t('themePickLabel')}</div>
            <div class="worlds-grid" id="cr-worlds">
              ${THEMES.map((th) => renderWorldCard(th, b.theme, b.variant, uiLang, true)).join('')}
            </div>
          </div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
          <button type="button" class="btn btn-glass" id="cr-cancel">${icon('arrowLeft', 15)} ${t('backHome')}</button>
          <button type="button" class="btn btn-lg btn-white" id="cr-go-outline" ${state.loading ? 'disabled' : ''}>
            ${state.loading ? t('buildingOutline') : `${t('nextToOutline')} ${icon('arrowRight', 16)}`}
          </button>
        </div>
      </div>
    `;

    // Привязка текстовых полей
    container.querySelector('#cr-topic')?.addEventListener('input', (e) => { b.topic = e.target.value; });
    container.querySelector('#cr-wishes')?.addEventListener('input', (e) => { b.wishes = e.target.value; });

    // Файлы-источники
    const fileDrop = container.querySelector('#cr-file-drop');
    const fileInput = container.querySelector('#cr-file-input');
    const handleFiles = async (fileList) => {
      for (const file of [...(fileList || [])]) {
        try {
          const parsed = await parseSourceFile(file);
          b.files.push(parsed);
        } catch (err) {
          showToast(err.message || 'Ошибка чтения файла');
        }
      }
      render();
    };
    fileDrop?.addEventListener('click', () => fileInput?.click());
    fileDrop?.addEventListener('dragover', (e) => { e.preventDefault(); fileDrop.classList.add('drag'); });
    fileDrop?.addEventListener('dragleave', () => fileDrop.classList.remove('drag'));
    fileDrop?.addEventListener('drop', (e) => { e.preventDefault(); fileDrop.classList.remove('drag'); handleFiles(e.dataTransfer?.files); });
    fileInput?.addEventListener('change', (e) => handleFiles(e.target.files));
    container.querySelectorAll('[data-rm-file]').forEach((btn) => {
      btn.addEventListener('click', () => { b.files.splice(Number(btn.dataset.rmFile), 1); render(); });
    });

    // Свои фотографии для слайдов
    const photoDrop = container.querySelector('#cr-photo-drop');
    const photoInput = container.querySelector('#cr-photo-input');
    const handlePhotos = async (fileList) => {
      for (const file of [...(fileList || [])].slice(0, 12)) {
        if (!file.type.startsWith('image/')) continue;
        try {
          const img = await compressImageFile(file, 1400, 0.85);
          b.ownPhotos.push({ name: file.name, caption: '', ...img });
        } catch {}
      }
      render();
    };
    photoDrop?.addEventListener('click', () => photoInput?.click());
    photoDrop?.addEventListener('dragover', (e) => { e.preventDefault(); photoDrop.classList.add('drag'); });
    photoDrop?.addEventListener('dragleave', () => photoDrop.classList.remove('drag'));
    photoDrop?.addEventListener('drop', (e) => { e.preventDefault(); photoDrop.classList.remove('drag'); handlePhotos(e.dataTransfer?.files); });
    photoInput?.addEventListener('change', (e) => handlePhotos(e.target.files));
    container.querySelectorAll('[data-photo-cap]').forEach((inp) => {
      inp.addEventListener('input', (e) => { b.ownPhotos[Number(inp.dataset.photoCap)].caption = e.target.value; });
    });
    container.querySelectorAll('[data-rm-photo]').forEach((btn) => {
      btn.addEventListener('click', () => { b.ownPhotos.splice(Number(btn.dataset.rmPhoto), 1); render(); });
    });

    // Кнопки опций
    container.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => { b.mode = btn.dataset.mode; haptic('select'); render(); });
    });
    container.querySelectorAll('[data-density]').forEach((btn) => {
      btn.addEventListener('click', () => { b.density = btn.dataset.density; haptic('select'); render(); });
    });
    container.querySelectorAll('[data-slang]').forEach((btn) => {
      btn.addEventListener('click', () => { b.lang = btn.dataset.slang; haptic('select'); render(); });
    });
    container.querySelectorAll('[data-scount]').forEach((btn) => {
      btn.addEventListener('click', () => { b.slideCount = Number(btn.dataset.scount); haptic('select'); render(); });
    });
    container.querySelectorAll('[data-vmode]').forEach((btn) => {
      btn.addEventListener('click', () => { b.visualMode = btn.dataset.vmode; haptic('select'); render(); });
    });
    container.querySelector('#cr-academic-toggle')?.addEventListener('click', () => {
      b.academicStrict = !b.academicStrict;
      haptic('select');
      render();
    });

    // Выбор мира и подварианта
    container.querySelector('#cr-worlds')?.addEventListener('click', (e) => {
      const vBtn = e.target.closest('[data-pick-variant]');
      if (vBtn) {
        e.stopPropagation();
        const [thId, vId] = vBtn.dataset.pickVariant.split(':');
        b.theme = thId;
        b.variant = vId;
        haptic('select');
        render();
        return;
      }
      const card = e.target.closest('[data-pick-theme]');
      if (card) {
        b.theme = card.dataset.pickTheme;
        b.variant = resolveVariant(b.theme, b.variant);
        haptic('select');
        render();
      }
    });

    container.querySelector('#cr-cancel')?.addEventListener('click', () => nav.goHome());
    container.querySelector('#cr-go-outline')?.addEventListener('click', async () => {
      if (!b.topic.trim() && !b.files.length && !b.ownPhotos.length) {
        showToast('Введи тему, вставь текст или загрузи файл');
        return;
      }
      state.loading = true;
      render();
      try {
        haptic('light');
        state.outline = await generateOutline(b);
        state.step = 2;
        haptic('success');
      } catch (err) {
        showToast(err.message || 'Не удалось построить план');
        haptic('error');
      } finally {
        state.loading = false;
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  }

  function renderStep2() {
    const out = state.outline;
    const b = state.brief;
    const recTheme = getTheme(out.recommendedTheme);
    const showRecBanner = out.recommendedTheme && out.recommendedTheme !== b.theme;

    container.innerHTML = `
      <div class="creator-wrap">
        ${renderStepper()}

        <div class="creator-head">
          <h1>${t('outlineTitle')}</h1>
          <p>${t('outlineSub')}</p>
        </div>

        ${showRecBanner ? `
          <div class="outline-banner">
            <div>
              <div style="font-size:0.78rem;color:#C2BCFF;font-weight:700">${icon('sparkles', 13)} ${t('aiRecommendedTheme')} ${esc(recTheme.name[uiLang] || recTheme.name.ru)}</div>
              <div style="font-size:0.86rem;color:var(--ink);margin-top:2px">${esc(out.themeReason || '')}</div>
            </div>
            <button type="button" class="btn btn-sm btn-white" id="out-apply-rec">${t('applyTheme')}</button>
          </div>
        ` : ''}

        <div class="studio-panel">
          <div class="form-grid-2">
            <div class="field">
              <label class="field-label">Заголовок презентации</label>
              <input class="input" id="out-title" value="${esc(out.title)}">
            </div>
            <div class="field">
              <label class="field-label">Подзаголовок</label>
              <input class="input" id="out-sub" value="${esc(out.subtitle)}">
            </div>
          </div>
        </div>

        <div class="outline-list" id="out-list">
          ${out.slides.map((s, idx) => `
            <div class="outline-item" data-oidx="${idx}">
              <div class="outline-num">${String(idx + 1).padStart(2, '0')}</div>
              <div class="outline-fields">
                <div class="outline-row-top">
                  <input class="input" data-ofield="title" value="${esc(s.title)}" placeholder="Заголовок слайда">
                  <select class="select" data-ofield="layout">
                    ${LAYOUTS.map((l) => `<option value="${l.id}" ${s.layout === l.id ? 'selected' : ''}>${esc(l.name[uiLang] || l.name.ru)}</option>`).join('')}
                  </select>
                </div>
                <textarea class="textarea textarea-sm" style="min-height:60px;padding:9px 12px;font-size:0.85rem" data-ofield="goal" placeholder="Ключевая мысль и факты слайда">${esc(s.goal)}</textarea>
                ${s.imageBrief ? `
                  <div style="font-size:0.76rem;color:var(--ink-3);display:flex;align-items:center;gap:6px">
                    ${icon('image', 13)} <span>${esc(s.imageBrief)}</span>
                  </div>
                ` : ''}
              </div>
              <div class="outline-actions">
                <button type="button" class="btn btn-icon btn-sm btn-glass" data-omove="-1" ${idx === 0 ? 'disabled' : ''}>${icon('arrowUp', 14)}</button>
                <button type="button" class="btn btn-icon btn-sm btn-glass" data-omove="1" ${idx === out.slides.length - 1 ? 'disabled' : ''}>${icon('arrowDown', 14)}</button>
                <button type="button" class="btn btn-icon btn-sm btn-ghost" data-odel="${idx}" ${out.slides.length <= 3 ? 'disabled' : ''}>${icon('trash', 14)}</button>
              </div>
            </div>
          `).join('')}
        </div>

        <div style="margin-bottom:20px">
          <button type="button" class="btn btn-sm btn-glass" id="out-add-slide">${t('addOutlineSlide')}</button>
        </div>

        <div class="studio-panel">
          <div class="field">
            <label class="field-label" for="out-director-note">${t('directorNoteLabel')}</label>
            <textarea class="textarea textarea-sm" id="out-director-note" placeholder="${esc(t('directorNotePlaceholder'))}">${esc(state.directorNote)}</textarea>
          </div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
          <button type="button" class="btn btn-glass" id="out-back">${icon('arrowLeft', 15)} ${t('backToBrief')}</button>
          <button type="button" class="btn btn-lg btn-white" id="out-build">
            ${icon('sparkles', 16)} ${t('generateFinal')}
          </button>
        </div>
      </div>
    `;

    container.querySelector('#out-apply-rec')?.addEventListener('click', () => {
      b.theme = out.recommendedTheme;
      b.variant = resolveVariant(b.theme, out.recommendedVariant);
      haptic('success');
      showToast(`Стиль: ${recTheme.name[uiLang] || recTheme.name.ru}`);
      render();
    });

    container.querySelector('#out-title')?.addEventListener('input', (e) => { out.title = e.target.value; });
    container.querySelector('#out-sub')?.addEventListener('input', (e) => { out.subtitle = e.target.value; });
    container.querySelector('#out-director-note')?.addEventListener('input', (e) => { state.directorNote = e.target.value; });

    container.querySelectorAll('.outline-item').forEach((row) => {
      const idx = Number(row.dataset.oidx);
      row.querySelectorAll('[data-ofield]').forEach((inp) => {
        inp.addEventListener('input', (e) => { out.slides[idx][inp.dataset.ofield] = e.target.value; });
        inp.addEventListener('change', (e) => { out.slides[idx][inp.dataset.ofield] = e.target.value; });
      });
      row.querySelectorAll('[data-omove]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const dir = Number(btn.dataset.omove);
          const swap = idx + dir;
          if (swap < 0 || swap >= out.slides.length) return;
          [out.slides[idx], out.slides[swap]] = [out.slides[swap], out.slides[idx]];
          haptic('light');
          render();
        });
      });
      row.querySelector('[data-odel]')?.addEventListener('click', () => {
        if (out.slides.length <= 3) return;
        out.slides.splice(idx, 1);
        render();
      });
    });

    container.querySelector('#out-add-slide')?.addEventListener('click', () => {
      const insertAt = Math.max(1, out.slides.length - 1);
      out.slides.splice(insertAt, 0, {
        id: `out-${Date.now()}`,
        title: 'Новый слайд',
        layout: 'bento',
        goal: 'Раскрой дополнительный аспект темы',
        visualNeeded: false,
        imageBrief: '',
        imageQuery: '',
        userPhotoIndex: null,
      });
      render();
    });

    container.querySelector('#out-back')?.addEventListener('click', () => {
      state.step = 1;
      render();
    });

    container.querySelector('#out-build')?.addEventListener('click', async () => {
      state.step = 3;
      state.assemblyStage = 1;
      render();
      try {
        const deck = await generateFullDeck(b, out, state.directorNote, (stg) => {
          state.assemblyStage = stg;
          render();
        });
        const saved = await saveDeck(deck);
        haptic('success');
        nav.goEdit(saved.id);
      } catch (err) {
        showToast(err.message || 'Ошибка при сборке презентации');
        haptic('error');
        state.step = 2;
        render();
      }
    });
  }

  function renderStep3() {
    const stages = [
      { id: 1, text: t('assemblyStage1') },
      { id: 2, text: t('assemblyStage2') },
      { id: 3, text: t('assemblyStage3') },
    ];
    container.innerHTML = `
      <div class="creator-wrap">
        ${renderStepper()}
        <div class="assembly-stage">
          <div class="assembly-orb"></div>
          <h2 style="margin:0 0 8px;font-family:var(--font-display);font-size:1.55rem">${t('assemblyTitle')}</h2>
          <p style="margin:0;color:var(--ink-2);font-size:0.9rem">${esc(state.outline?.title || '')}</p>
          <div class="assembly-steps">
            ${stages.map((s) => {
              const cls = state.assemblyStage > s.id ? 'done' : state.assemblyStage === s.id ? 'active' : '';
              return `
                <div class="assembly-step ${cls}">
                  <span>${state.assemblyStage > s.id ? icon('check', 16) : icon('sparkles', 16)}</span>
                  <span>${esc(s.text)}</span>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    `;
  }

  function render() {
    if (state.step === 1) renderStep1();
    else if (state.step === 2) renderStep2();
    else renderStep3();
  }

  render();
  return () => {};
}
