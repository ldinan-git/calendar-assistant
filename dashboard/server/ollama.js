// Finds a local Ollama server and asks it for JSON. Ollama serves an OpenAI-compatible endpoint at <base>/v1 (the API key is
// ignored) and a native model list at <base>/api/tags. Nothing here is required: with no Ollama running, callers fall back.
//   OLLAMA_URL    default http://localhost:11434
//   OLLAMA_MODEL  default: the best match among installed models (see PREFERRED)
const PREFERRED = ["llama3.1", "llama3.2", "qwen3", "qwen2.5", "gpt-oss", "gemma", "mistral", "phi"];

export function createOllama({ env = process.env, fetchImpl = fetch } = {}) {
  const base = (env.OLLAMA_URL || "http://localhost:11434").replace(/\/$/, "");
  let cache = null;

  const choose = (models) => {
    const usable = models.filter((m) => !/embed/i.test(m));
    if (env.OLLAMA_MODEL) {
      const want = env.OLLAMA_MODEL.toLowerCase();
      return usable.find((m) => m.toLowerCase() === want) || usable.find((m) => m.toLowerCase().startsWith(want)) || null;
    }
    for (const p of PREFERRED) {
      const hit = usable.find((m) => m.toLowerCase().includes(p));
      if (hit) return hit;
    }
    return usable[0] || null;
  };

  async function detect({ force = false } = {}) {
    if (!force && cache && Date.now() - cache.at < 4000) return cache.value;
    let value;
    try {
      const res = await fetchImpl(`${base}/api/tags`, { signal: AbortSignal.timeout(800) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const models = (data.models || []).map((m) => m.name || m.model).filter(Boolean);
      const model = choose(models);
      value = model
        ? { available: true, base, model, models }
        : { available: false, base, models, reason: models.length ? `no usable model matches OLLAMA_MODEL=${env.OLLAMA_MODEL}` : "no models installed (try: ollama pull llama3.1)" };
    } catch (e) {
      value = { available: false, base, models: [], reason: "not running at " + base };
    }
    cache = { at: Date.now(), value };
    return value;
  }

  /** One JSON-mode chat completion. Throws on transport errors or non-JSON output. */
  async function chatJSON({ system, user, timeoutMs = 120_000 }) {
    const det = await detect();
    if (!det.available) throw new Error(det.reason);
    const res = await fetchImpl(`${base}/v1/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer ollama" },
      body: JSON.stringify({
        model: det.model,
        messages: [{ role: "system", content: system }, { role: "user", content: user }],
        temperature: 0,
        stream: false,
        response_format: { type: "json_object" },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} from Ollama`);
    const data = await res.json();
    const content = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (!content) throw new Error("empty response");
    const clean = String(content).replace(/```json|```/g, "").trim();
    return { json: JSON.parse(clean.slice(clean.indexOf("{"), clean.lastIndexOf("}") + 1)), model: det.model };
  }

  return { base, detect, chatJSON };
}
