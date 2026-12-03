// Поиск реальных музейных, исторических и редакционных HD-фото через Wikimedia Commons API (CORS-safe, бесплатно)

const cache = new Map();

function stripHtml(raw) {
  return String(raw || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

async function queryCommons(q, limit = 12) {
  const clean = String(q || '').trim();
  if (!clean) return [];
  const key = `${clean.toLowerCase()}::${limit}`;
  if (cache.has(key)) return cache.get(key);

  const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(clean)}&gsrlimit=${limit}&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1280&format=json&origin=*`;

  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {});

    const filtered = pages
      .map((p) => {
        const info = p.imageinfo?.[0];
        if (!info) return null;
        const mime = String(info.mime || '').toLowerCase();
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) return null;
        const w = Number(info.width) || 0;
        const h = Number(info.height) || 0;
        if (w < 520 || h < 320) return null;
        const title = String(p.title || '').replace(/^File:/i, '').replace(/\.[^.]+$/, '').replace(/_/g, ' ');
        // Отсекаем скучные технические сканы, флаги-иконки, логотипы и текстовые страницы
        if (/\b(logo|icon|coat of arms|flag of|signature|seal of|page \d+|djvu)\b/i.test(title)) return null;

        const aspect = w / Math.max(1, h);
        // Предпочитаем горизонтальные/редакционные кадры для 16:9 слотов
        const aspectScore = aspect >= 1.05 && aspect <= 2.2 ? 3 : aspect >= 0.75 ? 1 : 0;
        const sizeScore = w >= 1200 ? 2 : 1;
        const artist = stripHtml(info.extmetadata?.Artist?.value || '').slice(0, 60);
        const license = stripHtml(info.extmetadata?.LicenseShortName?.value || '');
        return {
          url: info.thumburl || info.url,
          fullUrl: info.url,
          thumb: info.thumburl || info.url,
          title: title.slice(0, 88),
          credit: [artist, license || 'Wikimedia Commons'].filter(Boolean).join(' · '),
          width: w,
          height: h,
          score: aspectScore + sizeScore,
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score);

    cache.set(key, filtered);
    return filtered;
  } catch {
    return [];
  }
}

async function queryWikipediaImages(query, lang = 'ru', limit = 10) {
  const clean = String(query || '').trim();
  if (!clean) return [];
  const url = `https://${lang}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(clean)}&gsrlimit=${limit}&prop=pageimages&piprop=thumbnail|original&pithumbsize=1280&format=json&origin=*`;
  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {});
    return pages
      .map((p) => {
        const src = p.thumbnail?.source || p.original?.source;
        if (!src || /\.svg(\?|$)/i.test(src)) return null;
        const w = Number(p.thumbnail?.width || p.original?.width || 0);
        const h = Number(p.thumbnail?.height || p.original?.height || 0);
        if (w > 0 && w < 360) return null;
        return {
          url: src,
          fullUrl: p.original?.source || src,
          thumb: src,
          title: String(p.title || clean).slice(0, 88),
          credit: `Wikipedia (${lang.toUpperCase()})`,
          width: w || 1200,
          height: h || 800,
          score: 3,
        };
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

export async function searchEditorialImages(query, limit = 10) {
  const clean = String(query || '').trim();
  if (!clean) return [];
  const hasCyrillic = /[а-яА-ЯёЁәңғүұқөһӘҢҒҮҰҚӨҺ]/.test(clean);
  const hasKazakh = /[әңғүұқөһӘҢҒҮҰҚӨҺ]/.test(clean);

  // Если запрос на русском или казахском — ищем параллельно в Википедии (RU/KZ) и Wikimedia Commons
  if (hasCyrillic) {
    const [wikiPrimary, wikiRu, commons] = await Promise.all([
      hasKazakh ? queryWikipediaImages(clean, 'kk', limit) : Promise.resolve([]),
      queryWikipediaImages(clean, 'ru', limit),
      queryCommons(clean, Math.min(8, limit)),
    ]);
    const seen = new Set();
    const merged = [...wikiPrimary, ...wikiRu, ...commons].filter((it) => {
      if (seen.has(it.url)) return false;
      seen.add(it.url);
      return true;
    });
    if (merged.length) return merged.slice(0, limit);
  }

  let results = await queryCommons(clean, limit);
  if (results.length >= 3) return results;

  // Умный фоллбэк: пробуем EN Wikipedia + укороченный запрос из 2–3 слов
  const wikiEn = await queryWikipediaImages(clean, 'en', limit);
  if (wikiEn.length) {
    const seen = new Set(results.map((r) => r.url));
    for (const item of wikiEn) {
      if (!seen.has(item.url)) { results.push(item); seen.add(item.url); }
    }
  }
  if (results.length >= 3) return results.slice(0, limit);

  const words = clean.split(/\s+/).filter((w) => w.length > 2);
  if (words.length > 2) {
    const shorter = await queryCommons(words.slice(0, 3).join(' '), limit);
    if (shorter.length > results.length) results = shorter;
  }
  if (!results.length && words.length > 1) {
    results = await queryCommons(words.slice(0, 2).join(' '), limit);
  }
  return results.slice(0, limit);
}

export async function pickBestImageForSlide(query, usedUrls = new Set()) {
  const list = await searchEditorialImages(query, 10);
  const pick = list.find((item) => !usedUrls.has(item.url)) || list[0] || null;
  if (pick) usedUrls.add(pick.url);
  return pick;
}
