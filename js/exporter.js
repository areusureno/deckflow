// Мультиформатный экспорт DeckFlow без водяных знаков:
// 1) Векторный PDF 16:9 (1-в-1 со всеми шрифтами и SVG-орнаментами)
// 2) Редактируемый PowerPoint .pptx (PptxGenJS, ленивая загрузка)
// 3) PNG-карусель ZIP (html-to-image + JSZip, ленивая загрузка)
import { renderSlideHTML } from './renderer.js';
import { getThemePptxPalette, formatSlideNumber } from './themes.js';

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) { resolve(); return; }
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`Не удалось загрузить модуль экспорта: ${src}`));
    document.head.appendChild(s);
  });
}

function safeFileName(title) {
  return String(title || 'DeckFlow')
    .replace(/[^a-zA-Z0-9а-яА-ЯёЁәңғүұқөһӘҢҒҮҰҚӨҺ _-]+/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .slice(0, 48) || 'DeckFlow';
}

// ── 1. ИДЕАЛЬНЫЙ ВЕКТОРНЫЙ PDF 16:9 ──
export async function exportDeckPDF(deck) {
  const root = document.getElementById('print-root');
  if (!root) return;

  root.innerHTML = deck.slides
    .map((s, i) => `<div class="print-page">${renderSlideHTML(s, i, deck.slides.length, deck, { editable: false })}</div>`)
    .join('');

  // Дожидаемся загрузки шрифтов и всех картинок до печати
  try { await document.fonts?.ready; } catch {}
  const imgs = [...root.querySelectorAll('img')];
  await Promise.all(imgs.map((img) => {
    if (img.complete) return Promise.resolve();
    return new Promise((res) => {
      img.onload = res;
      img.onerror = res;
      setTimeout(res, 3500);
    });
  }));

  const prevTitle = document.title;
  document.title = safeFileName(deck.title);
  window.print();
  setTimeout(() => {
    document.title = prevTitle;
  }, 800);
}

// Преобразуем URL (относительный или внешний) в DataURL для надёжного встраивания в PPTX
async function toImageDataUrl(url) {
  if (!url) return null;
  if (url.startsWith('data:image/')) return url;
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result || ''));
      r.onerror = () => resolve(null);
      r.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

// ── 2. РЕДАКТИРУЕМЫЙ POWERPOINT (.pptx) ──
export async function exportDeckPPTX(deck) {
  await loadScript('https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js');
  const PptxGenJS = window.PptxGenJS;
  if (!PptxGenJS) throw new Error('PptxGenJS не загрузился');

  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE'; // 13.333 × 7.5 inches (16:9)
  pptx.title = deck.title || 'DeckFlow Presentation';
  pptx.author = deck.author || 'DeckFlow Studio';

  const pal = getThemePptxPalette(deck.theme, deck.variant);
  const total = deck.slides.length;

  for (let i = 0; i < total; i++) {
    const s = deck.slides[i];
    const slide = pptx.addSlide();
    slide.background = { color: pal.bg };

    // Декоративная рамка для исторических тем и акцентная линия
    if (deck.theme === 'antiquity' || deck.theme === 'heritage') {
      slide.addShape(pptx.ShapeType.rect, {
        x: 0.28, y: 0.24, w: 12.77, h: 7.02,
        fill: { color: pal.bg, transparency: 100 },
        line: { color: pal.accent, width: 1, transparency: 45 },
      });
    } else if (deck.theme === 'crimson') {
      slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 0.1, h: 7.5, fill: { color: pal.accent } });
    } else if (deck.theme === 'consulting') {
      slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.09, fill: { color: pal.accent } });
    }

    // Верхняя строка (eyebrow + номер слайда)
    slide.addText((s.eyebrow || '').toUpperCase(), {
      x: 0.72, y: 0.46, w: 8.5, h: 0.3,
      fontFace: pal.fontBody, fontSize: 10, bold: true, color: pal.accent, charSpacing: 2,
    });
    slide.addText(formatSlideNumber(deck.theme, i, total), {
      x: 10.6, y: 0.46, w: 2.0, h: 0.3, align: 'right',
      fontFace: pal.fontHead, fontSize: 11, bold: true, color: pal.muted,
    });

    const layout = s.layout || 'bento';

    if (layout === 'cover') {
      const hasImg = Boolean(s.imageUrl);
      const dataUrl = hasImg ? await toImageDataUrl(s.imageUrl) : null;
      slide.addText(s.title || deck.title, {
        x: 0.72, y: 1.75, w: dataUrl ? 6.6 : 11.4, h: 2.2,
        fontFace: pal.fontHead, fontSize: 40, bold: true, color: pal.ink, valign: 'middle',
      });
      if (s.subtitle) {
        slide.addText(s.subtitle, {
          x: 0.72, y: 4.15, w: dataUrl ? 6.4 : 10.0, h: 1.4,
          fontFace: pal.fontBody, fontSize: 17, color: pal.muted,
        });
      }
      if (dataUrl) {
        slide.addImage({ data: dataUrl, x: 7.65, y: 1.25, w: 4.95, h: 4.95, sizing: { type: 'cover', w: 4.95, h: 4.95 } });
      }
      slide.addText(s.metaLeft || deck.author || 'DeckFlow Studio', {
        x: 0.72, y: 6.72, w: 7, h: 0.3, fontFace: pal.fontBody, fontSize: 10.5, color: pal.muted,
      });
    } else if (layout === 'statement') {
      slide.addText(`“${s.quote || s.title || ''}”`, {
        x: 0.9, y: 1.6, w: 11.2, h: 3.1,
        fontFace: pal.fontHead, fontSize: 32, bold: true, italic: deck.theme === 'antiquity', color: pal.ink, valign: 'middle',
      });
      if (s.attribution) {
        slide.addText(`— ${s.attribution}`, {
          x: 0.9, y: 4.85, w: 10.5, h: 0.5,
          fontFace: pal.fontBody, fontSize: 15, bold: true, color: pal.accent,
        });
      }
      if (s.subtitle) {
        slide.addText(s.subtitle, {
          x: 0.9, y: 5.45, w: 10.2, h: 0.9,
          fontFace: pal.fontBody, fontSize: 14, color: pal.muted,
        });
      }
    } else {
      // Стандартный заголовок для остальных 10 макетов
      slide.addText(s.title || '', {
        x: 0.72, y: 0.85, w: 11.8, h: 0.8,
        fontFace: pal.fontHead, fontSize: 28, bold: true, color: pal.ink,
      });
      if (s.subtitle) {
        slide.addText(s.subtitle, {
          x: 0.72, y: 1.62, w: 10.8, h: 0.45,
          fontFace: pal.fontBody, fontSize: 13.5, color: pal.muted,
        });
      }
      const topY = s.subtitle ? 2.22 : 1.85;

      if (layout === 'split') {
        const lines = (s.bullets || []).slice(0, 5).map((b, bi) => ({
          text: `${String(bi + 1).padStart(2, '0')}  ${b}`,
          options: { breakLine: true, paraSpaceAfter: 12 },
        }));
        slide.addText(lines, { x: 0.72, y: topY, w: 5.8, h: 4.5, fontFace: pal.fontBody, fontSize: 15, color: pal.ink, valign: 'top' });
        const dataUrl = await toImageDataUrl(s.imageUrl);
        if (dataUrl) {
          slide.addImage({ data: dataUrl, x: 6.85, y: topY, w: 5.75, h: 4.45, sizing: { type: s.imageFit === 'contain' ? 'contain' : 'cover', w: 5.75, h: 4.45 } });
        } else {
          slide.addShape(pptx.ShapeType.roundRect, { x: 6.85, y: topY, w: 5.75, h: 4.45, fill: { color: pal.surface }, line: { color: pal.accent, width: 1 } });
          slide.addText(s.imageBrief || 'Слот для изображения', { x: 7.15, y: topY + 0.5, w: 5.15, h: 3.4, fontFace: pal.fontBody, fontSize: 14, color: pal.muted, valign: 'middle' });
        }
      } else if (layout === 'metrics') {
        const items = (s.metrics || []).slice(0, 3);
        const w = (11.9 - (items.length - 1) * 0.3) / Math.max(1, items.length);
        items.forEach((m, mi) => {
          const x = 0.72 + mi * (w + 0.3);
          slide.addShape(pptx.ShapeType.roundRect, { x, y: topY, w, h: 4.3, fill: { color: pal.surface }, line: { color: pal.muted, width: 0.5, transparency: 70 } });
          slide.addText(String(m.value || ''), { x: x + 0.3, y: topY + 0.35, w: w - 0.6, h: 1.2, fontFace: pal.fontHead, fontSize: 42, bold: true, color: pal.accent });
          slide.addText(String(m.label || ''), { x: x + 0.3, y: topY + 1.85, w: w - 0.6, h: 0.65, fontFace: pal.fontBody, fontSize: 16, bold: true, color: pal.ink });
          slide.addText(String(m.note || ''), { x: x + 0.3, y: topY + 2.55, w: w - 0.6, h: 1.4, fontFace: pal.fontBody, fontSize: 13, color: pal.muted });
        });
      } else if (layout === 'timeline') {
        const steps = (s.steps || []).slice(0, 5);
        const w = (11.9 - (steps.length - 1) * 0.22) / Math.max(1, steps.length);
        slide.addShape(pptx.ShapeType.line, { x: 0.72, y: topY + 0.55, w: 11.9, h: 0, line: { color: pal.accent, width: 1.5 } });
        steps.forEach((st, si) => {
          const x = 0.72 + si * (w + 0.22);
          slide.addText(String(st.date || ''), { x, y: topY, w, h: 0.4, fontFace: pal.fontBody, fontSize: 12, bold: true, color: pal.accent });
          slide.addShape(pptx.ShapeType.roundRect, { x, y: topY + 0.85, w, h: 3.55, fill: { color: pal.surface }, line: { color: pal.muted, width: 0.5, transparency: 72 } });
          slide.addText(String(st.title || ''), { x: x + 0.2, y: topY + 1.05, w: w - 0.4, h: 0.8, fontFace: pal.fontHead, fontSize: 15, bold: true, color: pal.ink });
          slide.addText(String(st.text || ''), { x: x + 0.2, y: topY + 1.9, w: w - 0.4, h: 2.2, fontFace: pal.fontBody, fontSize: 12.5, color: pal.muted });
        });
      } else if (layout === 'comparison') {
        const cols = [s.left || { title: 'A', items: [] }, s.right || { title: 'B', items: [] }];
        cols.forEach((col, ci) => {
          const x = ci === 0 ? 0.72 : 6.82;
          slide.addShape(pptx.ShapeType.roundRect, { x, y: topY, w: 5.8, h: 4.5, fill: { color: pal.surface }, line: { color: ci === 1 ? pal.accent : pal.muted, width: ci === 1 ? 1.5 : 0.6 } });
          slide.addText(String(col.title || ''), { x: x + 0.3, y: topY + 0.28, w: 5.2, h: 0.55, fontFace: pal.fontHead, fontSize: 20, bold: true, color: ci === 1 ? pal.accent : pal.ink });
          const lines = (col.items || []).slice(0, 5).map((it) => ({ text: `—  ${it}`, options: { breakLine: true, paraSpaceAfter: 10 } }));
          slide.addText(lines, { x: x + 0.3, y: topY + 1.0, w: 5.2, h: 3.2, fontFace: pal.fontBody, fontSize: 14, color: pal.ink });
        });
      } else if (layout === 'chart') {
        const items = (s.chart?.items || []).slice(0, 6);
        if (items.length) {
          slide.addChart(pptx.ChartType.bar, [{
            name: s.title || 'Data',
            labels: items.map((it) => String(it.label || '')),
            values: items.map((it) => Number(it.value) || 0),
          }], {
            x: 0.72, y: topY, w: 7.5, h: 4.4,
            barDir: s.chart?.type === 'bar' ? 'col' : 'bar',
            chartColors: [pal.accent],
            showLegend: false,
            showValue: true,
            valAxisLabelColor: pal.muted,
            catAxisLabelColor: pal.ink,
          });
        }
        const notes = [s.chart?.takeaway, ...(s.bullets || [])].filter(Boolean).slice(0, 3);
        notes.forEach((nt, ni) => {
          slide.addShape(pptx.ShapeType.roundRect, { x: 8.55, y: topY + ni * 1.48, w: 4.05, h: 1.32, fill: { color: pal.surface } });
          slide.addText(String(nt), { x: 8.75, y: topY + ni * 1.48 + 0.14, w: 3.65, h: 1.05, fontFace: pal.fontBody, fontSize: 12.5, color: pal.ink });
        });
      } else if (layout === 'table') {
        const rows = [];
        if (s.table?.headers?.length) {
          rows.push(s.table.headers.map((h) => ({ text: String(h), options: { bold: true, fill: pal.accent, color: 'FFFFFF' } })));
        }
        for (const r of (s.table?.rows || []).slice(0, 5)) {
          rows.push((r || []).map((c) => ({ text: String(c), options: { fill: pal.surface, color: pal.ink } })));
        }
        if (rows.length) {
          slide.addTable(rows, { x: 0.72, y: topY, w: 11.9, fontFace: pal.fontBody, fontSize: 13, border: { pt: 0.5, color: pal.muted } });
        }
      } else if (layout === 'code') {
        slide.addShape(pptx.ShapeType.roundRect, { x: 0.72, y: topY, w: 7.4, h: 4.45, fill: { color: '0B0D14' } });
        slide.addText(String(s.code || ''), { x: 0.96, y: topY + 0.24, w: 6.9, h: 4.0, fontFace: 'Courier New', fontSize: 12.5, color: 'E8ECF7' });
        (s.bullets || []).slice(0, 3).forEach((b, bi) => {
          slide.addShape(pptx.ShapeType.roundRect, { x: 8.42, y: topY + bi * 1.5, w: 4.2, h: 1.32, fill: { color: pal.surface } });
          slide.addText(String(b), { x: 8.62, y: topY + bi * 1.5 + 0.14, w: 3.8, h: 1.05, fontFace: pal.fontBody, fontSize: 13, color: pal.ink });
        });
      } else if (layout === 'gallery') {
        const items = (s.gallery || []).slice(0, 3);
        const w = (11.9 - (items.length - 1) * 0.25) / Math.max(1, items.length);
        for (let gi = 0; gi < items.length; gi++) {
          const item = items[gi];
          const x = 0.72 + gi * (w + 0.25);
          slide.addShape(pptx.ShapeType.roundRect, { x, y: topY, w, h: 4.45, fill: { color: pal.surface } });
          const dataUrl = await toImageDataUrl(item.imageUrl);
          if (dataUrl) {
            slide.addImage({ data: dataUrl, x, y: topY, w, h: 3.0, sizing: { type: 'cover', w, h: 3.0 } });
          }
          slide.addText(String(item.title || ''), { x: x + 0.18, y: topY + 3.12, w: w - 0.36, h: 0.45, fontFace: pal.fontHead, fontSize: 15, bold: true, color: pal.ink });
          slide.addText(String(item.caption || ''), { x: x + 0.18, y: topY + 3.6, w: w - 0.36, h: 0.75, fontFace: pal.fontBody, fontSize: 12, color: pal.muted });
        }
      } else if (layout === 'closing') {
        const tks = (s.takeaways || s.bullets || []).slice(0, 4);
        const hasSrc = Boolean(s.sources?.length);
        tks.forEach((tk, ti) => {
          slide.addShape(pptx.ShapeType.roundRect, { x: 0.72, y: topY + ti * 1.15, w: hasSrc ? 6.6 : 11.9, h: 0.98, fill: { color: pal.surface } });
          slide.addText(`0${ti + 1}   ${tk}`, { x: 0.92, y: topY + ti * 1.15 + 0.12, w: hasSrc ? 6.2 : 11.4, h: 0.75, fontFace: pal.fontBody, fontSize: 14, color: pal.ink });
        });
        if (hasSrc) {
          slide.addShape(pptx.ShapeType.roundRect, { x: 7.65, y: topY, w: 4.95, h: 4.45, fill: { color: pal.surface } });
          slide.addText(s.sourcesTitle || 'Источники', { x: 7.9, y: topY + 0.25, w: 4.45, h: 0.4, fontFace: pal.fontBody, fontSize: 12, bold: true, color: pal.accent });
          const srcLines = s.sources.slice(0, 6).map((sr, si) => ({ text: `${si + 1}. ${sr}`, options: { breakLine: true, paraSpaceAfter: 8 } }));
          slide.addText(srcLines, { x: 7.9, y: topY + 0.75, w: 4.45, h: 3.5, fontFace: pal.fontBody, fontSize: 11.5, color: pal.muted });
        }
      } else {
        // BENTO
        const cards = (s.cards || []).slice(0, 4);
        const twoRows = cards.length === 4;
        cards.forEach((c, ci) => {
          const cols = twoRows ? 2 : Math.max(1, cards.length);
          const col = ci % cols;
          const row = Math.floor(ci / cols);
          const w = (11.9 - (cols - 1) * 0.26) / cols;
          const h = twoRows ? 2.1 : 4.4;
          const x = 0.72 + col * (w + 0.26);
          const y = topY + row * (h + 0.24);
          slide.addShape(pptx.ShapeType.roundRect, { x, y, w, h, fill: { color: pal.surface }, line: { color: c.accent ? pal.accent : pal.muted, width: c.accent ? 1.4 : 0.5 } });
          slide.addText(String(c.kicker || `0${ci + 1}`), { x: x + 0.26, y: y + 0.2, w: w - 0.5, h: 0.3, fontFace: pal.fontBody, fontSize: 10.5, bold: true, color: pal.accent });
          slide.addText(String(c.title || ''), { x: x + 0.26, y: y + 0.55, w: w - 0.5, h: 0.55, fontFace: pal.fontHead, fontSize: 17, bold: true, color: pal.ink });
          slide.addText(String(c.text || ''), { x: x + 0.26, y: y + 1.15, w: w - 0.5, h: h - 1.3, fontFace: pal.fontBody, fontSize: 13, color: pal.muted });
        });
      }
    }

    if (s.notes) slide.addNotes(s.notes);
  }

  await pptx.writeFile({ fileName: `${safeFileName(deck.title)}.pptx` });
}

// ── 3. PNG-СЛАЙДЫ В ZIP-АРХИВЕ ──
export async function exportDeckPNGZip(deck, onProgress = () => {}) {
  await Promise.all([
    loadScript('https://cdn.jsdelivr.net/npm/html-to-image@1.11.11/dist/html-to-image.js'),
    loadScript('https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js'),
  ]);
  const htmlToImage = window.htmlToImage;
  const JSZip = window.JSZip;
  if (!htmlToImage || !JSZip) throw new Error('Не удалось загрузить генератор PNG/ZIP');

  const zip = new JSZip();
  const stage = document.createElement('div');
  stage.style.cssText = 'position:fixed;left:-9999px;top:0;width:1280px;height:720px;overflow:hidden;z-index:-1;';
  document.body.appendChild(stage);

  try {
    for (let i = 0; i < deck.slides.length; i++) {
      onProgress(i + 1, deck.slides.length);
      stage.innerHTML = renderSlideHTML(deck.slides[i], i, deck.slides.length, deck, { editable: false });
      const node = stage.firstElementChild;
      // Ждём картинки
      const imgs = [...stage.querySelectorAll('img')];
      await Promise.all(imgs.map((img) => img.complete ? Promise.resolve() : new Promise((r) => { img.onload = r; img.onerror = r; setTimeout(r, 2500); })));
      const dataUrl = await htmlToImage.toPng(node, { width: 1280, height: 720, pixelRatio: 1.5, cacheBust: true });
      const base64 = dataUrl.split(',')[1];
      zip.file(`slide-${String(i + 1).padStart(2, '0')}.png`, base64, { base64: true });
    }
    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeFileName(deck.title)}-slides.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  } finally {
    stage.remove();
  }
}
