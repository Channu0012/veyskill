import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const WEB_ROOT = path.resolve(import.meta.dirname, "..");

const mockAdmin = vi.hoisted(() => ({
  hasAdmin: false,
  throwOnPage: -1,
  pages: [] as Array<Array<Record<string, unknown>>>,
  singleDocs: new Map<string, Record<string, unknown>>(),
}));

vi.mock("@/lib/firebaseAdmin", () => ({
  hasAdminCredentials: () => mockAdmin.hasAdmin,
  getAdminRtdb: async () => null,
  getAdminDb: async () => {
    if (!mockAdmin.hasAdmin) return null;
    return {
      collection: (name: string) => {
        if (name !== "courses") {
          throw new Error(`Unexpected collection ${name}`);
        }
        const buildQuery = (pageIndex: number) => ({
          limit: () => buildQuery(pageIndex),
          select: () => buildQuery(pageIndex),
          startAfter: () => buildQuery(pageIndex + 1),
          get: async () => {
            if (mockAdmin.throwOnPage === pageIndex) {
              throw new Error("Simulated transient Firestore failure");
            }
            const rows = mockAdmin.pages[pageIndex] ?? [];
            const docs = rows.map((row) => ({
              id: String(row.slug ?? "doc"),
              data: () => row,
            }));
            return { empty: docs.length === 0, docs };
          },
        });
        return {
          ...buildQuery(0),
          doc: (id: string) => ({
            get: async () => {
              const row = mockAdmin.singleDocs.get(id);
              return { exists: Boolean(row), data: () => row };
            },
          }),
        };
      },
    };
  },
}));

describe("Explore & cloud catalog reliability", () => {
  const origFetch = globalThis.fetch;

  beforeEach(() => {
    vi.resetModules();
    mockAdmin.hasAdmin = false;
    mockAdmin.throwOnPage = -1;
    mockAdmin.pages = [];
    mockAdmin.singleDocs.clear();
  });

  afterEach(() => {
    globalThis.fetch = origFetch;
  });

  it("falls back to public Firestore REST for courses when Admin credentials are unavailable and strips owner fields", async () => {
    const fetchSpy = vi.fn().mockImplementation(async (input: string | URL) => {
      const url = String(input);
      expect(url).toContain("/documents/courses");
      expect(url).not.toContain("ownerTokenHash");
      expect(url).not.toContain("ownerUid");
      if (url.includes("pageToken=p2")) {
        return new Response(
          JSON.stringify({
            documents: [
              {
                fields: {
                  slug: { stringValue: "course-two" },
                  title: { stringValue: "Course Two" },
                  status: { stringValue: "active" },
                  eduGate: { mapValue: { fields: { verdict: { stringValue: "approved" } } } },
                },
              },
              {
                fields: {
                  slug: { stringValue: "deleted-course" },
                  title: { stringValue: "Deleted Course" },
                  status: { stringValue: "deleted" },
                },
              },
              {
                fields: {
                  slug: { stringValue: "blocked-course" },
                  title: { stringValue: "Blocked Course" },
                  eduGate: { mapValue: { fields: { verdict: { stringValue: "blocked" } } } },
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({
          nextPageToken: "p2",
          documents: [
            {
              fields: {
                slug: { stringValue: "course-one" },
                title: { stringValue: "Course One" },
                instructor: { stringValue: "Educator A" },
                isCustomImported: { booleanValue: true },
                ownerUid: { stringValue: "secret-uid" },
                ownerTokenHash: { stringValue: "secret-hash" },
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    const { listCloudCoursesWithStatus } = await import("../src/lib/serverFirestoreRest");
    const result = await listCloudCoursesWithStatus({ fresh: true });
    expect(result.complete).toBe(true);
    expect(result.courses.map((c) => c.slug)).toEqual(["course-one", "course-two"]);
    for (const c of result.courses) {
      expect("ownerUid" in c).toBe(false);
      expect("ownerTokenHash" in c).toBe(false);
    }
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("never falls back to public REST when includeOwnerToken is requested", async () => {
    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    const { listCloudCoursesWithStatus } = await import("../src/lib/serverFirestoreRest");
    const result = await listCloudCoursesWithStatus({ includeOwnerToken: true });
    expect(result.complete).toBe(false);
    expect(result.courses).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("never drops to empty or partial catalog when Firestore throws mid-pagination and marks snapshot incomplete", async () => {
    mockAdmin.hasAdmin = true;
    mockAdmin.pages = [
      [
        {
          slug: "alpha-course",
          title: "Alpha Course",
          status: "active",
          isCustomImported: true,
        },
        {
          slug: "beta-course",
          title: "Beta Course",
          status: "active",
          isCustomImported: true,
        },
      ],
    ];

    const { listCloudCoursesWithStatus } = await import("../src/lib/serverFirestoreRest");
    const first = await listCloudCoursesWithStatus({ fresh: true });
    expect(first.complete).toBe(true);
    expect(first.courses.map((c) => c.slug)).toEqual(["alpha-course", "beta-course"]);

    mockAdmin.throwOnPage = 0;
    const second = await listCloudCoursesWithStatus({ fresh: true });
    expect(second.complete).toBe(false);
    expect(second.courses.map((c) => c.slug)).toEqual(["alpha-course", "beta-course"]);
  });

  it("supports public REST fallback for single course lookup while rejecting deleted/blocked and stripping owner fields", async () => {
    const fetchSpy = vi.fn().mockImplementation(async (input: string | URL) => {
      const url = String(input);
      if (url.includes("/courses/deleted-slug")) {
        return new Response(
          JSON.stringify({
            fields: {
              slug: { stringValue: "deleted-slug" },
              title: { stringValue: "Deleted" },
              status: { stringValue: "deleted" },
            },
          }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({
          fields: {
            slug: { stringValue: "live-slug" },
            title: { stringValue: "Live Uploaded Course" },
            ownerUid: { stringValue: "u1" },
            ownerTokenHash: { stringValue: "h1" },
            thumbnailUrl: { stringValue: "data:image/png;base64,AAAA" },
          },
        }),
        { status: 200 }
      );
    });
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    const { getCloudCourse } = await import("../src/lib/serverFirestoreRest");
    const live = await getCloudCourse("live-slug");
    expect(live?.slug).toBe("live-slug");
    expect(live?.thumbnailUrl).toBe("/api/courses/live-slug/cover");
    expect(live && "ownerUid" in live).toBe(false);
    expect(live && "ownerTokenHash" in live).toBe(false);

    const deleted = await getCloudCourse("deleted-slug");
    expect(deleted).toBeNull();
  });

  it("keeps ExploreClient live-synced with /api/courses and RTDB catalog_live without blanking on empty responses", () => {
    const exploreSrc = fs.readFileSync(
      path.join(WEB_ROOT, "src", "components", "ExploreClient.tsx"),
      "utf8"
    );
    expect(exploreSrc).toContain("subscribeCatalogLive");
    expect(exploreSrc).toContain("/api/courses?fresh=1");
    expect(exploreSrc).toContain("data.courses.length > 0");

    const navbarSrc = fs.readFileSync(
      path.join(WEB_ROOT, "src", "components", "Navbar.tsx"),
      "utf8"
    );
    expect(navbarSrc).toContain("if (list.length > 0)");

    const userSyncSrc = fs.readFileSync(
      path.join(WEB_ROOT, "src", "app", "api", "user-sync", "route.ts"),
      "utf8"
    );
    expect(userSyncSrc).toContain("catalog.complete && catalog.courses.length > 0");
  });
});
