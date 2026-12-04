const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Content-Type": "application/json; charset=utf-8"
};
const json = (data, status=200) => new Response(JSON.stringify(data), {status, headers:corsHeaders});
export async function onRequestOptions() { return new Response(null, {status:204, headers:corsHeaders}); }
export async function onRequestGet({request, env}) {
  const url = new URL(request.url);
  if (url.pathname === "/api/health") return json({ok:true, configured:Boolean(env.OPENAI_API_KEY)});
  return json({error:"Not found"},404);
}
export async function onRequestPost({request, env}) {
  const url = new URL(request.url);
  if (url.pathname !== "/api/chat") return json({error:"Not found"},404);
  if (!env.OPENAI_API_KEY) return json({error:"AI provider key is not configured. Add OPENAI_API_KEY as an encrypted Cloudflare secret."},503);
  let body;
  try { body = await request.json(); } catch { return json({error:"Invalid JSON request."},400); }
  const topic = String(body.topic || "").trim().slice(0,300);
  const language = ["English","Urdu","Roman Urdu"].includes(body.language) ? body.language : "English";
  const audience = ["Patient","Nursing student","Caregiver"].includes(body.audience) ? body.audience : "Patient";
  const extra = String(body.extra || "").trim().slice(0,500);
  if (!topic) return json({error:"Please enter a general health topic."},400);
  const system = `You are an educational healthcare and nursing learning assistant for a BSN student project. You provide GENERAL EDUCATIONAL INFORMATION ONLY, not diagnosis, individualized clinical advice, treatment decisions, prescriptions, or medication doses. Never recommend starting, stopping, or changing medicines. Do not request or process identifying patient information. If the prompt describes emergency warning signs such as severe chest pain, severe breathing difficulty, stroke symptoms, unconsciousness, severe bleeding, or immediate danger, clearly advise urgent local emergency medical care first. For medication questions, explain general safety principles and direct the person to their prescriber/pharmacist. State important uncertainty and encourage checking current local clinical guidance. Do not fabricate citations, references, or guideline details. Organize the answer with a short overview, key points, warning signs/when to seek help, and a reminder for professional review. Tailor complexity to the requested audience. Respond only in ${language}. Audience: ${audience}.`;
  const user = `General educational topic: ${topic}\nAdditional instruction: ${extra || "Use clear, structured, accessible language."}\nDo not provide individualized advice.`;
  try {
    const upstream = await fetch("https://api.openai.com/v1/responses", {
      method:"POST",
      headers:{"Authorization":`Bearer ${env.OPENAI_API_KEY}`,"Content-Type":"application/json"},
      body:JSON.stringify({model:env.OPENAI_MODEL || "gpt-4.1-mini",input:[{role:"system",content:[{type:"input_text",text:system}]},{role:"user",content:[{type:"input_text",text:user}]}],max_output_tokens:900})
    });
    const data = await upstream.json();
    if (!upstream.ok) return json({error:"AI provider request failed. Check API billing, model access, and key settings."},502);
    const answer = (data.output || []).flatMap(item => item.content || []).filter(c => c.type === "output_text").map(c => c.text).join("\n").trim();
    if (!answer) return json({error:"The AI provider returned an empty response."},502);
    return json({answer});
  } catch (e) {
    return json({error:"Unable to contact the AI provider. Please try again later."},502);
  }
}