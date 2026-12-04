export async function onRequestPost({ request, env }) {
  try {
    if (!env.OPENAI_API_KEY) {
      return Response.json({ error: "AI API key is not configured." }, { status: 503 });
    }

    const { question, language } = await request.json();

    if (!question || !question.trim()) {
      return Response.json({ error: "Please enter a question." }, { status: 400 });
    }

    const selectedLanguage = ["English", "Urdu", "Roman Urdu"].includes(language)
      ? language : "English";

    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${env.OPENAI_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: env.OPENAI_MODEL || "gpt-4.1-mini",
        instructions: `You are a healthcare education assistant. Reply in ${selectedLanguage}. Give educational information only. Do not diagnose or prescribe medicines. Recommend a qualified clinician for personal medical advice and urgent care for emergencies.`,
        input: question,
        max_output_tokens: 700
      })
    });

    const data = await response.json();

    if (!response.ok) {
      return Response.json({ error: "AI service request failed." }, { status: 502 });
    }

    const answer = (data.output || [])
      .flatMap(item => item.content || [])
      .filter(part => part.type === "output_text")
      .map(part => part.text)
      .join("\n");

    return Response.json({ answer });
  } catch {
    return Response.json({ error: "Server error. Please try again." }, { status: 500 });
  }
}
