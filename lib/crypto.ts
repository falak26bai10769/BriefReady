const KEY_NAME = "br_aes_key";

async function getKey(): Promise<CryptoKey> {
  let raw = localStorage.getItem(KEY_NAME);
  if (!raw) {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    raw = btoa(String.fromCharCode(...bytes));
    localStorage.setItem(KEY_NAME, raw);
  }
  const buf = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey("raw", buf, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encryptJSON(data: unknown): Promise<string> {
  const key = await getKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(data));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoded);
  return JSON.stringify({
    iv: btoa(String.fromCharCode(...iv)),
    ct: btoa(String.fromCharCode(...new Uint8Array(cipher))),
  });
}

export async function decryptJSON<T>(payload: string): Promise<T | null> {
  try {
    const { iv, ct } = JSON.parse(payload);
    const key = await getKey();
    const ivBuf = Uint8Array.from(atob(iv), (c) => c.charCodeAt(0));
    const ctBuf = Uint8Array.from(atob(ct), (c) => c.charCodeAt(0));
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: ivBuf }, key, ctBuf);
    return JSON.parse(new TextDecoder().decode(plain)) as T;
  } catch {
    return null;
  }
}
