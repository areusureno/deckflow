// Локальный разбор файлов прямо в браузере: PDF, DOCX, TXT, MD + сжатие фотографий
// Тяжёлые библиотеки (pdf.js, mammoth) подгружаются лениво только при загрузке PDF/DOCX.

let pdfjsPromise = null;
let mammothPromise = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) { resolve(); return; }
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`Не удалось загрузить ${src}`));
    document.head.appendChild(s);
  });
}

async function getPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.8.69/build/pdf.min.mjs')
      .then((mod) => {
        if (mod.GlobalWorkerOptions) {
          mod.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.8.69/build/pdf.worker.min.mjs';
        }
        return mod;
      });
  }
  return pdfjsPromise;
}

async function getMammoth() {
  if (!mammothPromise) {
    mammothPromise = loadScript('https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js')
      .then(() => window.mammoth);
  }
  return mammothPromise;
}

export async function compressImageFile(file, maxDim = 1400, quality = 0.85) {
  const dataUrl = await new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ''));
    r.onerror = () => reject(new Error('Не удалось прочитать изображение'));
    r.readAsDataURL(file);
  });

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      const ratio = Math.min(1, maxDim / Math.max(width, height));
      width = Math.max(1, Math.round(width * ratio));
      height = Math.max(1, Math.round(height * ratio));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);
      const out = canvas.toDataURL('image/jpeg', quality);
      // Маленькая превьюшка для быстрого анализа в Gemini Vision
      const thumbRatio = Math.min(1, 512 / Math.max(img.width, img.height));
      const tc = document.createElement('canvas');
      tc.width = Math.max(1, Math.round(img.width * thumbRatio));
      tc.height = Math.max(1, Math.round(img.height * thumbRatio));
      tc.getContext('2d').drawImage(img, 0, 0, tc.width, tc.height);
      const visionDataUrl = tc.toDataURL('image/jpeg', 0.72);
      resolve({
        dataUrl: out,
        visionBase64: visionDataUrl.replace(/^data:[^;]+;base64,/, ''),
        width,
        height,
      });
    };
    img.onerror = () => resolve({
      dataUrl,
      visionBase64: dataUrl.replace(/^data:[^;]+;base64,/, ''),
      width: 1200,
      height: 800,
    });
    img.src = dataUrl;
  });
}

export async function parseSourceFile(file) {
  const name = file.name || 'file';
  const ext = name.split('.').pop().toLowerCase();

  // Изображение (фото конспекта / страницы / схемы)
  if (file.type.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp'].includes(ext)) {
    const img = await compressImageFile(file, 1280, 0.82);
    return {
      id: `src-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'image',
      name,
      text: '',
      dataUrl: img.dataUrl,
      visionBase64: img.visionBase64,
    };
  }

  // Текстовые форматы
  if (['txt', 'md', 'csv', 'json', 'html'].includes(ext) || file.type.startsWith('text/')) {
    const text = await file.text();
    return {
      id: `src-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'text',
      name,
      text: text.slice(0, 32000),
    };
  }

  // PDF
  if (ext === 'pdf' || file.type === 'application/pdf') {
    const pdfjs = await getPdfJs();
    const buf = await file.arrayBuffer();
    const doc = await pdfjs.getDocument({ data: buf }).promise;
    const pages = Math.min(doc.numPages, 40);
    const chunks = [];
    for (let p = 1; p <= pages; p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      const line = content.items.map((it) => it.str || '').join(' ');
      if (line.trim()) chunks.push(`[Стр. ${p}] ${line.trim()}`);
    }
    return {
      id: `src-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'pdf',
      name,
      pages: doc.numPages,
      text: chunks.join('\n').slice(0, 36000),
    };
  }

  // DOCX
  if (ext === 'docx' || file.type.includes('wordprocessingml')) {
    const mammoth = await getMammoth();
    const buf = await file.arrayBuffer();
    const res = await mammoth.extractRawText({ arrayBuffer: buf });
    return {
      id: `src-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'docx',
      name,
      text: String(res?.value || '').slice(0, 36000),
    };
  }

  throw new Error(`Формат .${ext} не поддерживается. Используй PDF, DOCX, TXT, MD или фото.`);
}
