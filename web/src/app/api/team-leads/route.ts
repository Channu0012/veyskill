import crypto from "node:crypto";
import { NextResponse } from "next/server";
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

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as LeadPayload;
    const workEmail = (body.workEmail ?? "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(workEmail)) {
      return NextResponse.json(
        { ok: false, error: "Please enter a valid work email address." },
        { status: 400 }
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
        { status: 503 }
      );
    }

    return NextResponse.json({ ok: true, persisted: true, lead });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid team inquiry payload." },
      { status: 400 }
    );
  }
}
