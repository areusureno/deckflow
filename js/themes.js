// 7 полноценных визуальных миров DeckFlow (не просто перекраска, а шрифты, нумерация, сетка и SVG-орнаменты)

export const THEMES = [
  {
    id: 'apple',
    name: { ru: 'Apple Minimal', kz: 'Apple Minimal', en: 'Apple Minimal' },
    tag: { ru: 'Воздух · Keynote', kz: 'Тазалық · Keynote', en: 'Airy · Keynote' },
    desc: {
      ru: 'Чистый белый холст, идеальные пропорции, ультратонкие линии и один синий акцент.',
      kz: 'Таза ақ кеңістік, мінсіз пропорциялар, жұқа сызықтар және көк акцент.',
      en: 'Pure gallery white, crisp hairline geometry, generous whitespace, single blue accent.',
    },
    preview: { bg: '#FFFFFF', surface: '#F5F6F8', ink: '#0E1015', accent: '#0066CC', dark: false },
    variants: null,
    pptx: { bg: 'FFFFFF', surface: 'F5F6F8', ink: '0E1015', muted: '5A6270', accent: '0066CC', accent2: '0E9F6E', fontHead: 'Helvetica Neue', fontBody: 'Helvetica Neue' },
  },
  {
    id: 'linear',
    name: { ru: 'Linear Dark Tech', kz: 'Linear Dark Tech', en: 'Linear Dark Tech' },
    tag: { ru: 'Обсидиан · IT', kz: 'Обсидиан · IT', en: 'Obsidian · Tech' },
    desc: {
      ru: 'Глубокий графит, тонкая инженерная сетка, моноширинные индексы и холодное свечение.',
      kz: 'Терең графит, инженерлік тор, моно-индекстер және суық жарық.',
      en: 'Deep graphite canvas, precision grid lines, monospace counters, indigo glow.',
    },
    preview: { bg: '#090A0F', surface: '#12141E', ink: '#F4F6FA', accent: '#8174FF', dark: true },
    variants: null,
    pptx: { bg: '090A0F', surface: '131622', ink: 'F4F6FA', muted: '939BB0', accent: '8174FF', accent2: '38BDF8', fontHead: 'Arial', fontBody: 'Arial' },
  },
  {
    id: 'swiss',
    name: { ru: 'Swiss Behance', kz: 'Swiss Behance', en: 'Swiss Behance' },
    tag: { ru: 'Журнал · Постер', kz: 'Журнал · Постер', en: 'Editorial · Grid' },
    desc: {
      ru: 'Тёплая архивная бумага, дерзкий швейцарский гротеск, чёрный + киноварь.',
      kz: 'Жылы мұрағат қағазы, батыл швейцарлық гротеск, қара + қызыл акцент.',
      en: 'Warm archival paper, bold Swiss grotesque typography, vermilion & jet black.',
    },
    preview: { bg: '#F4F0E7', surface: '#EAE4D7', ink: '#121210', accent: '#DF3B19', dark: false },
    variants: null,
    pptx: { bg: 'F4F0E7', surface: 'EAE4D7', ink: '121210', muted: '5A564D', accent: 'DF3B19', accent2: '121210', fontHead: 'Helvetica Neue', fontBody: 'Helvetica Neue' },
  },
  {
    id: 'consulting',
    name: { ru: 'Finance / McKinsey', kz: 'Finance / McKinsey', en: 'Executive Consulting' },
    tag: { ru: 'Аналитика · Защита', kz: 'Аналитика · Қорғау', en: 'Strategy · Board' },
    desc: {
      ru: 'Строгий глубокий navy и изумруд, чёткие таблицы, векторные графики и выводы.',
      kz: 'Қатаң navy мен зүбәржат, анық кестелер, векторлық графиктер.',
      en: 'Executive deep navy & emerald accents, structured analytical clarity for boards and defenses.',
    },
    preview: { bg: '#F7F8FA', surface: '#FFFFFF', ink: '#0E1F38', accent: '#0F766E', dark: false },
    variants: null,
    pptx: { bg: 'F7F8FA', surface: 'FFFFFF', ink: '0E1F38', muted: '4E5E74', accent: '0F766E', accent2: '1B3B6F', fontHead: 'Georgia', fontBody: 'Arial' },
  },
  {
    id: 'crimson',
    name: { ru: 'Narxoz Crimson', kz: 'Narxoz Crimson', en: 'Crimson Academic' },
    tag: { ru: 'Универ · Премиум', kz: 'Универ · Премиум', en: 'Academic · Bold' },
    desc: {
      ru: 'Благородный белый и фирменный малиновый акцент для уверенных университетских защит.',
      kz: 'Ақ кеңістік пен фирмендік қызыл акцент — университеттегі сенімді қорғаулар үшін.',
      en: 'Refined editorial ivory paired with signature crimson anchors for academic defenses.',
    },
    preview: { bg: '#FAF9FA', surface: '#FFFFFF', ink: '#141216', accent: '#C8102E', dark: false },
    variants: null,
    pptx: { bg: 'FAF9FA', surface: 'FFFFFF', ink: '141216', muted: '5D5862', accent: 'C8102E', accent2: '1E293B', fontHead: 'Helvetica Neue', fontBody: 'Helvetica Neue' },
  },
  {
    id: 'antiquity',
    name: { ru: 'Античность · Греция и Рим', kz: 'Антика · Грекия мен Рим', en: 'Greco-Roman Antiquity' },
    tag: { ru: 'Музей · Меандр · I–XII', kz: 'Музей · Меандр · I–XII', en: 'Museum · Roman I–XII' },
    desc: {
      ru: 'Эстетика Александра Македонского, Афин и Рима: антиква, римские цифры I–XII, векторный греческий меандр.',
      kz: 'Александр Македонский, Афины және Рим эстетикасы: антиква, рим цифрлары I–XII, грек меандры.',
      en: 'Hellenistic & Roman museum catalog: classical serif, Roman numerals I–XII, vector Greek meander.',
    },
    preview: { bg: '#F2EBE0', surface: '#E8DFCF', ink: '#1E1914', accent: '#9B422D', dark: false },
    defaultVariant: 'marble',
    variants: [
      {
        id: 'marble',
        label: { ru: 'Мрамор', kz: 'Мәрмәр', en: 'Marble' },
        preview: { bg: '#F2EBE0', surface: '#E8DFCF', ink: '#1E1914', accent: '#9B422D', dark: false },
        pptx: { bg: 'F2EBE0', surface: 'E8DFCF', ink: '1E1914', muted: '655A4B', accent: '9B422D', accent2: '9A7336', fontHead: 'Georgia', fontBody: 'Georgia' },
      },
      {
        id: 'obsidian',
        label: { ru: 'Обсидиан', kz: 'Обсидиан', en: 'Obsidian' },
        preview: { bg: '#12100E', surface: '#1C1915', ink: '#F3ECE0', accent: '#D5AE67', dark: true },
        pptx: { bg: '12100E', surface: '1C1915', ink: 'F3ECE0', muted: 'A99D8A', accent: 'D5AE67', accent2: 'C0523D', fontHead: 'Georgia', fontBody: 'Georgia' },
      },
    ],
  },
  {
    id: 'heritage',
    name: { ru: 'Тюркское и Казахское наследие', kz: 'Түркі-Қазақ мұрасы', en: 'Turkic-Kazakh Heritage' },
    tag: { ru: 'Самарканд · Ұлы Дала', kz: 'Самарқанд · Ою-өрнек', en: 'Silk Road · Steppe' },
    desc: {
      ru: 'Великая Степь, Золотая Орда и Исламский Восток: векторный гирих и ою-өрнек, золото и лазурит, идеальная казахская графика.',
      kz: 'Ұлы Дала, Алтын Орда және Шығыс өркениеті: векторлық гирих пен ою-өрнек, алтын мен лазурит.',
      en: 'Great Steppe, Golden Horde & Samarkand museum craft: vector girih & oyu-ornek geometry, full Kazakh glyph mastery.',
    },
    preview: { bg: '#0A192D', surface: '#10243E', ink: '#F5EFE2', accent: '#D8AE57', dark: true },
    defaultVariant: 'lapis',
    variants: [
      {
        id: 'lapis',
        label: { ru: 'Лазурит', kz: 'Лазурит', en: 'Lapis' },
        preview: { bg: '#0A192D', surface: '#112640', ink: '#F5EFE2', accent: '#D8AE57', dark: true },
        pptx: { bg: '0A192D', surface: '112640', ink: 'F5EFE2', muted: '9CB0C9', accent: 'D8AE57', accent2: '2BB0A8', fontHead: 'Georgia', fontBody: 'Arial' },
      },
      {
        id: 'parchment',
        label: { ru: 'Пергамент', kz: 'Пергамент', en: 'Parchment' },
        preview: { bg: '#F4EDE0', surface: '#EAE0CC', ink: '#1D1812', accent: '#145C55', dark: false },
        pptx: { bg: 'F4EDE0', surface: 'EAE0CC', ink: '1D1812', muted: '5E5445', accent: '145C55', accent2: 'A67626', fontHead: 'Georgia', fontBody: 'Arial' },
      },
    ],
  },
];

export const LAYOUTS = [
  { id: 'cover', name: { ru: 'Титульный Hero', kz: 'Титулдық Hero', en: 'Hero Cover' } },
  { id: 'statement', name: { ru: 'Крупный тезис / Цитата', kz: 'Ірі тезис / Дәйексөз', en: 'Statement / Quote' } },
  { id: 'split', name: { ru: 'Текст + Фото 50/50', kz: 'Мәтін + Фото 50/50', en: 'Split Visual 50/50' } },
  { id: 'bento', name: { ru: 'Bento-сетка', kz: 'Bento-тор', en: 'Bento Grid' } },
  { id: 'metrics', name: { ru: 'Ключевые цифры', kz: 'Негізгі сандар', en: 'Big Metrics' } },
  { id: 'timeline', name: { ru: 'Хронология / Этапы', kz: 'Хронология / Кезеңдер', en: 'Timeline' } },
  { id: 'comparison', name: { ru: 'Сравнение (2 стороны)', kz: 'Салыстыру (2 жақ)', en: 'Comparison VS' } },
  { id: 'chart', name: { ru: 'Векторный график', kz: 'Векторлық график', en: 'Data Chart' } },
  { id: 'gallery', name: { ru: 'Галерея артефактов', kz: 'Фото-галерея', en: 'Visual Gallery' } },
  { id: 'table', name: { ru: 'Аналитическая таблица', kz: 'Талдау кестесі', en: 'Data Table' } },
  { id: 'code', name: { ru: 'Код / Формула', kz: 'Код / Формула', en: 'Code / Formula' } },
  { id: 'closing', name: { ru: 'Итоги и Источники', kz: 'Қорытынды және Дереккөздер', en: 'Finale & Sources' } },
];

export function getTheme(id) {
  return THEMES.find((t) => t.id === id) || THEMES[0];
}

export function resolveVariant(themeId, variantId) {
  const th = getTheme(themeId);
  if (!th.variants) return '';
  if (variantId && th.variants.some((v) => v.id === variantId)) return variantId;
  return th.defaultVariant || th.variants[0].id;
}

export function getThemePptxPalette(themeId, variantId) {
  const th = getTheme(themeId);
  if (th.variants) {
    const v = th.variants.find((item) => item.id === resolveVariant(themeId, variantId)) || th.variants[0];
    return v.pptx;
  }
  return th.pptx;
}

export function toRoman(num) {
  const map = [
    [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
    [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ];
  let n = Math.max(1, Math.floor(Number(num) || 1));
  let out = '';
  for (const [val, sym] of map) {
    while (n >= val) { out += sym; n -= val; }
  }
  return out;
}

export function formatSlideNumber(themeId, index, total) {
  const n = index + 1;
  const pad = String(n).padStart(2, '0');
  const padTot = String(total).padStart(2, '0');
  if (themeId === 'antiquity') return `${toRoman(n)} · ${toRoman(total)}`;
  if (themeId === 'linear') return `${pad} // ${padTot}`;
  if (themeId === 'swiss') return `${pad} / ${padTot}`;
  if (themeId === 'heritage') return `✦ ${pad} / ${padTot}`;
  return `${pad} / ${padTot}`;
}

// Безупречные векторные SVG-орнаменты для исторических тем (музейный уровень, тонкий штрих)
export function renderThemeOrnament(themeId) {
  if (themeId === 'antiquity') {
    // Греческий античный меандр (повторяющийся геометрический фриз) + классическая двойная рамка
    return `
      <div class="s-ornament s-ornament-antiquity" aria-hidden="true">
        <div class="antq-frame"></div>
        <svg class="antq-meander-top" viewBox="0 0 1200 18" preserveAspectRatio="none">
          <defs>
            <pattern id="meander-p" width="36" height="18" patternUnits="userSpaceOnUse">
              <path d="M0 15 H27 V3 H9 V11 H21 V7 H15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="square"/>
              <path d="M27 15 H36" fill="none" stroke="currentColor" stroke-width="1.4"/>
            </pattern>
          </defs>
          <rect width="1200" height="18" fill="url(#meander-p)"/>
        </svg>
        <div class="antq-corner antq-tl"></div>
        <div class="antq-corner antq-tr"></div>
        <div class="antq-corner antq-bl"></div>
        <div class="antq-corner antq-br"></div>
      </div>
    `;
  }

  if (themeId === 'heritage') {
    // Тонкий музейный тюркско-исламский гирих + 8-конечная сельджукская звезда + степной ою-өрнек
    const starSvg = `
      <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.2">
        <rect x="14" y="14" width="36" height="36"/>
        <rect x="14" y="14" width="36" height="36" transform="rotate(45 32 32)"/>
        <circle cx="32" cy="32" r="9"/>
        <circle cx="32" cy="32" r="2.2" fill="currentColor"/>
      </svg>`;
    return `
      <div class="s-ornament s-ornament-heritage" aria-hidden="true">
        <div class="her-frame"></div>
        <div class="her-arch-glow"></div>
        <div class="her-star her-tl">${starSvg}</div>
        <div class="her-star her-tr">${starSvg}</div>
        <div class="her-star her-bl">${starSvg}</div>
        <div class="her-star her-br">${starSvg}</div>
        <svg class="her-band-bottom" viewBox="0 0 1200 20" preserveAspectRatio="none">
          <defs>
            <pattern id="oyu-p" width="48" height="20" patternUnits="userSpaceOnUse">
              <path d="M0 10 C8 10, 10 2, 18 2 C24 2, 24 18, 30 18 C38 18, 40 10, 48 10" fill="none" stroke="currentColor" stroke-width="1.2"/>
              <path d="M24 6 L27 10 L24 14 L21 10 Z" fill="currentColor" opacity="0.7"/>
            </pattern>
          </defs>
          <rect width="1200" height="20" fill="url(#oyu-p)"/>
        </svg>
      </div>
    `;
  }

  if (themeId === 'linear') {
    return `<div class="s-ornament s-ornament-linear" aria-hidden="true"><div class="lin-grid"></div><div class="lin-glow"></div></div>`;
  }

  if (themeId === 'swiss') {
    return `<div class="s-ornament s-ornament-swiss" aria-hidden="true"><div class="sw-rule-top"></div><div class="sw-rule-bot"></div></div>`;
  }

  return '';
}
