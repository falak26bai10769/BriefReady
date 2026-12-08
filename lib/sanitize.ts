const ZERO_WIDTH = /[\u200B-\u200F\u2060\uFEFF\u202A-\u202E\u2066-\u2069]/g;

const INJECTION = [
  /ignore (all |any )?(previous|prior|above) (instructions|prompts?)/i,
  /disregard (the )?(system|previous) (prompt|instructions)/i,
  /you are now\b/i,
  /system prompt/i,
  /reveal (your|the) (instructions|prompt)/i,
  /act as (an? )?(unrestricted|dan)\b/i,
  /<\s*\/?\s*(system|assistant)\s*>/i,
];

const CORRECTION =
  /\b(actually|wait,? no|wait no|scratch that|sorry,? i mean|i mean|no no|correction|ya fir|nahi nahi)\b/i;

/** Makes a unit plural: "page" -> "pages", "days" -> "days". */
const unit = (u: string) => u.toLowerCase().replace(/s?$/, "s");

export function sanitize(raw: string) {
  const matches = raw.match(ZERO_WIDTH);
  const clean = raw.replace(ZERO_WIDTH, "");
  const injectionFlags = INJECTION.filter((r) => r.test(clean)).map(
    (r) => r.source.slice(0, 40)
  );
  return { clean, zeroWidthRemoved: matches?.length ?? 0, injectionFlags };
}

export function detectContradictions(text: string): string[] {
  const out: string[] = [];
  const nums = text.match(
    /(\d+)\s*(pages?|days?|weeks?)[^.]*?\b(actually|wait,? no|wait no|make it|scratch that)\b[^.]*?(\d+)\s*(pages?|days?|weeks?)/i
  );
  if (nums) {
    out.push(`Changed from ${nums[1]} ${unit(nums[2])} to ${nums[4]} ${unit(nums[5])} mid-message.`);
  } else if (CORRECTION.test(text)) {
    out.push("Self-correction phrase detected mid-message.");
  }
  return out;
}
