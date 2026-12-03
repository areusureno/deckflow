// Supabase Edge Function: безопасный серверный прокси DeckFlow к Gemini API
// Использует уже настроенный секрет GEMINI_API_KEY в Supabase:
//   Edge Functions -> Secrets -> GEMINI_API_KEY
//
// Как задеплоить (1 минута):
//   Supabase Dashboard -> Edge Functions -> Deploy a new function -> Via Editor -> имя: ai-slides
//   Вставить этот код -> Deploy -> выключить Verify JWT (чтобы работало у всех в Telegram Mini App).

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const ALLOWED_ACTIONS = new Set(['outline', 'generate', 'refine', 'qa']);
const PREFERRED_MODELS = ['gemini-flash-latest', 'gemini-flash-lite-latest'];

async function discoverFlashModel(apiKey: string): Promise<string | null> {
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`);
    if (!res.ok) return null;
    const data = await res.json();
    const models = (data.models || []).filter((m: Record<string, unknown>) =>
      Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent')
    );
    const pick = models.find((m: Record<string, string>) => /flash/i.test(m.name) && !/image|audio|tts|2\.0|1\.5/i.test(m.name))
      || models.find((m: Record<string, string>) => /gemini/i.test(m.name));
    return pick ? String(pick.name).replace(/^models\//, '') : null;
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method === 'GET') {
    return json({ ok: true, hasKey: Boolean(Deno.env.get('GEMINI_API_KEY')) });
  }

  try {
    const apiKey = Deno.env.get('GEMINI_API_KEY');
    const body = await req.json();
    const action = String(body.action || 'generate');
    if (action === 'ping') {
      return json({ ok: true, hasKey: Boolean(apiKey) });
    }
    if (!apiKey) {
      return json({ error: 'GEMINI_API_KEY не задан в Supabase Secrets' }, 500);
    }
    if (!ALLOWED_ACTIONS.has(action)) {
      return json({ error: 'Unsupported action' }, 400);
    }

    const prompt = String(body.prompt || '').slice(0, 48000);
    if (!prompt.trim()) {
      return json({ error: 'Empty prompt' }, 400);
    }

    const temperature = Math.max(0.1, Math.min(0.9, Number(body.temperature) || 0.45));
    const images = Array.isArray(body.images) ? body.images.slice(0, 6) : [];

    const parts: Array<Record<string, unknown>> = [{ text: prompt }];
    for (const img of images) {
      if (img?.base64) {
        parts.push({
          inline_data: {
            mime_type: String(img.mime || 'image/jpeg'),
            data: String(img.base64).replace(/^data:[^;]+;base64,/, ''),
          },
        });
      }
    }

    const tried = new Set<string>();
    const candidates = [...PREFERRED_MODELS];
    let lastStatus = 502;
    let lastDetail = '';

    for (let i = 0; i < candidates.length; i++) {
      const model = candidates[i];
      if (!model || tried.has(model)) continue;
      tried.add(model);

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts }],
            generationConfig: {
              temperature,
              responseMimeType: 'application/json',
            },
          }),
        }
      );

      if (res.ok) {
        const data = await res.json();
        const raw = String(data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}')
          .trim()
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/i, '')
          .trim();
        let parsed: unknown = {};
        try {
          parsed = JSON.parse(raw || '{}');
        } catch {
          const first = raw.indexOf('{');
          const last = raw.lastIndexOf('}');
          if (first >= 0 && last > first) parsed = JSON.parse(raw.slice(first, last + 1));
        }
        return json({ ok: true, model, data: parsed });
      }

      lastStatus = res.status;
      lastDetail = (await res.text().catch(() => '')).slice(0, 300);

      if ([400, 404, 429, 503].includes(res.status)) {
        if (res.status === 503) await new Promise((r) => setTimeout(r, 700));
        if (i === candidates.length - 1) {
          const discovered = await discoverFlashModel(apiKey);
          if (discovered && !tried.has(discovered)) candidates.push(discovered);
        }
        continue;
      }
      break;
    }

    return json({ error: `Gemini error ${lastStatus}`, detail: lastDetail }, 502);
  } catch (err) {
    return json({ error: String((err as Error)?.message || err) }, 400);
  }
});

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}
