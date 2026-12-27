import crypto from "node:crypto";
import { CURATED_COURSES } from "@/data/courses";
import { progressRepo } from "@/lib/repositories/progressRepo";
import { getCloudCourse } from "@/lib/serverFirestoreRest";
import type {
  Course,
  CourseProgress,
  TeamMemberProgress,
  TeamPathway,
  VeyskillUser,
} from "@/lib/types";

export const TEAM_STARTER_SEAT_LIMIT = 5;
export const TEAM_MAX_COURSES = 8;

export function generateInviteCode(): string {
  return crypto.randomBytes(6).toString("base64url").toUpperCase();
}

export function memberDocIdForUid(uid: string): string {
  const digest = crypto.createHash("sha256").update(uid, "utf8").digest("hex").slice(0, 16);
  return `m_${digest}`;
}

export interface TeamCourseSummary {
  slug: string;
  title: string;
  instructor: string;
  categoryLabel: string;
  durationHours: number;
  thumbnailUrl: string;
  primaryYoutubeId: string;
  creatorAvatarUrl?: string;
  creatorHandle: string;
  creatorProfiles?: { name: string; avatarUrl?: string; channelUrl?: string }[];
  isCustomImported?: boolean;
  totalLessons: number;
}

export function toTeamCourseSummary(course: Course): TeamCourseSummary {
  const totalLessons = (course.modules ?? []).reduce(
    (sum, mod) => sum + (mod.lessons?.length ?? 0),
    0
  );
  return {
    slug: course.slug,
    title: course.title,
    instructor: course.instructor,
    categoryLabel: course.categoryLabel,
    durationHours: course.durationHours,
    thumbnailUrl: course.coverThumbnailUrl || course.thumbnailUrl,
    primaryYoutubeId: course.primaryYoutubeId,
    creatorAvatarUrl: course.creatorAvatarUrl,
    creatorHandle: course.creatorHandle,
    creatorProfiles: course.creatorProfiles,
    isCustomImported: course.isCustomImported,
    totalLessons,
  };
}

export async function resolveTeamCourses(slugs: string[]): Promise<Course[]> {
  const uniqueSlugs = Array.from(
    new Set(slugs.map((s) => s.trim()).filter((s) => s.length >= 2))
  ).slice(0, TEAM_MAX_COURSES);

  const resolved = await Promise.all(
    uniqueSlugs.map(async (slug) => {
      const curated = CURATED_COURSES.find((c) => c.slug === slug);
      if (curated) return curated;
      const cloud = await getCloudCourse(slug);
      if (
        cloud &&
        cloud.status !== "deleted" &&
        cloud.eduGate?.verdict !== "blocked" &&
        cloud.certEligible !== false
      ) {
        return cloud;
      }
      return null;
    })
  );

  return resolved.filter((c): c is Course => Boolean(c));
}

export function computeVerifiedCourseStats(
  course: Course,
  progress?: CourseProgress
): {
  totalLessons: number;
  completedLessons: number;
  passedQuizzes: number;
  attemptedQuizzes: number;
  averageQuizScore: number;
  eligibleForCertificate: boolean;
} {
  const lessons = (course.modules ?? []).flatMap((m) => m.lessons ?? []);
  const totalLessons = lessons.length;
  if (!progress || totalLessons === 0) {
    return {
      totalLessons,
      completedLessons: 0,
      passedQuizzes: 0,
      attemptedQuizzes: 0,
      averageQuizScore: 0,
      eligibleForCertificate: false,
    };
  }

  const completedSet = new Set(progress.completedLessonIds ?? []);
  const completedLessons = lessons.filter((l) => completedSet.has(l.id)).length;
  const scores = lessons
    .map((l) => progress.quizScores?.[l.id])
    .filter((s): s is number => typeof s === "number" && Number.isFinite(s));
  const passedQuizzes = lessons.filter((l) => (progress.quizScores?.[l.id] ?? 0) >= 70).length;
  const averageQuizScore =
    scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;

  return {
    totalLessons,
    completedLessons,
    passedQuizzes,
    attemptedQuizzes: scores.length,
    averageQuizScore,
    eligibleForCertificate: passedQuizzes === totalLessons && completedLessons === totalLessons,
  };
}

export async function buildVerifiedMemberProgress(
  user: VeyskillUser,
  role: "owner" | "member",
  assignedCourses: Course[]
): Promise<TeamMemberProgress> {
  const progressMap = await progressRepo.getAllCourseProgress(user.uid);

  const completedSlugs: string[] = [];
  const scores: number[] = [];
  let totalLessons = 0;
  let completedLessons = 0;

  for (const course of assignedCourses) {
    const stats = computeVerifiedCourseStats(course, progressMap[course.slug]);
    totalLessons += stats.totalLessons;
    completedLessons += stats.completedLessons;
    if (stats.attemptedQuizzes > 0) {
      scores.push(stats.averageQuizScore);
    }
    if (stats.eligibleForCertificate) {
      completedSlugs.push(course.slug);
    }
  }

  const averageScore =
    scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
  const percentComplete =
    totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;

  return {
    memberId: memberDocIdForUid(user.uid),
    uid: user.uid,
    role,
    name: user.displayName.trim() || "Team Learner",
    email: user.email,
    completedSlugs,
    completedLessons,
    totalLessons,
    percentComplete,
    averageScore,
    verifiedByServer: true,
    removed: false,
    lastActiveAt: new Date().toISOString(),
  };
}

export type TeamViewerRole = "owner" | "member" | "invited" | "guest";

export interface SanitizedTeamPayload {
  team: Omit<TeamPathway, "inviteCode"> & { inviteCode?: string };
  members: TeamMemberProgress[];
  memberCount: number;
  viewerRole: TeamViewerRole;
  isJoined: boolean;
  inviteValid: boolean;
  canJoin: boolean;
  domainAllowed: boolean;
  assignedCourses: TeamCourseSummary[];
}

export function sanitizeTeamForViewer(args: {
  team: TeamPathway;
  rawMembers: TeamMemberProgress[];
  viewer: VeyskillUser | null;
  inviteParam?: string | null;
  assignedCourses: Course[];
}): SanitizedTeamPayload {
  const { team, rawMembers, viewer, inviteParam, assignedCourses } = args;
  const activeMembers = rawMembers.filter((m) => !m.removed);

  const isOwner = Boolean(viewer?.uid && team.ownerUid && viewer.uid === team.ownerUid);
  const myMemberRecord = viewer?.uid
    ? activeMembers.find((m) => m.uid === viewer.uid || m.memberId === memberDocIdForUid(viewer.uid))
    : undefined;
  const isJoined = Boolean(myMemberRecord);

  const inviteMatches =
    Boolean(inviteParam && team.inviteCode && inviteParam.trim().toUpperCase() === team.inviteCode.toUpperCase()) ||
    !team.inviteCode; // Legacy workspaces without invite codes remain invite-accessible

  const orgDomain = team.organizationDomain?.trim().toLowerCase().replace(/^@/, "");
  const domainAllowed =
    !orgDomain ||
    isOwner ||
    Boolean(viewer?.email && viewer.email.toLowerCase().endsWith(`@${orgDomain}`));

  let viewerRole: TeamViewerRole = "guest";
  if (isOwner) viewerRole = "owner";
  else if (isJoined) viewerRole = "member";
  else if (inviteMatches) viewerRole = "invited";

  const seatLimit = team.seatLimit ?? TEAM_STARTER_SEAT_LIMIT;
  const canJoin =
    Boolean(viewer) &&
    !isJoined &&
    inviteMatches &&
    domainAllowed &&
    activeMembers.length < seatLimit &&
    team.status !== "archived";

  let visibleMembers: TeamMemberProgress[] = [];
  if (isOwner) {
    visibleMembers = activeMembers;
  } else if (isJoined || inviteMatches) {
    visibleMembers = activeMembers.map((m) => {
      const isSelf = Boolean(viewer?.uid && m.uid === viewer.uid);
      return {
        memberId: m.memberId,
        uid: isSelf ? m.uid : undefined,
        role: m.role,
        name: m.name,
        email: isSelf ? m.email : undefined,
        completedSlugs: m.completedSlugs ?? [],
        completedLessons: m.completedLessons,
        totalLessons: m.totalLessons,
        percentComplete: m.percentComplete,
        averageScore: team.showPeerScores || isSelf ? m.averageScore : null,
        verifiedByServer: m.verifiedByServer,
        lastActiveAt: m.lastActiveAt,
      };
    });
  }

  // Sort roster: highest completion %, then score, then name
  visibleMembers = [...visibleMembers].sort((a, b) => {
    const compDiff = (b.completedSlugs?.length ?? 0) - (a.completedSlugs?.length ?? 0);
    if (compDiff !== 0) return compDiff;
    const pctDiff = (b.percentComplete ?? 0) - (a.percentComplete ?? 0);
    if (pctDiff !== 0) return pctDiff;
    const scoreDiff = (b.averageScore ?? -1) - (a.averageScore ?? -1);
    if (scoreDiff !== 0) return scoreDiff;
    return a.name.localeCompare(b.name);
  });

  const safeTeam: Omit<TeamPathway, "inviteCode"> & { inviteCode?: string } = {
    teamId: team.teamId,
    teamName: team.teamName,
    organizationDomain: team.organizationDomain,
    leadName: team.leadName,
    ownerUid: isOwner ? team.ownerUid : undefined,
    plan: team.plan ?? "starter",
    seatLimit,
    dueDate: team.dueDate,
    showPeerScores: Boolean(team.showPeerScores),
    status: team.status ?? "active",
    courseSlugs: team.courseSlugs,
    targetScore: team.targetScore,
    createdAt: team.createdAt,
    updatedAt: team.updatedAt,
    ...(isOwner && team.inviteCode ? { inviteCode: team.inviteCode } : {}),
  };

  return {
    team: safeTeam,
    members: visibleMembers,
    memberCount: activeMembers.length,
    viewerRole,
    isJoined,
    inviteValid: inviteMatches,
    canJoin,
    domainAllowed,
    assignedCourses: assignedCourses.map(toTeamCourseSummary),
  };
}
