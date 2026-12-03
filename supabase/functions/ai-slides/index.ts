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
const PREFERRED_MODELS = [
  'gemini-flash-latest',
  'gemini-flash-lite-latest',
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
];

async function discoverCandidateModels(apiKey: string): Promise<string[]> {
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`);
    if (!res.ok) return [];
    const data = await res.json();
    const models = (data.models || [])
      .filter((m: Record<string, unknown>) =>
        Array.isArray(m.supportedGenerationMethods) &&
        m.supportedGenerationMethods.includes('generateContent') &&
        /^models\/(gemini-|gemma-3-)/i.test(String(m.name || '')) &&
        !/image|audio|tts|embed|aqa|veo|lyria|robotics|computer-use|live|dialog|exp-0|1\.0|1\.5/i.test(String(m.name || ''))
      )
      .map((m: Record<string, string>) => String(m.name).replace(/^models\//, ''));

    models.sort((a: string, b: string) => {
      const score = (n: string) => (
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
    const saw503: string[] = [];
    let discoveredLoaded = false;
    let lastStatus = 502;
    let lastDetail = '';

    const invoke = (model: string) => {
      const isGemma = /^gemma/i.test(model);
      const reqParts = isGemma ? [{ text: prompt }] : parts;
      const generationConfig = isGemma
        ? { temperature }
        : { temperature, responseMimeType: 'application/json' };
      return fetch(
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
    };

    const parseOk = async (res: Response, model: string) => {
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
    };

    for (let i = 0; i < candidates.length && tried.size < 7; i++) {
      const model = candidates[i];
      if (!model || tried.has(model)) continue;
      tried.add(model);

      const res = await invoke(model);
      if (res.ok) return await parseOk(res, model);

      lastStatus = res.status;
      lastDetail = (await res.text().catch(() => '')).slice(0, 300);
      if (res.status === 503) saw503.push(model);

      if ([400, 404, 429, 503].includes(res.status)) {
        if (!discoveredLoaded) {
          discoveredLoaded = true;
          const extra = await discoverCandidateModels(apiKey);
          for (const m of extra) {
            if (!tried.has(m) && !candidates.includes(m)) candidates.push(m);
          }
        }
        if (res.status === 503) await new Promise((r) => setTimeout(r, 900));
        continue;
      }
      break;
    }

    if (saw503.length) {
      await new Promise((r) => setTimeout(r, 2000));
      const retryModel = saw503.find((m) => /lite/i.test(m)) || saw503[0];
      const res = await invoke(retryModel);
      if (res.ok) return await parseOk(res, retryModel);
    }

    return json({ error: `Gemini error ${lastStatus}`, detail: lastDetail, tried: [...tried] }, 502);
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
