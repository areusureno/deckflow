// 3-шаговый студийный AI-движок DeckFlow (Outline -> Art-Directed Full Deck -> Slide Polish & Defense Q&A)
// Поддерживает: 1) Supabase Edge Function (ключ скрыт на сервере) и 2) Личный ключ Google AI Studio в Настройках.
import { CONFIG } from './config.js?v=3';
import { getSettings } from './storage.js';
import { pickBestImageForSlide } from './media.js';
import { resolveVariant } from './themes.js';

const LANG_NAMES = {
  ru: 'русском',
  kz: 'казахском (используй грамотный академический казахский язык с правильными буквами ә, ң, ғ, ү, ұ, қ, ө, һ)',
  en: 'English',
};

const MODE_GUIDES = {
  academic: 'Университетский учебный доклад: ясная структура, тезисы без воды, логические переходы, готово к защите.',
  history: 'Историко-гуманитарное исследование: хронологическая точность, причинно-следственные связи, исторические деятели, первоисточники и цитаты.',
  defense: 'Защита дипломного или курсового проекта: актуальность, цель, методология, результаты в цифрах, выводы и практическая значимость.',
  it: 'IT / инженерная презентация: архитектура, стек, метрики производительности, реальный фрагмент кода или формула, сравнение компромиссов.',
  pitch: 'Стартап / бизнес-питч: проблема, решение, рынок в цифрах, бизнес-модель, конкурентное преимущество, роадмап.',
};

const DENSITY_GUIDES = {
  minimal: 'ЖЁСТКИЙ Apple Keynote минимализм: максимум 20–32 слова на слайд, короткие ударные заголовки (до 6 слов), воздух; всё подробное переноси в Speaker Notes.',
  balanced: 'Сбалансированный университетский стандарт: 35–55 слов на слайд, чёткие пункты по 8–14 слов, без «стены текста», подробности — в Speaker Notes.',
  detailed: 'Подробный читаемый дек (для самостоятельного чтения преподавателем): 55–80 слов на слайд, содержательные формулировки, но строго в границах карточек и сетки.',
};

function safeParseJson(raw) {
  let cleaned = String(raw || '').trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(cleaned || '{}');
  } catch {
    const first = cleaned.indexOf('{');
    const last = cleaned.lastIndexOf('}');
    if (first >= 0 && last > first) {
      return JSON.parse(cleaned.slice(first, last + 1));
    }
    throw new Error('AI вернул некорректный JSON — попробуй ещё раз.');
  }
}

async function discoverCandidateModels(apiKey) {
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`);
    if (!res.ok) return [];
    const data = await res.json();
    const models = (data.models || [])
      .filter((m) =>
        Array.isArray(m.supportedGenerationMethods) &&
        m.supportedGenerationMethods.includes('generateContent') &&
        /^models\/(gemini-|gemma-3-)/i.test(m.name) &&
        !/image|audio|tts|embed|aqa|veo|lyria|robotics|computer-use|live|dialog|exp-0|1\.0|1\.5/i.test(m.name)
      )
      .map((m) => String(m.name).replace(/^models\//, ''));

    // Сначала flash-lite (реже всего ловит 503), затем flash, затем pro, в самом конце gemma-3
    models.sort((a, b) => {
      const score = (n) => (
        /gemma/i.test(n) ? 4
          : /flash-lite/i.test(n) ? 0
            : /flash/i.test(n) ? 1
              : /pro/i.test(n) ? 2 : 3
      );
      return score(a) - score(b);
    });
    return models.slice(0, 10);
  } catch {
    return [];
  }
}

async function callGeminiDirect(apiKey, prompt, images = [], temperature = 0.45) {
  const parts = [{ text: prompt }];
  for (const img of images.slice(0, 6)) {
    if (!img?.base64) continue;
    parts.push({
      inline_data: {
        mime_type: img.mime || 'image/jpeg',
        data: img.base64,
      },
    });
  }

  const tried = new Set();
  const log = [];
  const candidates = [...CONFIG.PREFERRED_MODELS];
  const saw503 = [];
  let discoveredLoaded = false;
  let lastErr = 'Ошибка Gemini API';

  const invokeModel = async (model) => {
    const isGemma = /^gemma/i.test(model);
    const reqParts = isGemma ? [{ text: prompt }] : parts;
    const generationConfig = isGemma
      ? { temperature }
      : { temperature, responseMimeType: 'application/json' };
    try {
      return await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: reqParts }],
            generationConfig,
          }),
        }
      );
    } catch {
      throw new Error('Не удалось достучаться до Google Gemini API. Проверь интернет / VPN или блокировщик рекламы.');
    }
  };

  for (let i = 0; i < candidates.length && tried.size < 9; i++) {
    const model = candidates[i];
    if (!model || tried.has(model)) continue;
    tried.add(model);

    const res = await invokeModel(model);
    if (res.ok) {
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
      return safeParseJson(text);
    }

    log.push(`${model}:${res.status}`);
    const errText = await res.text().catch(() => '');
    lastErr = res.status === 503
      ? `Пик нагрузки Google (503) на всех моделях [${log.join(', ')}]. Подожди 10–15 сек и нажми снова.`
      : res.status === 429
        ? `Лимит Free Tier (429) [${log.join(', ')}] — подожди минуту.`
        : `Gemini API ${res.status} (${model}): ${errText.slice(0, 150)}`;

    if (res.status === 503) saw503.push(model);

    if ([400, 404, 429, 503].includes(res.status)) {
      if (!discoveredLoaded) {
        discoveredLoaded = true;
        const extra = await discoverCandidateModels(apiKey);
        for (const m of extra) {
          if (!tried.has(m) && !candidates.includes(m)) candidates.push(m);
        }
      }
      if (res.status === 503) await new Promise((r) => setTimeout(r, 700));
      continue;
    }
    throw new Error(lastErr);
  }

  if (saw503.length) {
    await new Promise((r) => setTimeout(r, 2000));
    const retryModel = saw503.find((m) => /lite/i.test(m)) || saw503[0];
    const res = await invokeModel(retryModel);
    if (res.ok) {
      const data = await res.json();
      return safeParseJson(data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}');
    }
  }

  throw new Error(lastErr);
}

async function callAI(action, prompt, images = [], temperature = 0.45) {
  const settings = getSettings();

  // 1) Если пользователь указал личный ключ Google AI Studio — работаем напрямую
  if (settings.geminiKey) {
    return callGeminiDirect(settings.geminiKey, prompt, images, temperature);
  }

  // 2) Иначе идём через защищённый серверный прокси Supabase Edge Function (ключ не нужен пользователю!)
  const edgeUrl = settings.edgeUrl || CONFIG.AI_EDGE_URL;
  if (!edgeUrl) {
    throw new Error('Укажи ключ Google AI Studio в разделе «AI / Ключ» или настрой Supabase Edge Function.');
  }

  for (let attempt = 0; attempt < 2; attempt++) {
    let res;
    try {
      res = await fetch(edgeUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(CONFIG.SUPABASE_ANON_KEY ? { apikey: CONFIG.SUPABASE_ANON_KEY, Authorization: `Bearer ${CONFIG.SUPABASE_ANON_KEY}` } : {}),
        },
        body: JSON.stringify({
          action,
          prompt,
          images: images.slice(0, 6),
          temperature,
        }),
      });
    } catch {
      throw new Error('Сервер ai-slides недоступен (функция ещё не задеплоена в Supabase или не выключен Verify JWT). Открой «AI / Ключ» сверху: задеплой ai-slides или вставь свой бесплатный ключ Google AI Studio.');
    }

    const payload = await res.json().catch(() => ({}));
    if (res.ok && payload?.ok) return payload.data;

    const msg = payload?.error || `Edge Function ${res.status}`;
    if (attempt === 0 && (/503/.test(msg) || res.status === 503)) {
      await new Promise((r) => setTimeout(r, 1800));
      continue;
    }
    if (res.status === 404) {
      throw new Error('Функция ai-slides ещё не задеплоена в Supabase. Задеплой её или вставь свой бесплатный ключ Google AI Studio в «AI / Ключ».');
    }
    if (/503/.test(msg)) {
      throw new Error('У Google Gemini сейчас пик нагрузки (503) на всех резервных моделях — попробуй нажать ещё раз через 10 секунд.');
    }
    throw new Error(msg);
  }
}

export async function testAIConnection() {
  const settings = getSettings();
  if (settings.geminiKey) {
    try {
      const models = await discoverCandidateModels(settings.geminiKey);
      if (models.length) {
        return { ok: true, msg: `Ключ Google AI Studio активен ✓ Доступно моделей: ${models.slice(0, 5).join(', ')}` };
      }
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(settings.geminiKey)}`);
      if (res.ok) return { ok: true, msg: 'Подключено напрямую через твой ключ Google AI Studio ✓' };
      const err = await res.text().catch(() => '');
      return { ok: false, msg: `Ключ Google AI Studio отклонён (${res.status}): ${err.slice(0, 120)}` };
    } catch {
      return { ok: false, msg: 'Сеть блокирует доступ к generativelanguage.googleapis.com (проверь интернет / VPN).' };
    }
  }

  const edgeUrl = settings.edgeUrl || CONFIG.AI_EDGE_URL;
  if (!edgeUrl) return { ok: false, msg: 'Не задан ни ключ Gemini, ни URL Supabase Edge Function.' };

  try {
    const res = await fetch(edgeUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(CONFIG.SUPABASE_ANON_KEY ? { apikey: CONFIG.SUPABASE_ANON_KEY, Authorization: `Bearer ${CONFIG.SUPABASE_ANON_KEY}` } : {}),
      },
      body: JSON.stringify({ action: 'ping' }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.ok) {
      return data.hasKey === false
        ? { ok: false, msg: 'Функция ai-slides работает, но в Supabase Secrets не задан GEMINI_API_KEY.' }
        : { ok: true, msg: 'Подключено через сервер Supabase (ai-slides) ✓' };
    }
    if (res.status === 400 && /Unsupported action/i.test(String(data?.error || ''))) {
      return { ok: true, msg: 'Функция ai-slides в Supabase активна и отвечает ✓' };
    }
    return { ok: false, msg: `Сервер ответил ${res.status}: ${data?.error || 'проверь деплой и Verify JWT = OFF'}` };
  } catch {
    return { ok: false, msg: 'Функция ai-slides не отвечает (CORS / 404). Проверь: 1) функция создана ровно с именем ai-slides и нажата Deploy; 2) в Details выключен Verify JWT — либо просто вставь свой ключ Google AI Studio выше.' };
  }
}

function packBriefContext(brief) {
  const parts = [];
  if (brief.topic) parts.push(`ТЕМА / ОСНОВНОЙ МАТЕРИАЛ:\n${brief.topic.slice(0, 22000)}`);
  if (brief.wishes) parts.push(`ПОЖЕЛАНИЯ ПОЛЬЗОВАТЕЛЯ:\n${brief.wishes.slice(0, 2000)}`);
  if (brief.files?.length) {
    const fileTexts = brief.files
      .filter((f) => f.text)
      .map((f) => `--- ФАЙЛ: ${f.name} ---\n${f.text.slice(0, 14000)}`)
      .join('\n\n');
    if (fileTexts) parts.push(`ЗАГРУЖЕННЫЕ ДОКУМЕНТЫ:\n${fileTexts.slice(0, 28000)}`);
  }
  if (brief.ownPhotos?.length) {
    const photoList = brief.ownPhotos
      .map((p, idx) => `Фото #${idx}: имя="${p.name}", подпись пользователя="${p.caption || 'без подписи — оцени сам по изображению'}"`)
      .join('\n');
    parts.push(`СОБСТВЕННЫЕ ФОТО ПОЛЬЗОВАТЕЛЯ ДЛЯ СЛАЙДОВ (прикреплены как изображения в этом же порядке):\n${photoList}`);
  }
  return parts.join('\n\n');
}

function collectVisionImages(brief) {
  const imgs = [];
  // Сначала фото конспектов/файлов
  for (const f of (brief.files || [])) {
    if (f.kind === 'image' && f.visionBase64) {
      imgs.push({ base64: f.visionBase64, mime: 'image/jpeg' });
    }
  }
  // Затем личные фото пользователя для слайдов
  for (const p of (brief.ownPhotos || [])) {
    if (p.visionBase64) {
      imgs.push({ base64: p.visionBase64, mime: 'image/jpeg' });
    }
  }
  return imgs.slice(0, 6);
}

// ═══════════════════════════════════════════════════
// ШАГ 2: ARCHITECT PASS — РЕЖИССУРА И ПЛАН (OUTLINE)
// ═══════════════════════════════════════════════════
export async function generateOutline(brief) {
  const langText = LANG_NAMES[brief.lang] || LANG_NAMES.ru;
  const count = Math.max(4, Math.min(16, Number(brief.slideCount) || 8));
  const modeGuide = MODE_GUIDES[brief.mode] || MODE_GUIDES.academic;
  const context = packBriefContext(brief);

  const prompt = `Ты — главный арт-директор и редактор презентаций уровня Behance, Apple Keynote и лучших музейных каталогов.
Твоя задача на ШАГЕ 1 (Режиссура): глубоко проанализировать ВСЕ материалы пользователя и спроектировать идеальный план презентации на ${langText} языке.

ПАРАМЕТРЫ:
- Количество слайдов: ровно ${count}
- Формат: ${modeGuide}
- Режим академической точности (даты, первоисточники, библиография): ${brief.academicStrict ? 'ВКЛЮЧЁН (обязательно добавь хронологию/цитату первоисточника и финальный слайд с источниками)' : 'стандартный'}
- Режим изображений: ${brief.visualMode} ('web' = автопоиск Wikimedia HD, 'prompts' = подробные подсказки пользователю какие фото вставить, 'user' = встроить собственные фото пользователя)

ДОСТУПНЫЕ 7 ВИЗУАЛЬНЫХ МИРОВ (выбери лучший под тему как recommendedTheme):
- "apple" (Apple Minimal — чистый минимализм, продукты, дизайн)
- "linear" (Linear Dark Tech — IT, AI, инженерия, стартапы)
- "swiss" (Swiss Behance — дизайн, архитектура, медиа, креатив)
- "consulting" (Finance / McKinsey — экономика, аналитика, стратегия, бизнес)
- "crimson" (Narxoz Crimson — университетские защиты, право, менеджмент)
- "antiquity" (Античность: Греция, Рим, Александр Македонский, классическая философия; recommendedVariant: "marble" или "obsidian")
- "heritage" (Тюркско-исламское и Казахское наследие: Великая Степь, Золотая Орда, Самарканд, история Казахстана/Востока; recommendedVariant: "lapis" или "parchment")

ДОСТУПНЫЕ 12 КОМПОЗИЦИЙ (layout):
cover, statement, split, bento, metrics, timeline, comparison, chart, gallery, table, code, closing.

ЖЁСТКИЕ ПРАВИЛА РЕЖИССУРЫ:
1. Слайд №1 ВСЕГДА "cover", последний слайд ВСЕГДА "closing".
2. ЗАПРЕЩЕНО ставить одинаковый layout на двух соседних слайдах! Чередуй ритм: визуал -> цифры/график -> структура -> сравнение/таймлайн -> цитата.
3. Используй "code" только для IT/технических/математических тем.
4. Для визуальных слайдов (cover, split, gallery) всегда пиши точный "imageBrief" (на языке презентации: какая именно фотография/картина/карта идеально подходит) И "imageQuery" (СТРОГО на английском, 2–5 точных ключевых слов для поиска реального фото/музейного экспоната в Wikimedia Commons, например "Alexander Mosaic Pompeii" или "Registan Samarkand architecture").
5. Если есть собственные фото пользователя (Фото #0, #1...), привяжи их индекс в "userPhotoIndex" (число или null) к наиболее подходящим слайдам (cover, split, gallery).

Верни СТРОГО валидный JSON:
{
  "title": "Сильный лаконичный заголовок презентации (до 6 слов)",
  "subtitle": "Точный подзаголовок в 1 предложение",
  "recommendedTheme": "antiquity",
  "recommendedVariant": "marble",
  "themeReason": "1 короткая фраза, почему эта тема идеально подходит",
  "slides": [
    {
      "title": "Конкретный содержательный заголовок слайда (не 'Введение', а суть!)",
      "layout": "cover",
      "goal": "Что конкретно раскрываем на слайде, какие факты/цифры войдут (1–2 предложения)",
      "visualNeeded": true,
      "imageBrief": "Подробная рекомендация, какое фото сюда поставить",
      "imageQuery": "English Wikimedia Commons search query",
      "userPhotoIndex": null
    }
  ]
}

${context}`;

  const data = await callAI('outline', prompt, collectVisionImages(brief), 0.45);
  const rawSlides = Array.isArray(data.slides) ? data.slides : [];
  // Страховка от повторения соседних макетов
  const fallbackCycle = ['split', 'bento', 'timeline', 'metrics', 'comparison', 'chart', 'statement', 'table'];
  const normalized = rawSlides.map((s, idx) => {
    let layout = s.layout || fallbackCycle[idx % fallbackCycle.length];
    if (idx === 0) layout = 'cover';
    if (idx === rawSlides.length - 1 && rawSlides.length > 1) layout = 'closing';
    if (idx > 0 && idx < rawSlides.length - 1 && layout === rawSlides[idx - 1]?.layout) {
      layout = fallbackCycle[(idx + 2) % fallbackCycle.length];
    }
    return {
      id: `out-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      title: String(s.title || `Слайд ${idx + 1}`),
      layout,
      goal: String(s.goal || ''),
      visualNeeded: Boolean(s.visualNeeded || ['cover', 'split', 'gallery'].includes(layout)),
      imageBrief: String(s.imageBrief || ''),
      imageQuery: String(s.imageQuery || ''),
      userPhotoIndex: Number.isInteger(s.userPhotoIndex) ? s.userPhotoIndex : null,
    };
  });

  return {
    title: String(data.title || brief.topic?.slice(0, 60) || 'Новая презентация'),
    subtitle: String(data.subtitle || ''),
    recommendedTheme: data.recommendedTheme || brief.theme || 'apple',
    recommendedVariant: data.recommendedVariant || '',
    themeReason: String(data.themeReason || ''),
    slides: normalized,
  };
}

// ═══════════════════════════════════════════════════
// ШАГ 3: ART DIRECTOR PASS — ГЛУБОКАЯ СБОРКА ДЕКА
// ═══════════════════════════════════════════════════
export async function generateFullDeck(brief, outline, directorNote = '', onStage = () => {}) {
  onStage(1);
  const langText = LANG_NAMES[brief.lang] || LANG_NAMES.ru;
  const densityGuide = DENSITY_GUIDES[brief.density] || DENSITY_GUIDES.balanced;
  const modeGuide = MODE_GUIDES[brief.mode] || MODE_GUIDES.academic;
  const context = packBriefContext(brief);

  const planSummary = outline.slides.map((s, i) =>
    `${i + 1}. [layout: ${s.layout}] Заголовок: "${s.title}" | Суть: ${s.goal} | imageBrief: ${s.imageBrief} | imageQuery: ${s.imageQuery} | userPhotoIndex: ${s.userPhotoIndex}`
  ).join('\n');

  const prompt = `Ты — ведущий арт-директор и копирайтер DeckFlow Studio.
Собери ПОЛНУЮ, идеально скомпонованную презентацию строго по утверждённому плану на ${langText} языке.

ТРЕБОВАНИЯ К КАЧЕСТВУ И КОМПОНОВКЕ (КРИТИЧНО!):
- Формат: ${modeGuide}
- Плотность текста: ${densityGuide}
- Академическая точность: ${brief.academicStrict ? 'Указывай реальные проверяемые даты, факты, имена и добавь 3–5 реальных источников в closing.sources.' : 'Точные факты без воды.'}
- ЗАПРЕЩЕНО перегружать слайды! Текст ДОЛЖЕН красиво дышать внутри 16:9 (1280×720) макета:
  * Заголовок: 3–7 слов (до 52 символов).
  * eyebrow: 2–4 слова КАПСОМ (например "ЭПОХА · 331 ДО Н. Э." или "АРХИТЕКТУРА").
  * split.bullets: 3–4 пункта, каждый 8–16 слов.
  * bento.cards: ровно 3 или 4 карточки, у каждой title (2–5 слов) и text (10–18 слов).
  * metrics.metrics: ровно 3 карточки, value — короткая мощная цифра (напр. "5.2 млн", "99.4%", "331 до н. э."), label (2–4 слова), note (8–14 слов).
  * timeline.steps: ровно 4 шага с date (год/этап), title (2–4 слова) и text (8–14 слов).
  * comparison: left { title, tag, items: [3–4 пункта] } и right { title, tag, items: [3–4 пункта] }.
  * chart: { type: "hbar" | "bar" | "donut", unit: "%" | " тыс." | " мс" | "", takeaway: "1 сильный вывод", items: [4–5 объектов { label, value (число!) }] } + bullets: [2 коротких пояснения].
  * gallery: gallery: [2–3 объекта { title, caption, imageBrief, imageQuery }].
  * table: { headers: [3–4 столбца], rows: [3–4 строки] } — короткие ёмкие ячейки!
  * code: codeLang, code (6–10 чистых строк кода или формулы), bullets: [3 пояснения].
  * statement: quote (1–2 сильных предложения), attribution (автор/источник), subtitle (1 строка контекста).
  * closing: takeaways: [3 главных вывода], sourcesTitle, sources: [3–5 реальных источников если уместно].
- Для КАЖДОГО слайда обязательно напиши "notes" (живая речь докладчика на 2–3 предложения: что именно сказать вслух на защите).
- Для визуальных слайдов (cover, split, gallery) обязательно заполни "imageBrief" (чёткая подсказка пользователю на языке презентации, какую фотографию/картину/схему идеально вставить) и "imageQuery" (точный англоязычный запрос 2–4 слова для Wikimedia Commons).

${directorNote ? `ДОПОЛНИТЕЛЬНАЯ ПРАВКА ПОЛЬЗОВАТЕЛЯ (УЧТИ ОБЯЗАТЕЛЬНО!):\n${directorNote}\n` : ''}

УТВЕРЖДЁННЫЙ ПЛАН (${outline.slides.length} слайдов):
${planSummary}

ИСХОДНЫЕ МАТЕРИАЛЫ:
${context}

Верни СТРОГО валидный JSON формата:
{
  "title": "${outline.title.replace(/"/g, "'")}",
  "subtitle": "${outline.subtitle.replace(/"/g, "'")}",
  "author": "Короткая подпись автора/курса",
  "slides": [
    {
      "layout": "cover | statement | split | bento | metrics | timeline | comparison | chart | gallery | table | code | closing",
      "eyebrow": "КОРОТКИЙ ТЕГ",
      "title": "Заголовок",
      "subtitle": "Подзаголовок (если нужен)",
      "body": "",
      "bullets": [],
      "cards": [],
      "metrics": [],
      "steps": [],
      "left": null,
      "right": null,
      "chart": null,
      "gallery": null,
      "table": null,
      "codeLang": "",
      "code": "",
      "quote": "",
      "attribution": "",
      "takeaways": [],
      "sourcesTitle": "",
      "sources": [],
      "imageBrief": "",
      "imageQuery": "",
      "imageCaption": "",
      "userPhotoIndex": null,
      "notes": "Речь докладчика"
    }
  ]
}`;

  const data = await callAI('generate', prompt, collectVisionImages(brief), 0.45);
  const rawSlides = Array.isArray(data.slides) ? data.slides : [];
  if (!rawSlides.length) {
    throw new Error('AI вернул пустой список слайдов. Попробуй повторить сборку.');
  }

  // Шаг 2 сборки: привязка собственных фото пользователя + автопоиск Wikimedia HD
  onStage(2);
  const usedUrls = new Set();
  const ownPhotos = brief.ownPhotos || [];
  let ownPhotoCursor = 0;

  const slides = await Promise.all(rawSlides.map(async (raw, idx) => {
    const planItem = outline.slides[idx] || {};
    const slide = {
      id: `sl-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      layout: raw.layout || planItem.layout || (idx === 0 ? 'cover' : 'bento'),
      eyebrow: raw.eyebrow || '',
      title: raw.title || planItem.title || `Слайд ${idx + 1}`,
      subtitle: raw.subtitle || '',
      body: raw.body || '',
      bullets: Array.isArray(raw.bullets) ? raw.bullets : [],
      cards: Array.isArray(raw.cards) ? raw.cards : [],
      metrics: Array.isArray(raw.metrics) ? raw.metrics : [],
      steps: Array.isArray(raw.steps) ? raw.steps : [],
      left: raw.left || null,
      right: raw.right || null,
      chart: raw.chart || null,
      gallery: Array.isArray(raw.gallery) ? raw.gallery : null,
      table: raw.table || null,
      codeLang: raw.codeLang || '',
      code: raw.code || '',
      quote: raw.quote || '',
      attribution: raw.attribution || '',
      takeaways: Array.isArray(raw.takeaways) ? raw.takeaways : [],
      sourcesTitle: raw.sourcesTitle || (brief.lang === 'kz' ? 'Дереккөздер' : brief.lang === 'en' ? 'References' : 'Источники и литература'),
      sources: Array.isArray(raw.sources) ? raw.sources : [],
      imageUrl: '',
      imageFit: 'cover',
      imageCaption: raw.imageCaption || '',
      imageBrief: raw.imageBrief || planItem.imageBrief || '',
      imageQuery: raw.imageQuery || planItem.imageQuery || '',
      notes: raw.notes || '',
    };

    // 1. Привязка личного фото пользователя, если указано
    const pIdx = Number.isInteger(raw.userPhotoIndex)
      ? raw.userPhotoIndex
      : Number.isInteger(planItem.userPhotoIndex)
        ? planItem.userPhotoIndex
        : null;

    if (pIdx !== null && ownPhotos[pIdx]) {
      slide.imageUrl = ownPhotos[pIdx].dataUrl;
      if (!slide.imageCaption && ownPhotos[pIdx].caption) slide.imageCaption = ownPhotos[pIdx].caption;
    } else if (brief.visualMode === 'user' && ['cover', 'split'].includes(slide.layout) && ownPhotos[ownPhotoCursor]) {
      slide.imageUrl = ownPhotos[ownPhotoCursor].dataUrl;
      if (!slide.imageCaption && ownPhotos[ownPhotoCursor].caption) slide.imageCaption = ownPhotos[ownPhotoCursor].caption;
      ownPhotoCursor++;
    }

    // 2. Если режим "Автопоиск в интернете" (web) и фото ещё не задано — ищем HD-фото в Wikimedia Commons
    if (brief.visualMode === 'web' && !slide.imageUrl && ['cover', 'split'].includes(slide.layout) && slide.imageQuery) {
      const hit = await pickBestImageForSlide(slide.imageQuery, usedUrls);
      if (hit) {
        slide.imageUrl = hit.url;
        if (!slide.imageCaption) slide.imageCaption = hit.title;
      }
    }

    // 3. Для gallery заполняем каждый слот (личными фото или Wikimedia при режиме web)
    if (slide.layout === 'gallery' && Array.isArray(slide.gallery)) {
      for (let g = 0; g < slide.gallery.length; g++) {
        const item = slide.gallery[g];
        if (brief.visualMode === 'user' && ownPhotos[ownPhotoCursor]) {
          item.imageUrl = ownPhotos[ownPhotoCursor].dataUrl;
          ownPhotoCursor++;
        } else if (brief.visualMode === 'web' && (item.imageQuery || slide.imageQuery)) {
          const hit = await pickBestImageForSlide(item.imageQuery || slide.imageQuery, usedUrls);
          if (hit) item.imageUrl = hit.url;
        }
      }
    }

    return slide;
  }));

  onStage(3);
  await new Promise((r) => setTimeout(r, 380));

  const theme = brief.theme || outline.recommendedTheme || 'apple';
  const variant = resolveVariant(theme, brief.variant || outline.recommendedVariant);

  return {
    id: `deck-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: String(data.title || outline.title),
    subtitle: String(data.subtitle || outline.subtitle),
    author: String(data.author || 'DeckFlow Studio'),
    theme,
    variant,
    lang: brief.lang || 'ru',
    mode: brief.mode || 'academic',
    coverThumb: slides[0]?.imageUrl || '',
    slides,
    qa: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

// ═══════════════════════════════════════════════════
// ТОЧЕЧНАЯ AI-ПРАВКА ОДНОГО СЛАЙДА В РЕДАКТОРЕ
// ═══════════════════════════════════════════════════
export async function refineSlideAI(slide, deck, action) {
  const instructions = {
    shorter: 'Сократи текст на слайде на 35–40%, оставь только самую сильную суть и воздух. Не ломай структуру полей.',
    stronger: 'Перепиши заголовок и формулировки сильнее, выразительнее и убедительнее — как на топовой защите или презентации Apple/Behance.',
    facts: 'Обогати слайд конкретными проверяемыми фактами, цифрами или датами по теме (сохраняя компактный объём).',
    translate_ru: 'Переведи весь видимый текст слайда и заметки спикера (notes) на грамотный, живой русский язык.',
    translate_kz: 'Переведи весь видимый текст слайда и заметки спикера (notes) на грамотный академический казахский язык (ә, ң, ғ, ү, ұ, қ, ө, һ).',
    translate_en: 'Translate all visible text and speaker notes of this slide into crisp, natural editorial English.',
    rebuild: 'Пересобери формулировки слайда свежее и глубже, сохранив тему, макет (layout) и точность.',
  };

  const prompt = `Ты — арт-директор DeckFlow. Выполни задачу над ОДНИМ слайдом из презентации "${deck.title}".
ЗАДАЧА: ${instructions[action] || instructions.stronger}

ВАЖНО:
- Сохрани поле "layout": "${slide.layout}" и всю схему полей этого макета.
- Не трогай "imageUrl" и "id".
- Верни СТРОГО валидный JSON обновлённого объекта слайда.

ТЕКУЩИЙ СЛАЙД:
${JSON.stringify({ ...slide, imageUrl: slide.imageUrl ? '[PRESERVED]' : '' }, null, 2)}`;

  const updated = await callAI('refine', prompt, [], 0.4);
  return {
    ...slide,
    ...updated,
    id: slide.id,
    layout: slide.layout,
    imageUrl: slide.imageUrl,
    imageFit: slide.imageFit,
  };
}

// ═══════════════════════════════════════════════════
// AI-ТРЕНЕР ЗАЩИТЫ: 5 КАВЕРЗНЫХ ВОПРОСОВ ОТ ПРЕПОДА/ЖЮРИ
// ═══════════════════════════════════════════════════
export async function generateDefenseQA(deck) {
  const langText = LANG_NAMES[deck.lang] || LANG_NAMES.ru;
  const summary = deck.slides.map((s, i) => `${i + 1}. ${s.title} — ${s.subtitle || s.quote || (s.bullets || []).join('; ')}`).join('\n');

  const prompt = `Ты — строгий, но справедливый профессор / член жюри на защите презентации "${deck.title}".
Прочитай содержание всех слайдов и сгенерируй 5 самых вероятных и каверзных вопросов, которые могут задать после выступления, + короткие, уверенные ответы (2–3 предложения каждый) на ${langText} языке.

СОДЕРЖАНИЕ ПРЕЗЕНТАЦИИ:
${summary.slice(0, 12000)}

Верни СТРОГО валидный JSON:
{
  "questions": [
    { "q": "Каверзный вопрос", "a": "Чёткий уверенный ответ докладчика" }
  ]
}`;

  const data = await callAI('qa', prompt, [], 0.5);
  return Array.isArray(data.questions) ? data.questions.slice(0, 6) : [];
}
