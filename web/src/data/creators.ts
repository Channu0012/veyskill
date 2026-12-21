import type { Course, CreatorBadge, Lesson } from "@/lib/types";

export interface CreatorProfile {
  id: string;
  name: string;
  handleLabel: string;
  channelUrl: string;
  avatarUrl?: string;
  specialty: string;
  bio: string;
  accentColor: string;
  initials: string;
  featuredThumbUrl?: string;
}

export const FEATURED_CREATORS: CreatorProfile[] = [
  {
    id: "karpathy",
    name: "Andrej Karpathy",
    handleLabel: "@AndrejKarpathy",
    channelUrl: "https://www.youtube.com/@AndrejKarpathy",
    avatarUrl:
      "https://yt3.googleusercontent.com/ytc/AIdro_nDvyq2NoPL626bk1IbxQ94SfQsD-B0qgZchghtQNkLWoEz=s900-c-k-c0x00ffffff-no-rj",
    specialty: "Neural Networks, Autograd & GPT Systems",
    bio: "Founding OpenAI member and former Director of AI at Tesla. Known worldwide for first-principles walkthroughs of backpropagation and Transformers built line by line.",
    accentColor: "#4F46E5",
    initials: "AK",
    featuredThumbUrl: "https://i.ytimg.com/vi/kCc8FmEb1nY/hqdefault.jpg",
  },
  {
    id: "3blue1brown",
    name: "Grant Sanderson (3Blue1Brown)",
    handleLabel: "@3blue1brown",
    channelUrl: "https://www.youtube.com/@3blue1brown",
    avatarUrl:
      "https://yt3.googleusercontent.com/ytc/AIdro_nFzZFPLxPZRHcE3SSwzdrbuWqfoWYwLAu0_2iO6blQYAU=s900-c-k-c0x00ffffff-no-rj",
    specialty: "Visual Calculus, Linear Algebra & Deep Learning",
    bio: "Mathematician and visual educator illuminating neural networks, gradient descent, and attention geometry through custom programmatic animation.",
    accentColor: "#0EA597",
    initials: "3B",
    featuredThumbUrl: "https://i.ytimg.com/vi/aircAruvnKk/hqdefault.jpg",
  },
  {
    id: "cs50",
    name: "David J. Malan (Harvard CS50)",
    handleLabel: "@cs50",
    channelUrl: "https://www.youtube.com/@cs50",
    avatarUrl:
      "https://yt3.googleusercontent.com/ytc/AIdro_m7MWMBm4PynPndRMCxUEfNcU9Eufkk5ZkYI5RNjPchQ_c=s900-c-k-c0x00ffffff-no-rj",
    specialty: "Computer Science, C Pointers, Python & SQL",
    bio: "Gordon McKay Professor of the Practice of Computer Science at Harvard University teaching foundational engineering from binary bits to web architectures.",
    accentColor: "#0B1220",
    initials: "DM",
    featuredThumbUrl: "https://i.ytimg.com/vi/8mAITcNt710/hqdefault.jpg",
  },
  {
    id: "nana",
    name: "Nana Janashia (TechWorld with Nana)",
    handleLabel: "@TechWorldwithNana",
    channelUrl: "https://www.youtube.com/@TechWorldwithNana",
    avatarUrl:
      "https://yt3.googleusercontent.com/ZAuMKdMcyV3mhX857oCGWzQAQ4AqZhiDIO76MTC_DqckrujSNg5Mh2AQh6ngWYv7bzfu7TBoj24=s900-c-k-c0x00ffffff-no-rj",
    specialty: "Docker, Kubernetes & Cloud DevOps",
    bio: "DevOps architect and educator translating distributed containers, ingress routing, and production orchestration into clear architectural mental models.",
    accentColor: "#2563EB",
    initials: "NJ",
    featuredThumbUrl: "https://i.ytimg.com/vi/X48VuDVv0do/hqdefault.jpg",
  },
  {
    id: "freecodecamp",
    name: "Beau Carnes & Open Contributors",
    handleLabel: "@freecodecamp",
    channelUrl: "https://www.youtube.com/@freecodecamp",
    avatarUrl:
      "https://yt3.googleusercontent.com/ytc/AIdro_lGRc-05M2OoE1ejQdxeFhyP7OkJg9h4Y-7CK_5je3QqFI=s900-c-k-c0x00ffffff-no-rj",
    specialty: "JavaScript, React, SQL, Data Science & Figma",
    bio: "Open developer education collective collaborating with veteran engineers (Bob Ziroll, William Fiset, Mike Dane, Barton Poulson) to publish full university-length tracks.",
    accentColor: "#059669",
    initials: "BC",
    featuredThumbUrl: "https://i.ytimg.com/vi/bMknfKXIFA8/hqdefault.jpg",
  },
  {
    id: "mosh",
    name: "Mosh Hamedani",
    handleLabel: "@programmingwithmosh",
    channelUrl: "https://www.youtube.com/@programmingwithmosh",
    avatarUrl:
      "https://yt3.googleusercontent.com/HCv0fXFEEcD0HRyF0_qR1K7b7qO3KCzmIoyH1DEJYB94CIUFhIE5i2t2IDIPX97W1-DK4hegww=s900-c-k-c0x00ffffff-no-rj",
    specialty: "Clean Python & Applied Machine Learning",
    bio: "Software engineer with two decades of practical pedagogy breaking down clean coding workflows and tabular Scikit-Learn pipelines cleanly.",
    accentColor: "#4F46E5",
    initials: "MH",
    featuredThumbUrl: "https://i.ytimg.com/vi/7eh4d6sabA0/hqdefault.jpg",
  },
];

function lookupFeaturedAvatar(name: string, channelUrl?: string): CreatorProfile | undefined {
  const clean = name.trim().toLowerCase();
  const handle = (channelUrl ?? "").toLowerCase();
  return FEATURED_CREATORS.find((c) => {
    const cHandle = c.handleLabel.replace("@", "").toLowerCase();
    const cName = c.name.toLowerCase();
    const first = cName.split(" ")[0];
    return (
      (handle && handle.includes(cHandle)) ||
      (clean.length >= 3 && (cName.includes(clean) || clean.includes(cHandle) || (first.length >= 4 && clean.includes(first))))
    );
  });
}

export function resolveCourseCreators(course: Course): CreatorBadge[] {
  const byKey = new Map<string, CreatorBadge>();

  const pushCreator = (name: string, avatarUrl?: string, channelUrl?: string) => {
    const cleanName = name.replace(/\s*\+\s*\d+\s*more$/i, "").trim();
    if (!cleanName) return;
    const key = cleanName.toLowerCase();
    const existing = byKey.get(key);
    const featured = !avatarUrl ? lookupFeaturedAvatar(cleanName, channelUrl) : undefined;
    const resolvedAvatar = avatarUrl || featured?.avatarUrl;
    const resolvedChannel = channelUrl || featured?.channelUrl;
    if (!existing) {
      byKey.set(key, {
        name: cleanName,
        ...(resolvedAvatar ? { avatarUrl: resolvedAvatar } : {}),
        ...(resolvedChannel ? { channelUrl: resolvedChannel } : {}),
      });
    } else if (!existing.avatarUrl && resolvedAvatar) {
      byKey.set(key, {
        ...existing,
        avatarUrl: resolvedAvatar,
        channelUrl: existing.channelUrl || resolvedChannel,
      });
    }
  };

  if (Array.isArray(course.creatorProfiles) && course.creatorProfiles.length > 0) {
    for (const p of course.creatorProfiles) {
      pushCreator(p.name, p.avatarUrl, p.channelUrl);
    }
  }

  for (const mod of course.modules ?? []) {
    for (const lesson of mod.lessons ?? []) {
      if (lesson.authorName) {
        pushCreator(lesson.authorName, lesson.authorAvatarUrl, lesson.authorUrl);
      }
    }
  }

  if (byKey.size === 0 && Array.isArray(course.creatorNames) && course.creatorNames.length > 0) {
    for (const name of course.creatorNames) {
      pushCreator(name);
    }
  }

  if (byKey.size === 0) {
    const raw = (course.instructor || "YouTube Educator").replace(/\s*\+\s*\d+\s*more$/i, "").trim();
    if (raw.includes(",")) {
      for (const part of raw.split(",")) pushCreator(part);
    } else if (/\s+&\s+/.test(raw) && !/open contributors/i.test(raw)) {
      const parts = raw.split(/\s+&\s+/);
      const allKnown = parts.some((p) => Boolean(lookupFeaturedAvatar(p)));
      if (allKnown) {
        for (const part of parts) pushCreator(part);
      } else {
        pushCreator(raw, course.creatorAvatarUrl, course.creatorHandle);
      }
    } else {
      pushCreator(raw, course.creatorAvatarUrl, course.creatorHandle);
    }
  }

  return Array.from(byKey.values());
}

/**
 * Collects every unique YouTube educator across all provided courses
 * (curated + live cloud Firestore courses), prioritizing entries with real profile photos.
 */
export function collectAllCourseCreators(courses: Course[]): CreatorBadge[] {
  const byKey = new Map<string, CreatorBadge>();

  for (const course of courses) {
    const resolved = resolveCourseCreators(course);
    for (const c of resolved) {
      const cleanName = c.name.trim();
      if (!cleanName || /^youtube educator$/i.test(cleanName)) continue;
      // Skip compound titles like "3Blue1Brown & Andrej Karpathy" if individual creators appear
      const key = cleanName.toLowerCase().replace(/\s*\([^)]*\)\s*/g, "").trim();
      const shortName = cleanName.replace(/\s*\([^)]*\)\s*/g, "").trim();
      const existing = byKey.get(key);
      if (!existing) {
        byKey.set(key, {
          name: shortName || cleanName,
          ...(c.avatarUrl ? { avatarUrl: c.avatarUrl } : {}),
          ...(c.channelUrl ? { channelUrl: c.channelUrl } : {}),
        });
      } else if (!existing.avatarUrl && c.avatarUrl) {
        byKey.set(key, {
          ...existing,
          avatarUrl: c.avatarUrl,
          channelUrl: existing.channelUrl || c.channelUrl,
        });
      }
    }
  }

  // Put educators with real profile photos first so the visual marquee always shines
  return Array.from(byKey.values()).sort((a, b) => {
    const imgDiff = Number(Boolean(b.avatarUrl)) - Number(Boolean(a.avatarUrl));
    if (imgDiff !== 0) return imgDiff;
    return a.name.localeCompare(b.name);
  });
}

export function resolveCreatorAttribution(
  course: Course,
  lesson?: Lesson
): CreatorProfile {
  if (lesson?.authorName) {
    const cleanLessonAuthor = lesson.authorName.trim();
    const matchedFeatured = FEATURED_CREATORS.find(
      (c) =>
        cleanLessonAuthor.toLowerCase().includes(c.name.split(" ")[0].toLowerCase()) ||
        (lesson.authorUrl ?? "").toLowerCase().includes(c.handleLabel.replace("@", "").toLowerCase())
    );
    if (matchedFeatured) return matchedFeatured;

    const words = cleanLessonAuthor.split(/\s+/).filter(Boolean);
    const initials =
      words.length >= 2
        ? `${words[0][0]}${words[1][0]}`.toUpperCase()
        : cleanLessonAuthor.slice(0, 2).toUpperCase();

    return {
      id: `creator-${lesson.id}`,
      name: cleanLessonAuthor,
      handleLabel:
        lesson.authorUrl && lesson.authorUrl.includes("@")
          ? `@${lesson.authorUrl.split("@")[1]}`
          : "YouTube Educator",
      channelUrl: lesson.authorUrl || `https://www.youtube.com/watch?v=${lesson.youtubeId}`,
      avatarUrl: lesson.authorAvatarUrl || course.creatorAvatarUrl,
      specialty: course.categoryLabel,
      bio: `Original public video by ${cleanLessonAuthor}, embedded directly from YouTube's official player with full channel attribution.`,
      accentColor: "#0EA597",
      initials,
    };
  }

  const videoId = lesson?.youtubeId ?? course.primaryYoutubeId;
  const lessonTitleLower = (lesson?.title ?? "").toLowerCase();

  if (
    videoId === "aircAruvnKk" ||
    videoId === "IHZwWFHWa-w" ||
    lessonTitleLower.includes("chapter 1") ||
    lessonTitleLower.includes("chapter 2")
  ) {
    return FEATURED_CREATORS[1];
  }
  if (videoId === "VMj-3S1tku0" || videoId === "kCc8FmEb1nY" || videoId === "zjkBMFhNj_g") {
    return FEATURED_CREATORS[0];
  }
  if (videoId === "8mAITcNt710") {
    return FEATURED_CREATORS[2];
  }
  if (videoId === "3c-iBn73dDE" || videoId === "X48VuDVv0do") {
    return FEATURED_CREATORS[3];
  }
  if (videoId === "7eh4d6sabA0") {
    return FEATURED_CREATORS[5];
  }

  const matched = FEATURED_CREATORS.find(
    (c) =>
      course.instructor.toLowerCase().includes(c.name.split(" ")[0].toLowerCase()) ||
      course.creatorHandle.toLowerCase().includes(c.handleLabel.replace("@", "").toLowerCase())
  );

  if (matched) return matched;

  const cleanName = course.instructor || "YouTube Educator";
  const words = cleanName.split(/\s+/).filter(Boolean);
  const initials =
    words.length >= 2
      ? `${words[0][0]}${words[1][0]}`.toUpperCase()
      : cleanName.slice(0, 2).toUpperCase();

  return {
    id: `creator-${course.slug}`,
    name: cleanName,
    handleLabel: course.creatorHandle.includes("@")
      ? `@${course.creatorHandle.split("@")[1]}`
      : "Verified YouTube Educator",
    channelUrl: course.creatorHandle || `https://www.youtube.com/watch?v=${videoId}`,
    avatarUrl: course.creatorAvatarUrl,
    specialty: course.categoryLabel,
    bio: `Original public lecture produced by ${cleanName}. Embedded strictly via YouTube's official iframe broadcast so every view, subscription, and copyright belongs entirely to the creator.`,
    accentColor: "#0EA597",
    initials,
    featuredThumbUrl: course.thumbnailUrl,
  };
}
