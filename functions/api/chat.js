
const ALLOWED_MODELS = new Set(["gemini-3.5-flash-lite"]);
const MAX_HISTORY = 20;

export async function onRequestPost({ request, env }) {
  const cors = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  };

  try {
    if (!env.GEMINI_API_KEY) {
      return new Response(JSON.stringify({
        error: "На сервере ещё не настроен ключ Gemini API."
      }), { status: 503, headers: cors });
    }

    if (!env.LUNA_ACCESS_CODE) {
      return new Response(JSON.stringify({
        error: "Владелец сайта ещё не настроил код доступа."
      }), { status: 503, headers: cors });
    }

    const body = await request.json();

    if (String(body.accessCode || "") !== env.LUNA_ACCESS_CODE) {
      return new Response(JSON.stringify({
        error: "Неверный код доступа."
      }), { status: 401, headers: cors });
    }

    const model = ALLOWED_MODELS.has(body.model)
      ? body.model
      : "gemini-3.5-flash-lite";

    const contents = Array.isArray(body.contents)
      ? body.contents.slice(-MAX_HISTORY)
      : [];

    if (!contents.length || !contents.some(x => x.role === "user")) {
      return new Response(JSON.stringify({
        error: "Напиши сообщение для Луны."
      }), { status: 400, headers: cors });
    }

    const safeContents = contents.map(item => ({
      role: item.role === "model" ? "model" : "user",
      parts: [{
        text: String(item.parts?.[0]?.text || "").slice(0, 5000)
      }]
    }));

    const systemInstruction = String(
      body.system ||
      "Ты Луна, дружелюбная наставница по рисованию. Отвечай по-русски."
    ).slice(0, 3000);

    const upstream = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemInstruction }]
          },
          contents: safeContents,
          generationConfig: {
            maxOutputTokens: 900
          }
        })
      }
    );

    const data = await upstream.json();

    if (!upstream.ok) {
      const message = data?.error?.message ||
        `Gemini API вернул ошибку ${upstream.status}`;

      return new Response(JSON.stringify({ error: message }), {
        status: upstream.status,
        headers: cors
      });
    }

    const text = (data.candidates?.[0]?.content?.parts || [])
      .map(p => p.text || "")
      .join("\n")
      .trim();

    if (!text) {
      return new Response(JSON.stringify({
        error: "Модель не вернула текст. Попробуй ещё раз."
      }), { status: 502, headers: cors });
    }

    return new Response(JSON.stringify({ text }), {
      status: 200,
      headers: cors
    });

  } catch (error) {
    return new Response(JSON.stringify({
      error: error?.message || "Внутренняя ошибка."
    }), { status: 500, headers: cors });
  }
}
