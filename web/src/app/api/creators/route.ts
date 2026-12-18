import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { listCloudCreatorRequests, saveCloudCreatorRequest } from "@/lib/serverFirestoreRest";
import type { CreatorPartnerRequest } from "@/lib/types";

export async function GET() {
  const requests = await listCloudCreatorRequests();
  return NextResponse.json({ ok: true, count: requests.length, requests });
}

export async function POST(req: Request) {
  try {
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
