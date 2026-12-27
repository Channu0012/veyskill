import { afterEach, describe, expect, it, vi } from "vitest";
import {
  computeUserXpFromProgress,
  countProgressDeltas,
} from "@/lib/ranking";
import {
  sanitizeCourseCoverUrl,
  sanitizeCourseForSsr,
  sanitizeCourseMediaUrls,
} from "@/lib/seo";
import { fetchChannelAvatarCached } from "@/lib/youtubeExtractor";
import { escapeHtml, resolveEmailActionUrl } from "@/lib/emailService";
import {
  buildCsvDocument,
  escapeCsvCell,
  serializeCsvRow,
} from "@/lib/csvEscape";
import {
  batchSourceKey,
  extractYoutubeIdentifiers,
  findDuplicateMatch,
} from "@/lib/courseDedupe";
import { evaluateEducationalHeuristics } from "@/lib/eduGate";
import type { Course, CourseProgress } from "@/lib/types";

function makeMinimalCourse(slug: string, lessonIds: string[]): Course {
  return {
    slug,
    title: "Test Course",
    subtitle: "Sub",
    category: "ai-ml",
    categoryLabel: "AI & ML",
    instructor: "Instructor",
    creatorHandle: "https://www.youtube.com/@inst",
    partnerBadge: "Track",
    level: "Beginner",
    format: "Full Course",
    durationHours: 4,
    thumbnailUrl: "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
    primaryYoutubeId: "dQw4w9WgXcQ",
    skills: ["Python"],
    outcomes: ["Build models"],
    prerequisites: ["None"],
    modules: [
      {
        id: `${slug}-m1`,
        title: "Module 1",
        summary: "Summary",
        lessons: lessonIds.map((id) => ({
          id,
          title: `Lesson ${id}`,
          durationMinutes: 15,
          youtubeId: "dQw4w9WgXcQ",
          summary: "Summary",
          chapters: [],
          quiz: [],
          transcriptSegments: [
            {
              startSeconds: 0,
              durationSeconds: 10,
              timeLabel: "00:00",
              text: "Hello transcript",
            },
          ],
        })),
      },
    ],
  };
}

describe("Core Libraries", () => {
  const prevEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...prevEnv };
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  describe("ranking.ts", () => {
    it("deduplicates module quiz credit so mirrored lesson scores do not inflate N x 50 XP", () => {
      const course = makeMinimalCourse("dedupe-xp-course", ["l1", "l2", "l3", "l4"]);
      const coursesBySlug = new Map([[course.slug, course]]);

      const progressMap: Record<string, CourseProgress> = {
        [course.slug]: {
          completedLessonIds: ["l1", "l2", "l3", "l4"],
          quizScores: { l1: 85, l2: 85, l3: 85, l4: 85 },
          lastModuleScoreById: { [`${course.slug}-m1`]: 85 },
          notesByLesson: {},
        },
      };

      const deltas = countProgressDeltas(progressMap, coursesBySlug);
      expect(deltas.completedLessons).toBe(4);
      expect(deltas.passedQuizzes).toBe(1);
      expect(deltas.quizBonusPoints).toBe(15);

      const xp = computeUserXpFromProgress(progressMap, 1, 2, coursesBySlug);
      // 4*25 (100) + 1*50 (50) + 15 (bonus) + 1*150 (cert) + 2*30 (streak) = 375
      expect(xp.totalXp).toBe(375);
      expect(xp.passedQuizzes).toBe(1);
    });

    it("prefers moduleQuizScores when present and deduplicates unknown custom courses via lastModuleScoreById", () => {
      const unknownCourseProgress: Record<string, CourseProgress> = {
        "custom-unknown-course": {
          completedLessonIds: ["m1-l1", "m1-l2", "m1-l3"],
          quizScores: { "m1-l1": 90, "m1-l2": 90, "m1-l3": 90 },
          lastModuleScoreById: { m1: 90 },
          notesByLesson: {},
        },
      };

      const deltas = countProgressDeltas(unknownCourseProgress);
      expect(deltas.passedQuizzes).toBe(1);
      expect(deltas.quizBonusPoints).toBe(20);
    });
  });

  describe("seo.ts", () => {
    it("sanitizeCourseCoverUrl rewrites data:image URIs to cover endpoint and preserves https URLs", () => {
      expect(
        sanitizeCourseCoverUrl({
          slug: "ai-ml-complete",
          thumbnailUrl: "data:image/jpeg;base64,/9j/4AAQ",
          primaryYoutubeId: "abc123def45",
        })
      ).toBe("https://veyskill.in/api/courses/ai-ml-complete/cover");

      expect(
        sanitizeCourseCoverUrl({
          slug: "yt-course",
          thumbnailUrl: "https://i.ytimg.com/vi/abc123def45/hqdefault.jpg",
          primaryYoutubeId: "abc123def45",
        })
      ).toBe("https://i.ytimg.com/vi/abc123def45/hqdefault.jpg");
    });

    it("sanitizeCourseForSsr strips inline base64 covers and lesson transcriptSegments", () => {
      const raw = makeMinimalCourse("ssr-course", ["l1"]);
      raw.thumbnailUrl = "data:image/png;base64,iVBORw0KGgo=";
      raw.coverThumbnailUrl = "data:image/png;base64,iVBORw0KGgo=";

      const sanitized = sanitizeCourseForSsr(raw);
      expect(sanitized.thumbnailUrl).toBe("/api/courses/ssr-course/cover");
      expect(sanitized.coverThumbnailUrl).toBe("/api/courses/ssr-course/cover");
      expect(sanitized.modules[0].lessons[0].transcriptSegments).toBeUndefined();
    });

    it("sanitizeCourseMediaUrls and sanitizeCourseForSsr strip ownerTokenHash and ownerUid, rewrite data:image covers, and omit transcriptSegments on SSR", () => {
      const raw: Course = {
        ...makeMinimalCourse("owner-leak-course", ["l1"]),
        thumbnailUrl: "data:image/jpeg;base64,/9j/4AAQ",
        coverThumbnailUrl: "data:image/webp;base64,UklGRh4=",
        ownerTokenHash: "secret-owner-token-hash",
        ownerUid: "email_secret_uid_123",
      };

      const mediaSanitized = sanitizeCourseMediaUrls(raw);
      expect("ownerTokenHash" in mediaSanitized).toBe(false);
      expect("ownerUid" in mediaSanitized).toBe(false);
      expect(mediaSanitized.ownerTokenHash).toBeUndefined();
      expect(mediaSanitized.ownerUid).toBeUndefined();
      expect(mediaSanitized.thumbnailUrl).toBe("/api/courses/owner-leak-course/cover");
      expect(mediaSanitized.coverThumbnailUrl).toBe("/api/courses/owner-leak-course/cover");

      const ssrSanitized = sanitizeCourseForSsr(raw);
      expect("ownerTokenHash" in ssrSanitized).toBe(false);
      expect("ownerUid" in ssrSanitized).toBe(false);
      expect(ssrSanitized.ownerTokenHash).toBeUndefined();
      expect(ssrSanitized.ownerUid).toBeUndefined();
      expect(ssrSanitized.thumbnailUrl).toBe("/api/courses/owner-leak-course/cover");
      expect(ssrSanitized.coverThumbnailUrl).toBe("/api/courses/owner-leak-course/cover");
      expect("transcriptSegments" in ssrSanitized.modules[0].lessons[0]).toBe(false);
      expect(ssrSanitized.modules[0].lessons[0].transcriptSegments).toBeUndefined();
    });
  });

  describe("youtubeExtractor.ts", () => {
    it("rejects SSRF lookalike hostnames like evil.com/youtube.com/ without calling fetch", async () => {
      const fetchSpy = vi.spyOn(globalThis, "fetch");
      const avatar = await fetchChannelAvatarCached(
        "https://evil.com/youtube.com/@channel",
        "Unknown Channel"
      );
      expect(avatar).toBeUndefined();
      expect(fetchSpy).not.toHaveBeenCalled();

      const userInfoSsrf = await fetchChannelAvatarCached(
        "https://user:pass@youtube.com/@channel",
        "Unknown Channel"
      );
      expect(userInfoSsrf).toBeUndefined();
      expect(fetchSpy).not.toHaveBeenCalled();
    });
  });

  describe("emailService.ts", () => {
    it("escapeHtml escapes &, <, >, quotes, and apostrophes", () => {
      expect(escapeHtml(`<script attr="x" alt='y'>a & b</script>`)).toBe(
        "&lt;script attr=&quot;x&quot; alt=&#39;y&#39;&gt;a &amp; b&lt;/script&gt;"
      );
    });

    it("resolveEmailActionUrl enforces canonical https://veyskill.in origin in production", () => {
      vi.stubEnv("NODE_ENV", "production");
      process.env.NEXT_PUBLIC_SITE_URL = "https://veyskill.in";

      expect(resolveEmailActionUrl("/login?resetToken=abc")).toBe(
        "https://veyskill.in/login?resetToken=abc"
      );
      expect(
        resolveEmailActionUrl("https://evil.example/phish?x=1")
      ).toBe("https://veyskill.in/phish?x=1");
    });
  });

  describe("csvEscape.ts", () => {
    it("neutralizes spreadsheet formula prefixes and formats RFC-4180 CSV", () => {
      expect(escapeCsvCell("=CMD()")).toBe("'=CMD()");
      expect(escapeCsvCell("+1+2")).toBe("'+1+2");
      expect(escapeCsvCell("-100")).toBe("'-100");
      expect(escapeCsvCell("@SUM(A1)")).toBe("'@SUM(A1)");
      expect(escapeCsvCell("hello, \"world\"")).toBe('"hello, ""world"""');

      expect(serializeCsvRow(["Alice", "=1+1", "a,b"])).toBe(
        'Alice,\'=1+1,"a,b"'
      );
      expect(buildCsvDocument(["Name", "Formula"], [["Bob", "@evil"]])).toBe(
        "Name,Formula\nBob,'@evil"
      );
    });
  });

  describe("courseDedupe.ts", () => {
    it("extracts YouTube video/playlist IDs and enforces Veyskill duplicate policy", () => {
      expect(
        extractYoutubeIdentifiers("https://youtu.be/dQw4w9WgXcQ?list=PL1234567890AB")
      ).toEqual({
        videoId: "dQw4w9WgXcQ",
        listId: "PL1234567890AB",
      });
      expect(
        extractYoutubeIdentifiers("https://evil.com/watch?v=dQw4w9WgXcQ")
      ).toEqual({
        videoId: null,
        listId: null,
      });

      const batchKeyA = batchSourceKey(["aaaaaaaaaaa", "bbbbbbbbbbb"]);
      const batchKeyB = batchSourceKey(["bbbbbbbbbbb", "aaaaaaaaaaa"]);
      expect(batchKeyA).toBe(batchKeyB);

      const batchCourse = makeMinimalCourse("batch-course", ["bl1"]);
      batchCourse.sourceType = "multi-creator";
      batchCourse.isMultiCreator = true;
      batchCourse.sourceKey = batchKeyA;
      batchCourse.includedVideoIds = ["aaaaaaaaaaa", "bbbbbbbbbbb"];

      const deletedStandalone = makeMinimalCourse("deleted-course", ["dl1"]);
      deletedStandalone.status = "deleted";
      deletedStandalone.primaryYoutubeId = "aaaaaaaaaaa";

      // Video only inside a batch allows standalone creation (+ in-batch-only info)
      const standaloneCheck = findDuplicateMatch(
        { mode: "long-video", videoId: "aaaaaaaaaaa" },
        [batchCourse, deletedStandalone]
      );
      expect(standaloneCheck.kind).toBe("in-batch-only");

      // Exact same batch video set is blocked
      const batchCheck = findDuplicateMatch(
        { mode: "multi-creator", videoIds: ["bbbbbbbbbbb", "aaaaaaaaaaa"] },
        [batchCourse]
      );
      expect(batchCheck.kind).toBe("exact-batch");
    });
  });

  describe("eduGate.ts", () => {
    it("approves structured educational courses and blocks non-educational content", () => {
      const approved = evaluateEducationalHeuristics({
        videoId: "edu12345678",
        title: "Machine Learning Complete Course for Beginners - Linear Algebra & Python",
        authorName: "freeCodeCamp.org",
        youtubeCategoryId: "27",
        durationSeconds: 3600,
      });
      expect(approved.allowed).toBe(true);
      expect(approved.certEligible).toBe(true);

      const blockedMusic = evaluateEducationalHeuristics({
        videoId: "mus12345678",
        title: "Official Music Video - Latest Hit Song with Lyrics",
        authorName: "T-Series",
        youtubeCategoryId: "10",
        durationSeconds: 240,
      });
      expect(blockedMusic.allowed).toBe(false);

      const blockedPodcast = evaluateEducationalHeuristics({
        videoId: "pod12345678",
        title: "Episode #142 - Full Video Podcast with Guest",
        authorName: "The Ranveer Show",
        durationSeconds: 4200,
      });
      expect(blockedPodcast.allowed).toBe(false);

      const blockedShort = evaluateEducationalHeuristics({
        videoId: "sho12345678",
        title: "Python tip #shorts",
        authorName: "Quick Coder",
        durationSeconds: 45,
      });
      expect(blockedShort.allowed).toBe(false);
    });
  });
});
