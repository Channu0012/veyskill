import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  getServerSessionPayload,
  isLocalDevRequest,
  validateSameOrigin,
} from "@/lib/authSession";
import { checkRateLimit, getClientIp } from "@/lib/capacityControl";
import { sendInternalOpsAlertEmail } from "@/lib/emailService";
import {
  listCloudCreatorRequests,
  purgeCreatorTranscripts,
  saveCloudCreatorRequest,
} from "@/lib/serverFirestoreRest";
import type { CreatorPartnerRequest } from "@/lib/types";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const VALID_REQUEST_TYPES = new Set<CreatorPartnerRequest["requestType"]>([
  "opt-out",
  "dmca",
  "attribution-update",
  "partner-join",
]);
const ALLOWED_YT_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
]);

function timingSafeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function isCreatorAdmin(email?: string): boolean {
  if (!email) return false;
  const allow = (process.env.VEYSKILL_ADMIN_EMAILS || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return allow.includes(email.trim().toLowerCase());
}

function hasValidAdminKey(req: NextRequest): boolean {
  const adminKey = process.env.ADMIN_CLEANUP_KEY?.trim();
  const headerKey = req.headers.get("x-veyskill-admin-key")?.trim();
  return Boolean(adminKey && headerKey && timingSafeMatch(adminKey, headerKey));
}

function validateYoutubeChannelUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "https:") return null;
    if (parsed.username || parsed.password) return null;
    const host = parsed.hostname.toLowerCase();
    if (!ALLOWED_YT_HOSTS.has(host)) return null;
    return parsed.toString().slice(0, 300);
  } catch {
    return null;
  }
}

export async function GET() {
  const payload = await getServerSessionPayload();
  const user = payload?.user ?? null;
  if (!user || !isCreatorAdmin(user.email)) {
    return NextResponse.json(
      { ok: false, error: "Administrator access is required to view creator requests." },
      { status: user ? 403 : 401, headers: { "Cache-Control": "no-store" } }
    );
  }
  const requests = await listCloudCreatorRequests();
  return NextResponse.json(
    { ok: true, count: requests.length, requests },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  if (!validateSameOrigin(req)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin creator submissions are not permitted." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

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
        {
          status: 429,
          headers: {
            "Retry-After": String(rl.retryAfterSeconds),
            "Cache-Control": "no-store",
          },
        }
      );
    }

    const body = (await req.json()) as Partial<CreatorPartnerRequest>;
    const rawChannelUrl = body.channelUrl?.trim() || "";
    const contactEmail = body.contactEmail?.trim().toLowerCase() || "";
    const details = body.details?.trim().slice(0, 2000) || "";
    const requestType = body.requestType ?? "partner-join";

    if (!rawChannelUrl || !contactEmail) {
      return NextResponse.json(
        { ok: false, error: "Channel URL and contact email are required." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const safeChannelUrl = validateYoutubeChannelUrl(rawChannelUrl);
    if (!safeChannelUrl) {
      return NextResponse.json(
        {
          ok: false,
          error: "Please enter a valid https://youtube.com/ channel or video URL.",
        },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (!EMAIL_RE.test(contactEmail)) {
      return NextResponse.json(
        { ok: false, error: "Please enter a valid contact email address." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (!VALID_REQUEST_TYPES.has(requestType)) {
      return NextResponse.json(
        { ok: false, error: "Invalid creator request type." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const sessionPayload = await getServerSessionPayload();
    const isVerifiedAdmin =
      isCreatorAdmin(sessionPayload?.user?.email) || hasValidAdminKey(req);

    const ticketId = `VCR-2027-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const record: CreatorPartnerRequest = {
      ticketId,
      channelUrl: safeChannelUrl,
      contactEmail,
      requestType,
      details,
      status: isVerifiedAdmin ? "verified" : "queued",
      createdAt: new Date().toISOString(),
    };

    const persisted = await saveCloudCreatorRequest(record);
    if (!persisted && !isLocalDevRequest(req.nextUrl.hostname)) {
      return NextResponse.json(
        { ok: false, error: "Could not record your request right now. Please try again." },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }

    let purgeSummary: { coursesUpdated: number; cacheUpdated: number } | undefined;
    if (isVerifiedAdmin && (requestType === "opt-out" || requestType === "dmca")) {
      purgeSummary = await purgeCreatorTranscripts(safeChannelUrl);
    }

    void sendInternalOpsAlertEmail({
      subject: `[Creator ${requestType}] ${ticketId}`,
      bodyText: [
        `Ticket: ${ticketId}`,
        `Type: ${requestType}`,
        `Channel URL: ${safeChannelUrl}`,
        `Contact Email: ${contactEmail}`,
        `Status: ${record.status}`,
        details ? `Details: ${details}` : "",
        purgeSummary
          ? `Transcript Purge: ${purgeSummary.coursesUpdated} courses, ${purgeSummary.cacheUpdated} cache entries`
          : "",
      ]
        .filter(Boolean)
        .join("\n"),
    });

    return NextResponse.json(
      {
        ok: true,
        persisted,
        request: record,
        ...(purgeSummary ? { purgeSummary } : {}),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid creator submission." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function PATCH(req: NextRequest) {
  if (!validateSameOrigin(req)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin requests are not permitted." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const payload = await getServerSessionPayload();
  const isVerifiedAdmin =
    isCreatorAdmin(payload?.user?.email) || hasValidAdminKey(req);
  if (!isVerifiedAdmin) {
    return NextResponse.json(
      { ok: false, error: "Administrator authorization is required." },
      { status: payload?.user ? 403 : 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const body = (await req.json()) as {
      channelUrlOrSlug?: string;
      action?: "purge-transcripts";
    };
    const target = body.channelUrlOrSlug?.trim() || "";
    if (!target || target.length > 300) {
      return NextResponse.json(
        { ok: false, error: "A valid channel URL or course slug is required." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const purgeSummary = await purgeCreatorTranscripts(target);
    return NextResponse.json(
      { ok: true, purgeSummary },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unable to process creator moderation request." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
