// Публичная конфигурация DeckFlow
// Никаких секретных API-ключей в клиенте нет — продакшн-запросы идут через Supabase Edge Function,
// а локально пользователь может указать свой ключ Google AI Studio в Настройках.
export const CONFIG = {
  APP_NAME: 'DeckFlow',
  APP_VERSION: '1.0',

  // Публичный URL и anon-ключ Supabase для прокси ai-slides (тот же проект, где уже лежит GEMINI_API_KEY)
  SUPABASE_URL: 'https://pcaroixxpeefkzkxzlci.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBjYXJvaXh4cGVlZmt6a3h6bGNpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU1NzM4NzgsImV4cCI6MjExMTE0OTg3OH0.J48NSShbbwH6YKwJNzeVET866U2Th0KPh0mN0300VVk',
  AI_EDGE_URL: 'https://pcaroixxpeefkzkxzlci.supabase.co/functions/v1/ai-slides',

  // Предпочитаемые модели Gemini API с широким авто-фоллбэком при 503/429
  PREFERRED_MODELS: [
    'gemini-flash-latest',
    'gemini-flash-lite-latest',
    'gemini-2.5-flash-lite',
    'gemini-2.5-flash',
  ],
};
