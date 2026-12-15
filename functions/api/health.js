export function onRequestGet({ env }) {
  return Response.json({ ok: true, provider: "Gemini", configured: Boolean(env.GEMINI_API_KEY) }, { headers: { "Cache-Control": "no-store" } });
}
