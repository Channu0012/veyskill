import { NextRequest, NextResponse } from "next/server";
import { getServerSessionPayload } from "@/lib/authSession";
import { findAccountByEmail } from "@/lib/accountStore";
import { checkRateLimit } from "@/lib/capacityControl";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { getActiveAffiliationsForUser } from "@/lib/institutionServer";
import { progressRepo } from "@/lib/repositories/progressRepo";
import { getCloudRanking, getCloudUserState } from "@/lib/serverFirestoreRest";
import type { IssuedCertificate } from "@/lib/types";

export async function GET(request: NextRequest) {
  const payload = await getServerSessionPayload();
  if (!payload) {
    return NextResponse.json(
      { ok: false, error: "Sign in to export your account data." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }
  const user = payload.user;

  const rl = await checkRateLimit({
    bucket: "account-export",
    identifier: user.uid,
    limit: 5,
    windowSeconds: 300,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many export requests. Please wait a few minutes." },
      {
        status: 429,
        headers: {
          "Retry-After": String(rl.retryAfterSeconds),
          "Cache-Control": "no-store",
        },
      }
    );
  }

  const hostname = request.nextUrl.hostname;
  const [account, userState, courseProgress, ranking, affiliations, db] =
    await Promise.all([
      findAccountByEmail(user.email, hostname),
      getCloudUserState(user.uid),
      progressRepo.getAllCourseProgress(user.uid),
      getCloudRanking(user.uid),
      getActiveAffiliationsForUser(user).catch(() => []),
      getAdminDb(),
    ]);

  let certificates: Array<Omit<IssuedCertificate, "ownerUid">> = [];
  if (db) {
    try {
      const snap = await db
        .collection("certificates")
        .where("ownerUid", "==", user.uid)
        .limit(200)
        .get();
      certificates = snap.docs.map((d) => {
        const data = d.data() as IssuedCertificate;
        const { ownerUid: _omit, ...safeCert } = data;
        void _omit;
        return safeCert;
      });
    } catch {
      certificates = [];
    }
  }

  const safeProfile = {
    uid: user.uid,
    email: account?.email ?? user.email,
    displayName: account?.displayName ?? user.displayName,
    photoUrl: account?.photoUrl ?? user.photoUrl,
    provider: account?.provider ?? user.provider,
    emailVerified: Boolean(account?.emailVerified ?? user.emailVerified),
    certNameConfirmed: Boolean(account?.certNameConfirmed ?? user.certNameConfirmed),
    createdAt: account?.createdAt ?? null,
    updatedAt: account?.updatedAt ?? userState?.updatedAt ?? null,
  };

  const exportDocument = {
    exportedAt: new Date().toISOString(),
    platform: "Veyskill",
    profile: safeProfile,
    preferences: {
      anonymousRank: Boolean(userState?.anonymousRank ?? ranking?.anonymousRank),
    },
    streakState: userState?.streakState ?? null,
    ranking: ranking
      ? {
          totalXp: ranking.totalXp,
          completedLessons: ranking.completedLessons,
          passedQuizzes: ranking.passedQuizzes,
          defensesPassed: ranking.defensesPassed,
          certificatesCount: ranking.certificatesCount,
          currentStreakDays: ranking.currentStreakDays,
          longestStreakDays: ranking.longestStreakDays,
          lastActiveDate: ranking.lastActiveDate,
          updatedAt: ranking.updatedAt,
        }
      : null,
    courseProgress,
    customCourses: Array.isArray(userState?.customCourses)
      ? userState.customCourses.map((c) => {
          const { ownerTokenHash: _th, ownerUid: _ou, ...safeCourse } = c;
          void _th;
          void _ou;
          return safeCourse;
        })
      : [],
    certificates,
    memberships: affiliations,
  };

  return new NextResponse(JSON.stringify(exportDocument, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="veyskill-account-export.json"',
      "Cache-Control": "no-store",
    },
  });
}
