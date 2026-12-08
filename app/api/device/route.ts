import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { DEVICE_COOKIE, deviceIdFromToken, isValidDeviceToken } from "@/lib/device-auth";

export async function GET() {
  const jar = await cookies();
  const token = jar.get(DEVICE_COOKIE)?.value;
  const trusted = isValidDeviceToken(token);
  return NextResponse.json({
    trusted,
    id: trusted ? deviceIdFromToken(token) : null,
    demoAvailable: process.env.DEMO_MODE === "1",
  });
}