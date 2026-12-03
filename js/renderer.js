// 12-макетный студийный 16:9 (1280×720) рендерер DeckFlow + SVG-графики + умный Remix + автоскейлинг
import { formatSlideNumber, renderThemeOrnament, resolveVariant } from './themes.js';

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function titleSizeClass(str, largeMax = 38, medMax = 64) {
  const len = String(str || '').trim().length;
  if (len > medMax) return 'size-sm';
  if (len > largeMax) return 'size-md';
  return '';
}

function ed(path, editable) {
  return editable ? `contenteditable="true" spellcheck="false" data-edit="${path}"` : '';
}

function renderHeader(slide, idx, total, themeId, editable) {
  return `
    <div class="s-topbar">
      <div class="s-eyebrow" ${ed('eyebrow', editable)}>${esc(slide.eyebrow || '')}</div>
      <div class="s-index">${esc(formatSlideNumber(themeId, idx, total))}</div>
    </div>
    <div class="s-header">
      <h2 class="s-h2 ${titleSizeClass(slide.title, 38, 66)}" ${ed('title', editable)}>${esc(slide.title || '')}</h2>
      ${slide.subtitle ? `<p class="s-lead" ${ed('subtitle', editable)}>${esc(slide.subtitle)}</p>` : ''}
    </div>
  `;
}

function renderMediaBlock(slide, editable) {
  const fitClass = slide.imageFit === 'contain' ? 'fit-contain' : '';
  if (slide.imageUrl) {
    return `
      <div class="s-media-frame ${fitClass}">
        <img src="${esc(slide.imageUrl)}" alt="${esc(slide.imageCaption || slide.title || '')}" crossorigin="anonymous">
        ${slide.imageCaption ? `<div class="s-media-caption" ${ed('imageCaption', editable)}>${esc(slide.imageCaption)}</div>` : ''}
      </div>
    `;
  }
  return `
    <div class="s-media-frame">
      <div class="s-media-placeholder">
        <span class="s-media-placeholder-tag">AI Visual Brief</span>
        <div class="s-media-placeholder-title">${esc(slide.imageQuery || slide.title || 'Визуальный акцент')}</div>
        <div class="s-media-placeholder-brief">${esc(slide.imageBrief || 'Нажми кнопку «Фото» ниже, чтобы загрузить своё изображение, вставить Cmd+V или найти реальное фото в Wikimedia.')}</div>
      </div>
    </div>
  `;
}

// Программный векторный SVG-график (Horizontal Bar / Vertical Bar / Donut)
function renderSvgChart(chart) {
  const items = (chart?.items || []).slice(0, 6);
  if (!items.length) {
    return `<div class="s-card-text">Нет данных для графика</div>`;
  }
  const type = chart?.type || 'hbar';
  const unit = chart?.unit ? String(chart.unit) : '';
  const maxVal = Math.max(1, ...items.map((it) => Number(it.value) || 0));

  if (type === 'donut') {
    const total = items.reduce((acc, it) => acc + Math.max(0, Number(it.value) || 0), 0) || 1;
    const cx = 175; const cy = 175; const r = 122; const circ = 2 * Math.PI * r;
    const palette = ['var(--s-accent)', 'var(--s-accent-2, var(--s-accent))', '#64748B', '#D97706', '#6366F1', '#14B8A6'];
    let offset = 0;
    const arcs = items.map((it, i) => {
      const frac = Math.max(0, Number(it.value) || 0) / total;
      const dash = frac * circ;
      const seg = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${palette[i % palette.length]}" stroke-width="34" stroke-dasharray="${dash.toFixed(1)} ${circ.toFixed(1)}" stroke-dashoffset="${(-offset).toFixed(1)}" transform="rotate(-90 ${cx} ${cy})" />`;
      offset += dash;
      return seg;
    }).join('');

    const legend = items.map((it, i) => {
      const y = 52 + i * 50;
      const pct = Math.round(((Number(it.value) || 0) / total) * 100);
      return `
        <g transform="translate(360, ${y})">
          <rect x="0" y="0" width="14" height="14" rx="4" fill="${palette[i % palette.length]}"/>
          <text x="24" y="12" fill="var(--s-ink)" font-size="16" font-weight="600">${esc(String(it.label || '').slice(0, 26))}</text>
          <text x="24" y="32" fill="var(--s-muted)" font-size="14" font-family="var(--s-font-mono)">${esc(it.value)}${esc(unit)} (${pct}%)</text>
        </g>
      `;
    }).join('');

    return `
      <svg class="s-chart-svg" viewBox="0 0 680 360">
        ${arcs}
        <text x="${cx}" y="${cy - 4}" text-anchor="middle" fill="var(--s-ink)" font-size="34" font-weight="800" font-family="var(--s-font-head)">${Math.round(total)}${esc(unit)}</text>
        <text x="${cx}" y="${cy + 22}" text-anchor="middle" fill="var(--s-muted)" font-size="13" letter-spacing="1.5">TOTAL</text>
        ${legend}
      </svg>
    `;
  }

  if (type === 'bar') {
    const colW = 620 / items.length;
    const barW = Math.min(72, colW * 0.52);
    const baseY = 300;
    const maxH = 225;
    const cols = items.map((it, i) => {
      const val = Math.max(0, Number(it.value) || 0);
      const h = Math.max(8, (val / maxVal) * maxH);
      const x = 40 + i * colW + (colW - barW) / 2;
      const y = baseY - h;
      const isTop = val === maxVal;
      return `
        <g>
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="8" fill="${isTop ? 'var(--s-accent)' : 'var(--s-accent-2, var(--s-accent))'}" opacity="${isTop ? '1' : '0.68'}"/>
          <text x="${(x + barW / 2).toFixed(1)}" y="${(y - 12).toFixed(1)}" text-anchor="middle" fill="var(--s-ink)" font-size="16" font-weight="700" font-family="var(--s-font-mono)">${esc(it.value)}${esc(unit)}</text>
          <text x="${(x + barW / 2).toFixed(1)}" y="${baseY + 28}" text-anchor="middle" fill="var(--s-muted)" font-size="14" font-weight="600">${esc(String(it.label || '').slice(0, 14))}</text>
        </g>
      `;
    }).join('');
    return `
      <svg class="s-chart-svg" viewBox="0 0 700 350">
        <line x1="30" y1="${baseY}" x2="670" y2="${baseY}" stroke="var(--s-line)" stroke-width="1.5"/>
        ${cols}
      </svg>
    `;
  }

  // Horizontal Bar (по умолчанию — идеально читается с длинными подписями на русском и казахском!)
  const rowH = Math.min(62, 330 / items.length);
  const rows = items.map((it, i) => {
    const val = Math.max(0, Number(it.value) || 0);
    const w = Math.max(12, (val / maxVal) * 365);
    const y = 24 + i * rowH;
    const isTop = val === maxVal;
    return `
      <g>
        <text x="0" y="${y + 18}" fill="var(--s-ink)" font-size="15.5" font-weight="600">${esc(String(it.label || '').slice(0, 26))}</text>
        <rect x="220" y="${y + 3}" width="365" height="22" rx="7" fill="var(--s-line)" opacity="0.45"/>
        <rect x="220" y="${y + 3}" width="${w.toFixed(1)}" height="22" rx="7" fill="${isTop ? 'var(--s-accent)' : 'var(--s-accent-2, var(--s-accent))'}" opacity="${isTop ? '1' : '0.78'}"/>
        <text x="${(220 + w + 12).toFixed(1)}" y="${y + 19}" fill="var(--s-ink)" font-size="15" font-weight="700" font-family="var(--s-font-mono)">${esc(it.value)}${esc(unit)}</text>
      </g>
    `;
  }).join('');

  return `<svg class="s-chart-svg" viewBox="0 0 680 ${Math.max(260, 44 + items.length * rowH)}">${rows}</svg>`;
}

export function renderSlideHTML(slide, index, total, deck, opts = {}) {
  const editable = Boolean(opts.editable);
  const themeId = deck.theme || 'apple';
  const variant = resolveVariant(themeId, deck.variant);
  const layout = slide.layout || 'bento';
  const ornament = renderThemeOrnament(themeId);
  const footerLeft = deck.title || 'DeckFlow';
  const footerRight = slide.footerNote || formatSlideNumber(themeId, index, total);

  let inner = '';

  if (layout === 'cover') {
    const hasMedia = Boolean(slide.imageUrl);
    const fitClass = slide.imageFit === 'contain' ? 'fit-contain' : '';
    inner = `
      <div class="s-topbar">
        <div class="s-eyebrow" ${ed('eyebrow', editable)}>${esc(slide.eyebrow || deck.subtitle || 'DECKFLOW STUDIO')}</div>
        <div class="s-index">${esc(formatSlideNumber(themeId, index, total))}</div>
      </div>
      <div class="s-cover-grid ${hasMedia ? '' : 'no-media'}">
        <div>
          <h1 class="s-cover-title ${titleSizeClass(slide.title, 26, 46)}" ${ed('title', editable)}>${esc(slide.title || deck.title)}</h1>
          <p class="s-cover-sub" ${ed('subtitle', editable)}>${esc(slide.subtitle || '')}</p>
        </div>
        ${hasMedia ? `
          <div class="s-cover-media ${fitClass}">
            <img src="${esc(slide.imageUrl)}" alt="${esc(slide.title || '')}" crossorigin="anonymous">
          </div>
        ` : ''}
      </div>
      <div class="s-footer">
        <span ${ed('metaLeft', editable)}>${esc(slide.metaLeft || deck.author || 'DeckFlow Studio')}</span>
        <span ${ed('metaRight', editable)}>${esc(slide.metaRight || new Date().getFullYear())}</span>
      </div>
    `;
  } else if (layout === 'statement') {
    const quote = slide.quote || slide.title || '';
    inner = `
      <div class="s-topbar">
        <div class="s-eyebrow" ${ed('eyebrow', editable)}>${esc(slide.eyebrow || 'KEY THESIS')}</div>
        <div class="s-index">${esc(formatSlideNumber(themeId, index, total))}</div>
      </div>
      <div class="s-statement-wrap">
        <div class="s-quote-mark" aria-hidden="true">“</div>
        <p class="s-statement-text ${titleSizeClass(quote, 75, 130)}" ${ed('quote', editable)}>${esc(quote)}</p>
        ${slide.attribution ? `<div class="s-statement-attr" ${ed('attribution', editable)}>${esc(slide.attribution)}</div>` : ''}
        ${slide.subtitle ? `<p class="s-statement-note" ${ed('subtitle', editable)}>${esc(slide.subtitle)}</p>` : ''}
      </div>
      <div class="s-footer"><span>${esc(footerLeft)}</span><span>${esc(footerRight)}</span></div>
    `;
  } else if (layout === 'split') {
    const bullets = (slide.bullets || []).slice(0, 5);
    inner = `
      ${renderHeader(slide, index, total, themeId, editable)}
      <div class="s-body">
        <div class="s-split-grid">
          <div class="s-split-copy">
            ${slide.body ? `<p class="s-lead" style="margin:0;color:var(--s-ink)" ${ed('body', editable)}>${esc(slide.body)}</p>` : ''}
            <ul class="s-bullets">
              ${bullets.map((b, i) => `
                <li>
                  <span class="s-bullet-dot">${String(i + 1).padStart(2, '0')}</span>
                  <span ${ed(`bullets.${i}`, editable)}>${esc(b)}</span>
                </li>
              `).join('')}
            </ul>
          </div>
          ${renderMediaBlock(slide, editable)}
        </div>
      </div>
      <div class="s-footer"><span>${esc(footerLeft)}</span><span>${esc(footerRight)}</span></div>
    `;
  } else if (layout === 'metrics') {
    const metrics = (slide.metrics || []).slice(0, 3);
    const nCls = metrics.length <= 2 ? 'n-2' : 'n-3';
    inner = `
      ${renderHeader(slide, index, total, themeId, editable)}
      <div class="s-body">
        <div class="s-metrics-grid ${nCls}">
          ${metrics.map((m, i) => `
            <div class="s-metric-card">
              <div class="s-metric-val ${String(m.value || '').length > 7 ? 'size-sm' : ''}" ${ed(`metrics.${i}.value`, editable)}>${esc(m.value || '—')}</div>
              <div>
                <div class="s-metric-label" ${ed(`metrics.${i}.label`, editable)}>${esc(m.label || '')}</div>
                <p class="s-metric-note" ${ed(`metrics.${i}.note`, editable)}>${esc(m.note || '')}</p>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
      <div class="s-footer"><span>${esc(footerLeft)}</span><span>${esc(footerRight)}</span></div>
    `;
  } else if (layout === 'timeline') {
    const steps = (slide.steps || []).slice(0, 5);
    const nCls = steps.length <= 3 ? 'n-3' : steps.length === 4 ? 'n-4' : 'n-5';
    inner = `
      ${renderHeader(slide, index, total, themeId, editable)}
      <div class="s-body">
        <div class="s-timeline">
          <div class="s-timeline-track ${nCls}">
            <div class="s-timeline-rail" aria-hidden="true"></div>
            ${steps.map((st, i) => `
              <div class="s-tl-node">
                <span class="s-tl-date" ${ed(`steps.${i}.date`, editable)}>${esc(st.date || `0${i + 1}`)}</span>
                <span class="s-tl-dot" aria-hidden="true"></span>
                <div class="s-tl-card">
                  <h3 class="s-tl-title" ${ed(`steps.${i}.title`, editable)}>${esc(st.title || '')}</h3>
                  <p class="s-tl-text" ${ed(`steps.${i}.text`, editable)}>${esc(st.text || '')}</p>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
      <div class="s-footer"><span>${esc(footerLeft)}</span><span>${esc(footerRight)}</span></div>
    `;
  } else if (layout === 'comparison') {
    const left = slide.left || { title: 'Сторона A', tag: 'A', items: [] };
    const right = slide.right || { title: 'Сторона B', tag: 'B', items: [] };
    inner = `
      ${renderHeader(slide, index, total, themeId, editable)}
      <div class="s-body">
        <div class="s-comp-grid">
          <div class="s-comp-col">
            <div class="s-comp-head">
              <h3 ${ed('left.title', editable)}>${esc(left.title || '')}</h3>
              ${left.tag ? `<span class="s-comp-tag" ${ed('left.tag', editable)}>${esc(left.tag)}</span>` : ''}
            </div>
            <ul class="s-comp-list">
              ${(left.items || []).slice(0, 5).map((it, i) => `<li ${ed(`left.items.${i}`, editable)}>${esc(it)}</li>`).join('')}
            </ul>
          </div>
          <div class="s-comp-col right-col">
            <div class="s-comp-head">
              <h3 ${ed('right.title', editable)}>${esc(right.title || '')}</h3>
              ${right.tag ? `<span class="s-comp-tag" ${ed('right.tag', editable)}>${esc(right.tag)}</span>` : ''}
            </div>
            <ul class="s-comp-list">
              ${(right.items || []).slice(0, 5).map((it, i) => `<li ${ed(`right.items.${i}`, editable)}>${esc(it)}</li>`).join('')}
            </ul>
          </div>
        </div>
      </div>
      <div class="s-footer"><span>${esc(footerLeft)}</span><span>${esc(footerRight)}</span></div>
    `;
  } else if (layout === 'chart') {
    const notes = (slide.bullets || []).slice(0, 3);
    inner = `
      ${renderHeader(slide, index, total, themeId, editable)}
      <div class="s-body">
        <div class="s-chart-grid">
          <div class="s-chart-box">
            ${renderSvgChart(slide.chart)}
          </div>
          <div class="s-chart-aside">
            ${slide.chart?.takeaway ? `
              <div class="s-card accent-card">
                <div class="s-card-kicker">INSIGHT</div>
                <p class="s-card-text" style="color:var(--s-ink);font-weight:600" ${ed('chart.takeaway', editable)}>${esc(slide.chart.takeaway)}</p>
              </div>
            ` : ''}
            ${notes.map((n, i) => `
              <div class="s-card" style="padding:18px 20px">
                <p class="s-card-text" ${ed(`bullets.${i}`, editable)}>${esc(n)}</p>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
      <div class="s-footer"><span>${esc(footerLeft)}</span><span>${esc(footerRight)}</span></div>
    `;
  } else if (layout === 'gallery') {
    const items = (slide.gallery || []).slice(0, 3);
    const nCls = items.length <= 2 ? 'n-2' : 'n-3';
    inner = `
      ${renderHeader(slide, index, total, themeId, editable)}
      <div class="s-body">
        <div class="s-gallery-grid ${nCls}">
          ${items.map((g, i) => `
            <div class="s-gal-item">
              <div class="s-gal-media">
                ${g.imageUrl
                  ? `<img src="${esc(g.imageUrl)}" alt="${esc(g.title || '')}" crossorigin="anonymous">`
                  : `<div class="s-media-placeholder" style="height:100%"><span class="s-media-placeholder-tag">Visual ${i + 1}</span><div class="s-media-placeholder-brief">${esc(g.imageBrief || g.title || '')}</div></div>`}
              </div>
              <div class="s-gal-meta">
                <h3 class="s-gal-title" ${ed(`gallery.${i}.title`, editable)}>${esc(g.title || '')}</h3>
                <p class="s-gal-cap" ${ed(`gallery.${i}.caption`, editable)}>${esc(g.caption || '')}</p>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
      <div class="s-footer"><span>${esc(footerLeft)}</span><span>${esc(footerRight)}</span></div>
    `;
  } else if (layout === 'table') {
    const headers = (slide.table?.headers || []).slice(0, 5);
    const rows = (slide.table?.rows || []).slice(0, 5);
    inner = `
      ${renderHeader(slide, index, total, themeId, editable)}
      <div class="s-body">
        <div class="s-table-wrap">
          <table class="s-table">
            <thead>
              <tr>${headers.map((h, i) => `<th ${ed(`table.headers.${i}`, editable)}>${esc(h)}</th>`).join('')}</tr>
            </thead>
            <tbody>
              ${rows.map((r, ri) => `
                <tr>${(r || []).slice(0, headers.length || 5).map((cell, ci) => `<td ${ed(`table.rows.${ri}.${ci}`, editable)}>${esc(cell)}</td>`).join('')}</tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
      <div class="s-footer"><span>${esc(footerLeft)}</span><span>${esc(footerRight)}</span></div>
    `;
  } else if (layout === 'code') {
    const notes = (slide.bullets || []).slice(0, 3);
    inner = `
      ${renderHeader(slide, index, total, themeId, editable)}
      <div class="s-body">
        <div class="s-code-grid">
          <div class="s-code-box">
            <div class="s-code-bar">
              <span class="s-code-dots"><i></i><i></i><i></i></span>
              <span ${ed('codeLang', editable)}>${esc(slide.codeLang || 'architecture.ts')}</span>
            </div>
            <pre class="s-code-pre" ${ed('code', editable)}>${esc(slide.code || '')}</pre>
          </div>
          <div class="s-code-notes">
            ${notes.map((n, i) => `
              <div class="s-card" style="padding:20px 22px">
                <div class="s-card-kicker">0${i + 1}</div>
                <p class="s-card-text" style="color:var(--s-ink)" ${ed(`bullets.${i}`, editable)}>${esc(n)}</p>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
      <div class="s-footer"><span>${esc(footerLeft)}</span><span>${esc(footerRight)}</span></div>
    `;
  } else if (layout === 'closing') {
    const takeaways = (slide.takeaways || slide.bullets || []).slice(0, 4);
    const sources = (slide.sources || []).slice(0, 6);
    inner = `
      ${renderHeader(slide, index, total, themeId, editable)}
      <div class="s-body">
        <div class="s-closing-grid ${sources.length ? '' : 'no-sources'}">
          <div class="s-takeaways">
            ${takeaways.map((tk, i) => `
              <div class="s-takeaway-item">
                <span class="s-takeaway-num">0${i + 1}</span>
                <span class="s-takeaway-text" ${ed(`takeaways.${i}`, editable)}>${esc(tk)}</span>
              </div>
            `).join('')}
          </div>
          ${sources.length ? `
            <div class="s-sources-panel">
              <h3 class="s-sources-title">${esc(slide.sourcesTitle || 'Источники и литература')}</h3>
              <ol class="s-sources-list">
                ${sources.map((src, i) => `<li ${ed(`sources.${i}`, editable)}>${esc(src)}</li>`).join('')}
              </ol>
            </div>
          ` : ''}
        </div>
      </div>
      <div class="s-footer"><span>${esc(footerLeft)}</span><span>${esc(footerRight)}</span></div>
    `;
  } else {
    // BENTO (по умолчанию — 2, 3 или 4 структурированные карточки без воды)
    const cards = (slide.cards || []).slice(0, 4);
    const colCls = cards.length <= 2 ? 'cols-2' : cards.length === 3 ? 'cols-3' : 'cols-4';
    inner = `
      ${renderHeader(slide, index, total, themeId, editable)}
      <div class="s-body">
        <div class="s-bento-grid ${colCls}">
          ${cards.map((c, i) => `
            <div class="s-card ${c.accent ? 'accent-card' : ''}">
              <div class="s-card-kicker" ${ed(`cards.${i}.kicker`, editable)}>${esc(c.kicker || `0${i + 1}`)}</div>
              <div>
                <h3 class="s-card-title" ${ed(`cards.${i}.title`, editable)}>${esc(c.title || '')}</h3>
                <p class="s-card-text" style="margin-top:8px" ${ed(`cards.${i}.text`, editable)}>${esc(c.text || '')}</p>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
      <div class="s-footer"><span>${esc(footerLeft)}</span><span>${esc(footerRight)}</span></div>
    `;
  }

  return `
    <section class="slide-frame s-layout-${esc(layout)}" data-slide-theme="${esc(themeId)}" data-slide-variant="${esc(variant)}">
      ${ornament}
      <div class="s-inner">${inner}</div>
    </section>
  `;
}

// Безопасное обновление вложенного поля по data-edit пути (например, "cards.1.title" или "table.rows.0.2")
export function applyPathEdit(slide, path, value) {
  const parts = String(path || '').split('.');
  let cur = slide;
  for (let i = 0; i < parts.length - 1; i++) {
    const key = /^\d+$/.test(parts[i]) ? Number(parts[i]) : parts[i];
    if (cur[key] == null) cur[key] = /^\d+$/.test(parts[i + 1]) ? [] : {};
    cur = cur[key];
  }
  const last = /^\d+$/.test(parts[parts.length - 1]) ? Number(parts[parts.length - 1]) : parts[parts.length - 1];
  cur[last] = value;
}

// Умный Remix: переключение макета в 1 клик с автоматической миграцией текста и цифр
export function remixSlideLayout(slide, nextLayout) {
  const s = structuredClone(slide);
  const old = s.layout;
  if (old === nextLayout) return s;

  // Извлекаем универсальные текстовые тезисы из любого старого макета
  const pool = [];
  if (Array.isArray(s.bullets)) pool.push(...s.bullets);
  if (Array.isArray(s.cards)) pool.push(...s.cards.map((c) => `${c.title}: ${c.text}`.trim()));
  if (Array.isArray(s.steps)) pool.push(...s.steps.map((st) => `${st.date ? st.date + ' — ' : ''}${st.title}: ${st.text}`));
  if (Array.isArray(s.takeaways)) pool.push(...s.takeaways);
  if (s.left?.items) pool.push(...s.left.items);
  if (s.right?.items) pool.push(...s.right.items);
  if (s.quote) pool.push(s.quote);
  const cleanPool = pool.map((x) => String(x || '').trim()).filter(Boolean);
  const fallback = cleanPool.length ? cleanPool : [s.subtitle || s.title || 'Ключевой тезис'];

  s.layout = nextLayout;

  if (nextLayout === 'statement') {
    s.quote = s.quote || fallback[0];
    s.attribution = s.attribution || s.eyebrow || '';
  } else if (nextLayout === 'split') {
    s.bullets = s.bullets?.length ? s.bullets : fallback.slice(0, 4);
  } else if (nextLayout === 'bento') {
    if (!s.cards?.length) {
      s.cards = fallback.slice(0, 4).map((txt, i) => {
        const [head, ...rest] = txt.split(':');
        return {
          kicker: `0${i + 1}`,
          title: rest.length ? head.trim() : `Тезис ${i + 1}`,
          text: rest.length ? rest.join(':').trim() : txt,
          accent: i === 0,
        };
      });
    }
  } else if (nextLayout === 'timeline') {
    if (!s.steps?.length) {
      s.steps = fallback.slice(0, 4).map((txt, i) => {
        const [head, ...rest] = txt.split(':');
        return {
          date: `Этап 0${i + 1}`,
          title: rest.length ? head.trim() : `Шаг ${i + 1}`,
          text: rest.length ? rest.join(':').trim() : txt,
        };
      });
    }
  } else if (nextLayout === 'comparison') {
    if (!s.left?.items?.length) {
      const half = Math.max(1, Math.ceil(fallback.length / 2));
      s.left = { title: 'Подход A', tag: 'ДО', items: fallback.slice(0, half) };
      s.right = { title: 'Подход B', tag: 'ПОСЛЕ', items: fallback.slice(half).length ? fallback.slice(half) : fallback.slice(0, 2) };
    }
  } else if (nextLayout === 'metrics') {
    if (!s.metrics?.length) {
      s.metrics = fallback.slice(0, 3).map((txt, i) => ({
        value: ['100%', '3.2×', '24/7'][i] || `${i + 1}`,
        label: txt.slice(0, 36),
        note: txt,
      }));
    }
  } else if (nextLayout === 'chart') {
    if (!s.chart?.items?.length) {
      s.chart = {
        type: 'hbar',
        unit: '%',
        takeaway: fallback[0] || '',
        items: fallback.slice(0, 4).map((txt, i) => ({
          label: txt.slice(0, 22),
          value: [86, 68, 52, 34][i] || 40,
        })),
      };
    }
  } else if (nextLayout === 'table') {
    if (!s.table?.rows?.length) {
      s.table = {
        headers: ['Критерий', 'Ключевой факт', 'Значение'],
        rows: fallback.slice(0, 4).map((txt, i) => [`Пункт ${i + 1}`, txt, 'Высокое']),
      };
    }
  } else if (nextLayout === 'gallery') {
    if (!s.gallery?.length) {
      s.gallery = [0, 1, 2].map((i) => ({
        title: fallback[i]?.slice(0, 32) || `Кадр ${i + 1}`,
        caption: fallback[i] || '',
        imageUrl: i === 0 ? (s.imageUrl || '') : '',
        imageBrief: s.imageBrief || '',
      }));
    }
  } else if (nextLayout === 'code') {
    s.codeLang = s.codeLang || 'model.ts';
    s.code = s.code || `// ${s.title || 'Architecture'}\nexport const summary = [\n${fallback.slice(0, 3).map((x) => `  "${x.replace(/"/g, "'")}"`).join(',\n')}\n];`;
    s.bullets = s.bullets?.length ? s.bullets : fallback.slice(0, 3);
  } else if (nextLayout === 'closing') {
    s.takeaways = s.takeaways?.length ? s.takeaways : fallback.slice(0, 3);
    s.sources = s.sources || [];
  }
  return s;
}

// Идеальное масштабирование 1280×720 в любой контейнер (десктоп, превью, Telegram Mini App, Presenter)
export function fitSlideBox(viewportEl, stageWrapEl, scalerEl) {
  if (!viewportEl || !stageWrapEl || !scalerEl) return () => {};
  let rafId = 0;
  const recalc = () => {
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(() => {
      const rect = viewportEl.getBoundingClientRect();
      const cs = getComputedStyle(viewportEl);
      const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
      const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
      const availW = Math.max(120, rect.width - padX);
      const availH = Math.max(80, rect.height - padY);
      const scale = Math.min(availW / 1280, availH / 720);
      stageWrapEl.style.width = `${Math.round(1280 * scale)}px`;
      stageWrapEl.style.height = `${Math.round(720 * scale)}px`;
      scalerEl.style.setProperty('--slide-scale', String(scale));
    });
  };
  recalc();
  const ro = new ResizeObserver(recalc);
  ro.observe(viewportEl);
  return () => {
    cancelAnimationFrame(rafId);
    ro.disconnect();
  };
}
