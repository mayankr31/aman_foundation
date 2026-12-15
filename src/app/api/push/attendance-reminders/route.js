import { NextResponse } from "next/server";
import { sendAttendanceReminders, getISTParts } from "@/lib/attendanceReminders";

export const dynamic = "force-dynamic";

function isAuthorized(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return true;
  const header = req.headers.get("authorization") || "";
  if (header === `Bearer ${secret}`) return true;
  const { searchParams } = new URL(req.url);
  return searchParams.get("secret") === secret;
}

async function handle(req) {
  try {
    if (!isAuthorized(req)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    let type = searchParams.get("type");
    if (!type && req.method === "POST") {
      try {
        const body = await req.json();
        type = body?.type;
      } catch {
        type = null;
      }
    }
    if (!type) {
      type = getISTParts().hour < 13 ? "checkin" : "checkout";
    }
    if (type !== "checkin" && type !== "checkout") {
      return NextResponse.json(
        { error: "type must be 'checkin' or 'checkout'" },
        { status: 400 }
      );
    }

    const result = await sendAttendanceReminders(type);
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    console.error("Attendance reminder push error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function GET(req) {
  return handle(req);
}

export async function POST(req) {
  return handle(req);
}
