import { randomUUID } from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { DEVICE_COOKIE, signDevice } from "@/lib/device-auth";
import { registerDeviceRecord } from "@/lib/registry";

// Simple in-memory brute-force guard: 5 wrong codes per minute per IP.
const fails = new Map<string, { n: number; t: number }>();

function describe(ua: string): string {
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /Chrome\//.test(ua)
      ? "Chrome"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Safari\//.test(ua)
          ? "Safari"
          : "Browser";
  const os = /Windows/.test(ua)
    ? "Windows"
    : /Android/.test(ua)
      ? "Android"
      : /iPhone|iPad/.test(ua)
        ? "iOS"
        : /Mac OS/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : "Unknown OS";
  return `${browser} on ${os}`;
}

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rec = fails.get(ip);
  if (rec && Date.now() - rec.t < 60_000 && rec.n >= 5) {
    return NextResponse.json({ error: "Too many attempts. Try again in a minute." }, { status: 429 });
  }

  const body = await req.json().catch(() => ({}));
  const expected = process.env.APPROVAL_CODE;
  const demoOn = process.env.DEMO_MODE === "1";
  const viaDemo = body.demo === true && demoOn;
  const viaCode =
    !!expected && typeof body.code === "string" && body.code.trim() === expected;

  if (!viaDemo && !viaCode) {
    const active = !!rec && Date.now() - rec.t < 60_000;
    fails.set(ip, { n: active ? rec!.n + 1 : 1, t: active ? rec!.t : Date.now() });
    return NextResponse.json({ error: "Incorrect code" }, { status: 401 });
  }
  fails.delete(ip);

  const id = randomUUID();
  const label = describe(req.headers.get("user-agent") || "") + (viaDemo ? " (judge demo)" : "");
  registerDeviceRecord(id, label);

  const jar = await cookies();
  jar.set(DEVICE_COOKIE, signDevice(id), {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return NextResponse.json({ ok: true, id });
}