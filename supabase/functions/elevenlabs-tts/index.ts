// Supabase Edge Function: elevenlabs-tts
// Keep ELEVENLABS_API_KEY in Supabase Edge Function Secrets only.
const corsHeaders = {
  "Access-Control-Allow-Origin": "https://nnaomi111222-dotcom.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const apiKey = Deno.env.get("ELEVENLABS_API_KEY");
  if (!apiKey) {
    return new Response(JSON.stringify({ error: "Server voice key is not configured" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const body = await req.json();
    const text = typeof body.text === "string" ? body.text.trim() : "";
    const voiceId = typeof body.voice_id === "string" && body.voice_id.trim()
      ? body.voice_id.trim()
      : "rc0qg01jXTCuMShUaFrU"; // User-selected Voice Design voice: Naomi American Female Teacher.
    const speed = Number(body.speed ?? 0.88);
    const kind = body.kind === "phoneme" ? "phoneme" : "word";
    // Use explicit IPA phoneme tags for isolated dental fricatives: v4 can
    // add a schwa with some voices, while Flash v2 supports SSML phoneme tags.
    const dentalPhoneme = kind === "phoneme" && (text === "/θ/" || text === "/ð/")
      ? text.slice(1, -1)
      : null;
    const modelId = dentalPhoneme
      ? "eleven_flash_v2"
      : kind === "phoneme" ? "eleven_v4" : "eleven_multilingual_v2";
    // A standalone word can sound like a question without sentence context.
    const speechText = dentalPhoneme
      ? '<speak><phoneme alphabet="ipa" ph="' + dentalPhoneme + '">th</phoneme></speak>'
      : kind === "word" && !/[.!?…]$/.test(text) ? text + "." : text;

    if (!text || text.length > 300) {
      return new Response(JSON.stringify({ error: "Text must contain 1–300 characters" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (!Number.isFinite(speed) || speed < 0.7 || speed > 1.0) {
      return new Response(JSON.stringify({ error: "Speed must be between 0.7 and 1.0" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const upstream = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: {
          "xi-api-key": apiKey,
          "Content-Type": "application/json",
          "Accept": "audio/mpeg",
        },
        body: JSON.stringify({
          text: speechText,
          model_id: modelId,
          voice_settings: {
            stability: kind === "word" ? 0.78 : 0.62,
            similarity_boost: 0.82,
            style: kind === "word" ? 0.05 : 0.12,
            use_speaker_boost: true,
            speed,
          },
        }),
      },
    );

    if (!upstream.ok) {
      const detail = await upstream.text();
      return new Response(JSON.stringify({
        error: "ElevenLabs speech generation failed",
        status: upstream.status,
        detail: detail.slice(0, 1200),
      }), {
        status: upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(upstream.body, {
      status: 200,
      headers: {
        ...corsHeaders,
        "Content-Type": "audio/mpeg",
        "Cache-Control": "private, max-age=0",
      },
    });
  } catch (error) {
    return new Response(JSON.stringify({
      error: "Invalid request",
      detail: error instanceof Error ? error.message : String(error),
    }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
