import { NextResponse } from "next/server";
import { authenticateUser } from "@/lib/auth";
import { isPushConfigured } from "@/lib/push";

export const dynamic = "force-dynamic";

export async function GET(req) {
  try {
    const { error } = await authenticateUser(req);
    if (error) return error;

    const publicKey = process.env.VAPID_PUBLIC_KEY;
    if (!isPushConfigured() || !publicKey) {
      return NextResponse.json(
        { success: false, error: "Phone notifications are not configured on the server." },
        { status: 503 }
      );
    }

    return NextResponse.json({ success: true, publicKey });
  } catch (error) {
    console.error("Push public key error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
