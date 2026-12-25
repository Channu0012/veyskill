import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/lib/authSession";
import { checkRateLimit, getClientIp } from "@/lib/capacityControl";
import { listCloudCreatorRequests, saveCloudCreatorRequest } from "@/lib/serverFirestoreRest";
import type { CreatorPartnerRequest } from "@/lib/types";

function isCreatorAdmin(email?: string): boolean {
  if (!email) return false;
  const allow = (process.env.VEYSKILL_ADMIN_EMAILS || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return allow.includes(email.trim().toLowerCase());
}

export async function GET() {
  const user = await getServerSessionUser();
  if (!user || !isCreatorAdmin(user.email)) {
    return NextResponse.json(
      { ok: false, error: "Administrator access is required to view creator requests." },
      { status: user ? 403 : 401 }
    );
  }
  const requests = await listCloudCreatorRequests();
  return NextResponse.json({ ok: true, count: requests.length, requests });
}

export async function POST(req: NextRequest) {
  try {
    const rl = await checkRateLimit({
      bucket: "creator-submit",
      identifier: getClientIp(req),
      limit: 6,
      windowSeconds: 300,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { ok: false, error: "Too many submissions. Please try again in a few minutes." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }

    const body = (await req.json()) as Partial<CreatorPartnerRequest>;
    const channelUrl = body.channelUrl?.trim() || "";
    const contactEmail = body.contactEmail?.trim() || "";
    const details = body.details?.trim() || "";
    const requestType = body.requestType ?? "partner-join";

    if (!channelUrl || !contactEmail) {
      return NextResponse.json(
        { ok: false, error: "Channel URL and contact email are required." },
        { status: 400 }
      );
    }

    const ticketId = `VCR-2027-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const record: CreatorPartnerRequest = {
      ticketId,
      channelUrl,
      contactEmail,
      requestType,
      details,
      status: "queued",
      createdAt: new Date().toISOString(),
    };

    const persisted = await saveCloudCreatorRequest(record);
    return NextResponse.json({ ok: true, persisted, request: record });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid creator submission." },
      { status: 400 }
    );
  }
}
