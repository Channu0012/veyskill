import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { validateSameOrigin } from "@/lib/authSession";
import { checkRateLimit, getClientIp } from "@/lib/capacityControl";
import { sendInternalOpsAlertEmail } from "@/lib/emailService";
import { saveCloudTeamLead } from "@/lib/serverFirestoreRest";
import type { TeamLeadRequest } from "@/lib/types";

interface LeadPayload {
  workEmail?: string;
  organizationName?: string;
  seats?: number;
  currency?: "USD" | "INR";
  priorityTrack?: string;
}

const USD_PER_SEAT_MO = 18;
const INR_PER_SEAT_MO = 499;

export async function POST(req: NextRequest) {
  if (!validateSameOrigin(req)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin team inquiry requests are not permitted." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const rl = await checkRateLimit({
      bucket: "team-leads",
      identifier: getClientIp(req),
      limit: 6,
      windowSeconds: 300,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { ok: false, error: "Too many inquiry submissions. Please wait a few minutes." },
        {
          status: 429,
          headers: {
            "Retry-After": String(rl.retryAfterSeconds),
            "Cache-Control": "no-store",
          },
        }
      );
    }

    const body = (await req.json()) as LeadPayload;
    const workEmail = (body.workEmail ?? "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(workEmail)) {
      return NextResponse.json(
        { ok: false, error: "Please enter a valid work email address." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const currency: "USD" | "INR" = body.currency === "INR" ? "INR" : "USD";
    const seats = Math.max(5, Math.min(5000, Math.round(Number(body.seats) || 50)));
    const monthlyRate = currency === "INR" ? INR_PER_SEAT_MO : USD_PER_SEAT_MO;
    const estimatedAnnualValue = seats * monthlyRate * 12;
    const creatorPoolEstimate = Math.round(estimatedAnnualValue * 0.2);

    const code = crypto.randomBytes(3).toString("hex").toUpperCase();
    const ticketId = `VTM-2027-${code}`;
    const nowIso = new Date().toISOString();

    const lead: TeamLeadRequest = {
      ticketId,
      workEmail,
      organizationName: body.organizationName?.trim().slice(0, 100) || undefined,
      seats,
      currency,
      estimatedAnnualValue,
      creatorPoolEstimate,
      priorityTrack: body.priorityTrack?.trim().slice(0, 180) || undefined,
      createdAt: nowIso,
    };

    const persisted = await saveCloudTeamLead(lead);
    if (!persisted) {
      return NextResponse.json(
        {
          ok: false,
          error: "Could not record your request right now. Please try again in a moment.",
        },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }

    void sendInternalOpsAlertEmail({
      subject: `[Teams Lead] ${ticketId} (${seats} seats)`,
      bodyText: [
        `Ticket: ${ticketId}`,
        `Work Email: ${workEmail}`,
        lead.organizationName ? `Organization: ${lead.organizationName}` : "",
        `Seats: ${seats}`,
        `Currency: ${currency}`,
        `Estimated Annual Value: ${estimatedAnnualValue}`,
        lead.priorityTrack ? `Priority Track: ${lead.priorityTrack}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    });

    return NextResponse.json(
      { ok: true, persisted: true, lead },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid team inquiry payload." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
