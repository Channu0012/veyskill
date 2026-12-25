import { NextRequest, NextResponse } from "next/server";
import { isDevEmailSinkAllowed, readDevVerificationEmail } from "@/lib/emailService";

export async function GET(request: NextRequest) {
  if (!isDevEmailSinkAllowed(request.nextUrl.hostname)) {
    return NextResponse.json({ ok: false, error: "Not found" }, { status: 404 });
  }
  const email = request.nextUrl.searchParams.get("email")?.trim().toLowerCase() || "";
  if (!email) {
    return NextResponse.json({ ok: false, error: "email required" }, { status: 400 });
  }
  const record = readDevVerificationEmail(email);
  return NextResponse.json({ ok: true, record });
}
