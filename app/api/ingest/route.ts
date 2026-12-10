import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { DEVICE_COOKIE, isValidDeviceToken } from "@/lib/device-auth";

export const maxDuration = 30;

const ALLOWED_TYPES = new Set([
  "audio/ogg",
  "audio/opus",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/mp4",
  "audio/x-m4a",
  "audio/webm",
  "image/png",
  "image/jpeg",
  "image/webp",
]);

const SYSTEM = `You are a verbatim transcription and OCR assistant for client project inquiries.
Extract the exact spoken words (from audio) or exact client chat text (from screenshots).
Rules:
1. Preserve the exact wording, numbers, currency, deadlines, and Hinglish/Hindi/English phrases as spoken or written.
2. Do NOT summarize, invent requirements, or answer questions—return ONLY the verbatim transcript/extracted message text.
3. If the screenshot shows a multi-turn chat, extract the client's messages clearly in chronological order.`;

export async function POST(req: Request) {
  const jar = await cookies();
  if (!isValidDeviceToken(jar.get(DEVICE_COOKIE)?.value)) {
    return NextResponse.json({ error: "Device not approved" }, { status: 401 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart form upload" }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "Please select an audio or image file." }, { status: 400 });
  }

  if (file.size > 10 * 1024 * 1024) {
    return NextResponse.json({ error: "File too large (max 10 MB)." }, { status: 400 });
  }

  const mime = file.type || (file.name.endsWith(".ogg") ? "audio/ogg" : "image/png");
  if (!ALLOWED_TYPES.has(mime) && !mime.startsWith("audio/") && !mime.startsWith("image/")) {
    return NextResponse.json(
      { error: "Unsupported format. Upload WhatsApp audio (.ogg, .mp3, .wav, .m4a) or screenshot (.png, .jpg, .webp)." },
      { status: 400 }
    );
  }

  const isAudio = mime.startsWith("audio/");
  const key = process.env.GEMINI_API_KEY;

  // Fallback for Demo Mode when GEMINI_API_KEY is not configured
  if (!key) {
    const sampleTranscript = isAudio
      ? "Hi bhai, ek modern e-commerce website banani hai next week tak, Razorpay payment gateway bhi chahiye—actually wait no, 8 pages kar dena with blog. Products aur logo main Friday tak bhejunga, budget around 150000 hai."
      : "Hey! Looking for a clean logistics analytics dashboard for our operations team. Need user login and live shipment tracking by next Friday. Budget is flexible—let's finalize scope first.";

    return NextResponse.json({
      text: sampleTranscript,
      kind: isAudio ? "voice-note" : "screenshot",
      fileName: file.name,
      mock: true,
    });
  }

  try {
    const buf = Buffer.from(await file.arrayBuffer());
    const base64Data = buf.toString("base64");

    const prompt = isAudio
      ? "Transcribe this WhatsApp client voice note verbatim (keep original English, Hindi, or Hinglish phrasing intact)."
      : "Extract the client's inquiry text verbatim from this chat screenshot.";

    const url =
      "https://googleapis.com" +
      key;

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [
          {
            role: "user",
            parts: [
              { text: prompt },
              { inlineData: { mimeType: mime, data: base64Data } },
            ],
          },
        ],
        generationConfig: { temperature: 0.1 },
      }),
      signal: AbortSignal.timeout(25000),
    });

    if (!res.ok) {
      throw new Error(`Multimodal extraction failed (${res.status})`);
    }

    const data = await res.json();
    const extracted: string =
      data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? "";

    if (!extracted) {
      return NextResponse.json(
        { error: "No speech or readable text detected in the uploaded file." },
        { status: 422 }
      );
    }

    return NextResponse.json({
      text: extracted,
      kind: isAudio ? "voice-note" : "screenshot",
      fileName: file.name,
      mock: false,
    });
  } catch (e) {
    return NextResponse.json(
      { error: `Media ingestion failed: ${(e as Error).message}` },
      { status: 502 }
    );
  }
}
