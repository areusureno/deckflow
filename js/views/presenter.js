// Полноэкранный режим выступления (Presenter Mode): переходы, свайпы, таймер, суфлёр и лазерная указка
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { renderSlideHTML, fitSlideBox, esc } from '../renderer.js';
import { haptic } from '../telegram.js';

export function openPresenter(deck, startIndex = 0) {
  const root = document.getElementById('presenter-root');
  if (!root || !deck?.slides?.length) return;

  let index = Math.max(0, Math.min(deck.slides.length - 1, startIndex));
  let showNotes = false;
  let laserOn = false;
  const startedAt = Date.now();
  let cleanupFit = null;
  let timerId = null;

  root.hidden = false;
  document.body.classList.add('no-scroll');
  try { root.requestFullscreen?.().catch(() => {}); } catch {}

  function fmtTime() {
    const sec = Math.floor((Date.now() - startedAt) / 1000);
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  function render() {
    if (cleanupFit) cleanupFit();
    const slide = deck.slides[index];
    root.innerHTML = `
      <div class="presenter-stage" id="p-stage">
        <div class="slide-stage-wrap" id="p-wrap" style="border-radius:10px">
          <div class="slide-scaler" id="p-scaler">
            ${renderSlideHTML(slide, index, deck.slides.length, deck, { editable: false })}
          </div>
        </div>
      </div>

      ${showNotes ? `
        <div class="presenter-notes">
          <div style="font-size:0.72rem;text-transform:uppercase;letter-spacing:0.08em;color:#A2A8B8;margin-bottom:6px;font-weight:700">
            ${t('notesTitle')} · ${index + 1} / ${deck.slides.length}
          </div>
          <div>${esc(slide.notes || t('noNotes'))}</div>
        </div>
      ` : ''}

      <div class="presenter-hud">
        <button type="button" class="btn btn-icon btn-sm btn-glass" id="p-prev" ${index === 0 ? 'disabled' : ''}>${icon('arrowLeft', 15)}</button>
        <span style="font-family:var(--font-mono);font-size:0.82rem;padding:0 6px">${index + 1} / ${deck.slides.length}</span>
        <button type="button" class="btn btn-icon btn-sm btn-glass" id="p-next" ${index === deck.slides.length - 1 ? 'disabled' : ''}>${icon('arrowRight', 15)}</button>
        <span class="dock-sep"></span>
        <span id="p-timer" style="font-family:var(--font-mono);font-size:0.78rem;color:#A2A8B8;display:inline-flex;align-items:center;gap:5px">${icon('clock', 13)} ${fmtTime()}</span>
        <span class="dock-sep"></span>
        <button type="button" class="btn btn-sm ${showNotes ? 'btn-white' : 'btn-glass'}" id="p-notes">${icon('notes', 14)} ${t('teleprompter')}</button>
        <button type="button" class="btn btn-sm ${laserOn ? 'btn-white' : 'btn-glass'}" id="p-laser">${icon('laser', 14)} ${t('laser')}</button>
        <button type="button" class="btn btn-sm btn-glass" id="p-exit">${icon('close', 14)} ${t('exitPresent')}</button>
      </div>

      <div class="presenter-laser" id="p-laser-dot" style="display:${laserOn ? 'block' : 'none'}"></div>
    `;

    cleanupFit = fitSlideBox(
      root.querySelector('#p-stage'),
      root.querySelector('#p-wrap'),
      root.querySelector('#p-scaler')
    );

    root.querySelector('#p-prev')?.addEventListener('click', prev);
    root.querySelector('#p-next')?.addEventListener('click', next);
    root.querySelector('#p-notes')?.addEventListener('click', () => {
      showNotes = !showNotes;
      haptic('select');
      render();
    });
    root.querySelector('#p-laser')?.addEventListener('click', () => {
      laserOn = !laserOn;
      haptic('select');
      render();
    });
    root.querySelector('#p-exit')?.addEventListener('click', close);
  }

  function prev() {
    if (index > 0) {
      index--;
      haptic('light');
      render();
    }
  }

  function next() {
    if (index < deck.slides.length - 1) {
      index++;
      haptic('light');
      render();
    }
  }

  function onKey(e) {
    if (e.key === 'Escape') { close(); return; }
    if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); next(); }
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); prev(); }
    if (e.key === 'n' || e.key === 'N') { showNotes = !showNotes; render(); }
    if (e.key === 'l' || e.key === 'L') { laserOn = !laserOn; render(); }
  }

  function onMove(e) {
    if (!laserOn) return;
    const dot = root.querySelector('#p-laser-dot');
    if (dot) {
      dot.style.left = `${e.clientX}px`;
      dot.style.top = `${e.clientY}px`;
    }
  }

  let touchStartX = 0;
  function onTouchStart(e) { touchStartX = e.changedTouches?.[0]?.clientX || 0; }
  function onTouchEnd(e) {
    const dx = (e.changedTouches?.[0]?.clientX || 0) - touchStartX;
    if (dx < -45) next();
    else if (dx > 45) prev();
  }

  function close() {
    if (cleanupFit) cleanupFit();
    clearInterval(timerId);
    window.removeEventListener('keydown', onKey);
    root.removeEventListener('mousemove', onMove);
    root.removeEventListener('touchstart', onTouchStart);
    root.removeEventListener('touchend', onTouchEnd);
    root.hidden = true;
    root.innerHTML = '';
    document.body.classList.remove('no-scroll');
    try { if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); } catch {}
  }

  window.addEventListener('keydown', onKey);
  root.addEventListener('mousemove', onMove);
  root.addEventListener('touchstart', onTouchStart, { passive: true });
  root.addEventListener('touchend', onTouchEnd, { passive: true });
  timerId = setInterval(() => {
    const el = root.querySelector('#p-timer');
    if (el) el.innerHTML = `${icon('clock', 13)} ${fmtTime()}`;
  }, 1000);

  render();
}
