"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowRight,
  Building2,
  ChevronDown,
  Clock,
  Compass,
  CornerDownLeft,
  Flame,
  GraduationCap,
  Landmark,
  Link2,
  Loader2,
  LogIn,
  LogOut,
  Menu,
  PlayCircle,
  PlusCircle,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { VeyskillLogo } from "@/components/VeyskillLogo";
import { ExploreMegaMenu } from "@/components/ExploreMegaMenu";
import { InstitutionsMegaMenu } from "@/components/InstitutionsMegaMenu";
import { dispatchNavigationStart } from "@/components/NavigationProgressBar";
import { VeyskillSearchLensIcon } from "@/components/VeyskillIcons";
import { SearchHighlight } from "@/components/SearchHighlight";
import { CreatorAvatar } from "@/components/CreatorAvatar";
import { CreatorAvatarStack } from "@/components/CreatorAvatarStack";
import { useVeyskillAuth } from "@/lib/authContext";
import { triggerCompanionEvent } from "@/lib/activity";
import { CURATED_COURSES } from "@/data/courses";
import { resolveCourseCreators } from "@/data/creators";
import { getAllAvailableCourses } from "@/lib/storage";
import { useStorageRevision } from "@/lib/useStorage";
import {
  clearRecentSearches,
  getRecentSearches,
  isYoutubeSearchInput,
  POPULAR_SEARCH_TOPICS,
  removeRecentSearch,
  saveRecentSearch,
  searchEntireSite,
} from "@/lib/search";
import type { Course } from "@/lib/types";

type SearchScope = "all" | "courses" | "lessons" | "creators";

interface SpotlightNavItem {
  id: string;
  href: string;
  saveTerm?: string;
}

// Module-level cache so cloud course index loads once per browser session
let cachedCloudCourses: Course[] | null = null;
let cloudCoursesPromise: Promise<Course[]> | null = null;

function loadCloudCoursesOnce(): Promise<Course[]> {
  if (cachedCloudCourses) return Promise.resolve(cachedCloudCourses);
  if (!cloudCoursesPromise) {
    cloudCoursesPromise = fetch("/api/courses")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; courses?: Course[] } | null) => {
        const list = Array.isArray(data?.courses) ? data.courses : [];
        cachedCloudCourses = list;
        return list;
      })
      .catch(() => {
        cloudCoursesPromise = null;
        return [];
      });
  }
  return cloudCoursesPromise;
}

interface NavbarProps {
  initialQuery?: string;
}

export function Navbar({ initialQuery = "" }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const rev = useStorageRevision();
  const [cloudCourses, setCloudCourses] = useState<Course[]>(() => cachedCloudCourses ?? []);

  const allCourses = useMemo(() => {
    const localAndCurated = rev >= 0 ? getAllAvailableCourses() : CURATED_COURSES;
    const bySlug = new Map<string, Course>();
    for (const c of [...localAndCurated, ...cloudCourses]) {
      if (c?.slug && !bySlug.has(c.slug)) {
        bySlug.set(c.slug, c);
      }
    }
    return Array.from(bySlug.values());
  }, [rev, cloudCourses]);

  const { user, streakState, activeAffiliations, signOut } = useVeyskillAuth();
  const [scrolled, setScrolled] = useState(false);
  const [searchTerm, setSearchTerm] = useState(initialQuery);
  const [searchFocused, setSearchFocused] = useState(false);
  const [scope, setScope] = useState<SearchScope>("all");
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [isMac, setIsMac] = useState(false);
  const [searchingNav, setSearchingNav] = useState(false);
  const [exploreOpen, setExploreOpen] = useState(false);
  const [institutionsOpen, setInstitutionsOpen] = useState(false);
  const [activeAffIdx, setActiveAffIdx] = useState(0);
  const [affHoverOpen, setAffHoverOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const instCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const affCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoverOpenedAtRef = useRef<number>(0);
  const instHoverOpenedAtRef = useRef<number>(0);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);

  const ensureCloudIndex = useCallback(() => {
    if (cachedCloudCourses) {
      if (cloudCourses.length !== cachedCloudCourses.length) {
        setCloudCourses(cachedCloudCourses);
      }
      return;
    }
    void loadCloudCoursesOnce().then((list) => {
      if (list.length > 0) setCloudCourses(list);
    });
  }, [cloudCourses.length]);

  const trimmedQuery = searchTerm.trim();
  const isYtUrl = useMemo(() => isYoutubeSearchInput(trimmedQuery), [trimmedQuery]);

  const liveResults = useMemo(
    () =>
      searchEntireSite(searchTerm, allCourses, {
        courses: scope === "courses" ? 7 : 4,
        lessons: scope === "lessons" ? 7 : 3,
        creators: scope === "creators" ? 6 : 3,
        destinations: 2,
      }),
    [searchTerm, allCourses, scope]
  );

  // Compute flat ordered list of visible keyboard-navigable rows
  const visibleCourses = useMemo(
    () => (scope === "all" || scope === "courses" ? liveResults.courses : []),
    [liveResults.courses, scope]
  );
  const visibleLessons = useMemo(
    () => (scope === "all" || scope === "lessons" ? liveResults.lessons : []),
    [liveResults.lessons, scope]
  );
  const visibleCreators = useMemo(
    () => (scope === "all" || scope === "creators" ? liveResults.creators : []),
    [liveResults.creators, scope]
  );
  const visibleDestinations = useMemo(
    () => (scope === "all" ? liveResults.destinations : []),
    [liveResults.destinations, scope]
  );

  const navItems = useMemo<SpotlightNavItem[]>(() => {
    if (!trimmedQuery) return [];
    const items: SpotlightNavItem[] = [];
    if (liveResults.looksLikeYoutubeUrl) {
      items.push({
        id: "spot-yt",
        href: `/create?url=${encodeURIComponent(trimmedQuery)}`,
      });
    }
    for (const hit of visibleCourses) {
      items.push({
        id: `spot-c-${hit.course.slug}`,
        href: `/courses/${hit.course.slug}`,
        saveTerm: trimmedQuery,
      });
    }
    for (const hit of visibleLessons) {
      items.push({
        id: `spot-l-${hit.courseSlug}-${hit.lessonId}`,
        href: `/learn/${hit.courseSlug}?lesson=${encodeURIComponent(hit.lessonId)}`,
        saveTerm: trimmedQuery,
      });
    }
    for (const cr of visibleCreators) {
      items.push({
        id: `spot-cr-${cr.name}`,
        href: cr.href,
        saveTerm: trimmedQuery,
      });
    }
    for (const d of visibleDestinations) {
      items.push({
        id: `spot-d-${d.href}`,
        href: d.href,
      });
    }
    return items;
  }, [
    trimmedQuery,
    liveResults.looksLikeYoutubeUrl,
    visibleCourses,
    visibleLessons,
    visibleCreators,
    visibleDestinations,
  ]);

  useEffect(() => {
    const t = setTimeout(() => {
      setIsMac(/Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || ""));
      setRecentSearches(getRecentSearches());
    }, 0);
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      clearTimeout(t);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setExploreOpen(false);
        setInstitutionsOpen(false);
        setAffHoverOpen(false);
        setMobileOpen(false);
        setSearchFocused(false);
        setAccountMenuOpen(false);
        setActiveIndex(-1);
        searchInputRef.current?.blur();
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setExploreOpen(false);
        ensureCloudIndex();
        setRecentSearches(getRecentSearches());
        searchInputRef.current?.focus();
        setSearchFocused(true);
      }
      if (
        e.key === "/" &&
        !["INPUT", "TEXTAREA", "SELECT"].includes(
          (document.activeElement?.tagName ?? "").toUpperCase()
        )
      ) {
        e.preventDefault();
        ensureCloudIndex();
        setRecentSearches(getRecentSearches());
        searchInputRef.current?.focus();
        setSearchFocused(true);
      }
    };
    const onDocClick = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
        setActiveIndex(-1);
      }
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onDocClick);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onDocClick);
    };
  }, [ensureCloudIndex]);

  useEffect(() => {
    const t = setTimeout(() => setSearchingNav(false), 0);
    return () => clearTimeout(t);
  }, [pathname, initialQuery]);

  // Keep active keyboard row scrolled into view
  useEffect(() => {
    if (activeIndex < 0 || !dropdownRef.current) return;
    const target = navItems[activeIndex];
    if (!target) return;
    const el = dropdownRef.current.querySelector(`[data-spot-id="${CSS.escape(target.id)}"]`);
    if (el && "scrollIntoView" in el) {
      (el as HTMLElement).scrollIntoView({ block: "nearest" });
    }
  }, [activeIndex, navItems]);

  const openExploreMenu = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (instCloseTimerRef.current) {
      clearTimeout(instCloseTimerRef.current);
      instCloseTimerRef.current = null;
    }
    setInstitutionsOpen(false);
    setExploreOpen((prev) => {
      if (!prev) hoverOpenedAtRef.current = Date.now();
      return true;
    });
    setSearchFocused(false);
  };

  const scheduleCloseExploreMenu = () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      setExploreOpen(false);
    }, 150);
    if (instCloseTimerRef.current) clearTimeout(instCloseTimerRef.current);
    instCloseTimerRef.current = setTimeout(() => {
      setInstitutionsOpen(false);
    }, 150);
  };

  const openInstitutionsMenu = () => {
    if (instCloseTimerRef.current) {
      clearTimeout(instCloseTimerRef.current);
      instCloseTimerRef.current = null;
    }
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setExploreOpen(false);
    setSearchFocused(false);
    setInstitutionsOpen((prev) => {
      if (!prev) instHoverOpenedAtRef.current = Date.now();
      return true;
    });
  };

  const openAffHover = () => {
    if (affCloseTimerRef.current) {
      clearTimeout(affCloseTimerRef.current);
      affCloseTimerRef.current = null;
    }
    setAffHoverOpen(true);
  };

  const scheduleCloseAffHover = () => {
    if (affCloseTimerRef.current) clearTimeout(affCloseTimerRef.current);
    affCloseTimerRef.current = setTimeout(() => {
      setAffHoverOpen(false);
    }, 150);
  };

  const activeAff =
    activeAffiliations[Math.min(activeAffIdx, Math.max(0, activeAffiliations.length - 1))] ??
    null;

  const handleHeaderSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      setAccountMenuOpen(false);
      setMobileOpen(false);
      await signOut();
    } finally {
      setSigningOut(false);
    }
  };

  const navigateTo = (href: string, saveTerm?: string) => {
    if (saveTerm) {
      setRecentSearches(saveRecentSearch(saveTerm));
    }
    dispatchNavigationStart();
    setSearchingNav(true);
    setExploreOpen(false);
    setSearchFocused(false);
    setActiveIndex(-1);
    setMobileOpen(false);
    router.push(href);
  };

  const triggerNavBuddy = (
    key: "nav-explore" | "nav-create" | "nav-dashboard" | "nav-search",
    action: "celebrate" | "create" | "thumbsup" | "search",
    msg: string
  ) => {
    triggerCompanionEvent(action, msg, { onceKey: key });
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    triggerNavBuddy(
      "nav-search",
      "search",
      "Tell me what you want to master—let us find it together."
    );
    if (activeIndex >= 0 && navItems[activeIndex]) {
      const target = navItems[activeIndex];
      navigateTo(target.href, target.saveTerm);
      return;
    }
    const q = searchTerm.trim();
    if (isYoutubeSearchInput(q)) {
      navigateTo(`/create?url=${encodeURIComponent(q)}`);
      return;
    }
    if (q) {
      navigateTo(`/explore?q=${encodeURIComponent(q)}`, q);
    } else {
      navigateTo("/explore");
    }
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!searchFocused || navItems.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % navItems.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? navItems.length - 1 : prev - 1));
    }
  };

  const showLiveDropdown = searchFocused;
  const hasAnyHit =
    liveResults.looksLikeYoutubeUrl ||
    visibleCourses.length > 0 ||
    visibleLessons.length > 0 ||
    visibleCreators.length > 0 ||
    visibleDestinations.length > 0;

  const activeNavId = activeIndex >= 0 ? navItems[activeIndex]?.id : undefined;

  const mobileQuickHits = useMemo(
    () =>
      trimmedQuery
        ? searchEntireSite(trimmedQuery, allCourses, {
            courses: 4,
            lessons: 2,
            creators: 2,
            destinations: 1,
          })
        : null,
    [trimmedQuery, allCourses]
  );

  const scopeTabs: { id: SearchScope; label: string; count: number }[] = [
    {
      id: "all",
      label: "All",
      count:
        liveResults.totalCounts.courses +
        liveResults.totalCounts.lessons +
        liveResults.totalCounts.creators,
    },
    { id: "courses", label: "Courses", count: liveResults.totalCounts.courses },
    { id: "lessons", label: "Lessons", count: liveResults.totalCounts.lessons },
    { id: "creators", label: "Creators", count: liveResults.totalCounts.creators },
  ];

  const getIndexForId = (id: string) => navItems.findIndex((item) => item.id === id);

  return (
    <header
      onMouseLeave={scheduleCloseExploreMenu}
      className={`no-print sticky top-0 z-40 w-full backdrop-blur-xl border-b transition-[background-color,border-color,box-shadow] duration-200 ease-(--ease-out) ${
        scrolled
          ? "bg-white/90 border-slate-200/85 shadow-[0_1px_16px_-6px_rgba(11,18,32,0.08)]"
          : "bg-white/82 border-slate-200/55"
      }`}
    >
      <div className="relative">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3 sm:gap-5">
          {/* Left: Brand + Explore Dropdown + Create Course */}
          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            <Link
              href="/"
              onClick={() => setExploreOpen(false)}
              className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] rounded-lg py-1"
              aria-label="Veyskill Home"
            >
              <VeyskillLogo size="md" />
            </Link>

            <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-5 pl-2">
              <div onMouseEnter={openExploreMenu}>
                <button
                  type="button"
                  aria-expanded={exploreOpen}
                  aria-haspopup="true"
                  onClick={() => {
                    triggerNavBuddy(
                      "nav-explore",
                      "celebrate",
                      "Exploring something new? I love watching your curiosity."
                    );
                    if (Date.now() - hoverOpenedAtRef.current < 500) {
                      setExploreOpen(true);
                      return;
                    }
                    setExploreOpen((prev) => !prev);
                  }}
                  className={`inline-flex items-center gap-1 py-1.5 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    exploreOpen || pathname === "/explore"
                      ? "text-[#4F46E5]"
                      : "text-slate-600 hover:text-[#0B1220]"
                  }`}
                >
                  <span>Explore</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-150 ${
                      exploreOpen ? "rotate-180 text-[#4F46E5]" : "text-slate-400"
                    }`}
                    aria-hidden="true"
                  />
                </button>
              </div>

              <Link
                href="/create"
                onClick={() => {
                  setExploreOpen(false);
                  triggerCompanionEvent("kiss", undefined, { force: true });
                }}
                className={`relative py-1.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  pathname === "/create"
                    ? "text-[#4F46E5] font-semibold"
                    : "text-slate-600 hover:text-[#0B1220]"
                }`}
              >
                <span>Create Course</span>
                {pathname === "/create" && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-[#4F46E5]"
                  />
                )}
              </Link>

              <Link
                href="/dashboard"
                data-testid="nav-dashboard-link"
                onClick={() => {
                  setExploreOpen(false);
                  dispatchNavigationStart();
                  triggerNavBuddy(
                    "nav-dashboard",
                    "thumbsup",
                    "Checking your streak? You should be really proud of yourself."
                  );
                }}
                className={`relative py-1.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  pathname === "/dashboard"
                    ? "text-[#4F46E5] font-semibold"
                    : "text-slate-600 hover:text-[#0B1220]"
                }`}
              >
                <span>Dashboard</span>
                {pathname === "/dashboard" && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-[#4F46E5]"
                  />
                )}
              </Link>

              <div onMouseEnter={openInstitutionsMenu}>
                <button
                  type="button"
                  data-testid="nav-institutions-trigger"
                  aria-expanded={institutionsOpen}
                  aria-haspopup="menu"
                  onClick={() => {
                    setExploreOpen(false);
                    if (Date.now() - instHoverOpenedAtRef.current < 500) {
                      setInstitutionsOpen(true);
                      return;
                    }
                    setInstitutionsOpen((prev) => !prev);
                  }}
                  className={`inline-flex items-center gap-1 py-1.5 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    institutionsOpen ||
                    pathname.startsWith("/institutions") ||
                    pathname.startsWith("/institution/") ||
                    pathname.startsWith("/university/")
                      ? "text-[#4F46E5]"
                      : "text-slate-600 hover:text-[#0B1220]"
                  }`}
                >
                  <span>Institutions</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-150 ${
                      institutionsOpen ? "rotate-180 text-[#4F46E5]" : "text-slate-400"
                    }`}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </nav>
          </div>

          {/* Right/Center: Precision Smart Spotlight Search + Account + Mobile Toggle */}
          <div className="flex-1 flex items-center justify-end gap-3 min-w-0">
            <div ref={searchBoxRef} className="hidden md:block w-full max-w-[280px] lg:max-w-[310px] xl:max-w-[420px] relative">
              <form
                onSubmit={handleSearchSubmit}
                role="search"
                className={`group flex items-center h-10 rounded-full border transition-[background-color,border-color,box-shadow] duration-150 ease-(--ease-out) ${
                  searchFocused
                    ? "bg-white border-[#4F46E5]/55 shadow-[0_0_0_4px_rgba(79,70,229,0.09),0_8px_22px_-12px_rgba(11,18,32,0.18)]"
                    : "bg-[#F5F7FB] hover:bg-[#EFF2F8] border-slate-200/90 hover:border-slate-300/90"
                }`}
              >
                {/* Branded Search Lens Icon / YouTube Link Indicator */}
                <span
                  aria-hidden="true"
                  className="pl-3.5 pr-2 inline-flex items-center justify-center shrink-0"
                >
                  {isYtUrl ? (
                    <Link2 className="w-[18px] h-[18px] text-[#4F46E5]" />
                  ) : (
                    <VeyskillSearchLensIcon
                      className="w-[18px] h-[18px]"
                      active={searchFocused || trimmedQuery.length > 0}
                    />
                  )}
                </span>

                <input
                  ref={searchInputRef}
                  type="text"
                  role="combobox"
                  aria-expanded={showLiveDropdown}
                  aria-controls="veyskill-spotlight-results"
                  aria-activedescendant={activeNavId}
                  aria-autocomplete="list"
                  value={searchTerm}
                  onFocus={() => {
                    ensureCloudIndex();
                    setRecentSearches(getRecentSearches());
                    setSearchFocused(true);
                    setExploreOpen(false);
                    triggerNavBuddy(
                      "nav-search",
                      "search",
                      "Tell me what you want to master—let us find it together."
                    );
                  }}
                  onChange={(e) => {
                    ensureCloudIndex();
                    setSearchTerm(e.target.value);
                    setScope("all");
                    setActiveIndex(-1);
                    setSearchFocused(true);
                  }}
                  onKeyDown={handleInputKeyDown}
                  placeholder="Search courses, creators, or URL..."
                  aria-label="Search entire Veyskill platform"
                  className="flex-1 min-w-0 h-full bg-transparent text-[13.5px] text-[#0B1220] placeholder:text-slate-400 focus:outline-none pr-2"
                />

                {/* Right controls: clear / shortcut / submit pill */}
                <div className="flex items-center gap-1.5 pr-1.5 shrink-0">
                  {trimmedQuery ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchTerm("");
                        setScope("all");
                        setActiveIndex(-1);
                        searchInputRef.current?.focus();
                      }}
                      aria-label="Clear search"
                      className="h-6 w-6 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 inline-flex items-center justify-center transition-[background-color,color] duration-150 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  ) : (
                    <kbd
                      aria-hidden="true"
                      className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border border-slate-200/90 bg-white text-[10px] font-mono-code font-medium text-slate-400 shadow-[0_1px_0_rgba(15,23,42,0.04)]"
                    >
                      {isMac ? "⌘K" : "Ctrl K"}
                    </kbd>
                  )}

                  <button
                    type="submit"
                    disabled={searchingNav}
                    aria-label={isYtUrl ? "Import YouTube URL" : "Search entire site"}
                    className={`h-7 px-2.5 rounded-full inline-flex items-center justify-center gap-1 text-[11px] font-semibold text-white transition-[background-color,transform] duration-150 ease-(--ease-out) active:scale-[0.95] cursor-pointer ${
                      isYtUrl || searchFocused || trimmedQuery
                        ? "bg-linear-to-b from-[#6366F1] to-[#4338CA] hover:from-[#5B52F0] hover:to-[#3730A3] shadow-[0_4px_12px_-4px_rgba(67,56,202,0.55)]"
                        : "bg-[#0B1220] hover:bg-[#4F46E5]"
                    }`}
                  >
                    {searchingNav ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </form>

              {/* Smart Spotlight Dropdown */}
              {showLiveDropdown && (
                <div
                  ref={dropdownRef}
                  id="veyskill-spotlight-results"
                  role="listbox"
                  aria-label="Instant search results"
                  data-testid="spotlight-search-dropdown"
                  className="animate-menu-in absolute left-0 right-0 top-[46px] rounded-2xl bg-white border border-slate-200/90 shadow-[0_28px_60px_-14px_rgba(11,18,32,0.2)] overflow-hidden z-50 max-h-[76vh] flex flex-col"
                >
                  {!trimmedQuery ? (
                    /* Empty Focus State: Recent Searches + Popular Topics + Quick Actions */
                    <div className="p-3.5 space-y-4 overflow-y-auto">
                      {recentSearches.length > 0 && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between px-1">
                            <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                              Recent Searches
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                clearRecentSearches();
                                setRecentSearches([]);
                              }}
                              className="text-[11px] font-medium text-slate-400 hover:text-slate-700 cursor-pointer"
                            >
                              Clear
                            </button>
                          </div>
                          <div className="space-y-0.5">
                            {recentSearches.map((term) => (
                              <div
                                key={term}
                                className="group flex items-center justify-between rounded-xl hover:bg-slate-50 px-2 py-1.5"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSearchTerm(term);
                                    setScope("all");
                                    setActiveIndex(-1);
                                    searchInputRef.current?.focus();
                                  }}
                                  className="flex-1 min-w-0 flex items-center gap-2.5 text-left text-xs sm:text-[13px] font-medium text-[#0B1220] cursor-pointer"
                                >
                                  <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                                  <span className="truncate">{term}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setRecentSearches(removeRecentSearch(term))}
                                  aria-label={`Remove ${term} from recent searches`}
                                  className="h-5 w-5 rounded-md text-slate-300 hover:text-slate-600 hover:bg-slate-200/60 inline-flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 cursor-pointer"
                                >
                                  <X className="w-3 h-3" aria-hidden="true" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="space-y-2">
                        <p className="px-1 text-[10.5px] font-bold uppercase tracking-wider text-slate-400 inline-flex items-center gap-1.5">
                          <Sparkles className="w-3 h-3 text-[#4F46E5]" aria-hidden="true" />
                          <span>Popular Topics</span>
                        </p>
                        <div className="flex flex-wrap gap-1.5 px-1">
                          {POPULAR_SEARCH_TOPICS.map((topic) => (
                            <button
                              key={topic}
                              type="button"
                              onClick={() => {
                                setSearchTerm(topic);
                                setScope("all");
                                setActiveIndex(-1);
                                searchInputRef.current?.focus();
                              }}
                              className="px-3 py-1.5 rounded-full border border-slate-200/90 bg-[#F8FAFC] hover:bg-indigo-50/70 hover:border-[#4F46E5]/40 hover:text-[#4F46E5] text-xs font-semibold text-slate-700 transition-[background-color,border-color,color] duration-150 cursor-pointer"
                            >
                              {topic}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-100 space-y-1">
                        <button
                          type="button"
                          onClick={() => navigateTo("/create")}
                          className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-indigo-50/60 flex items-center justify-between gap-2.5 cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="h-7 w-7 rounded-lg bg-indigo-50 text-[#4F46E5] inline-flex items-center justify-center shrink-0">
                              <PlusCircle className="w-4 h-4" aria-hidden="true" />
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#0B1220]">
                                Paste any YouTube link to build a course
                              </p>
                              <p className="text-[11px] text-slate-500 truncate">
                                Playlists, long lectures, or multi-creator batches
                              </p>
                            </div>
                          </div>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => navigateTo("/explore")}
                          className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-slate-50 flex items-center justify-between gap-2.5 cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="h-7 w-7 rounded-lg bg-slate-100 text-slate-600 inline-flex items-center justify-center shrink-0">
                              <Compass className="w-4 h-4" aria-hidden="true" />
                            </span>
                            <span className="text-xs font-semibold text-[#0B1220]">
                              Browse all structured courses ({allCourses.length})
                            </span>
                          </div>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* Active Search Results */
                    <>
                      {/* Filter Scope Strip (hidden for direct YouTube URL imports) */}
                      {!liveResults.looksLikeYoutubeUrl && (
                        <div className="px-3 pt-2.5 pb-2 border-b border-slate-100 flex items-center gap-1 overflow-x-auto">
                          {scopeTabs.map((tab) => {
                            const active = scope === tab.id;
                            return (
                              <button
                                key={tab.id}
                                type="button"
                                onClick={() => {
                                  setScope(tab.id);
                                  setActiveIndex(-1);
                                }}
                                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-[background-color,color] duration-150 ${
                                  active
                                    ? "bg-[#0B1220] text-white"
                                    : "text-slate-600 hover:bg-slate-100 hover:text-[#0B1220]"
                                }`}
                              >
                                <span>{tab.label}</span>
                                <span
                                  className={`text-[10px] font-mono-code ${
                                    active ? "text-white/75" : "text-slate-400"
                                  }`}
                                >
                                  {tab.count}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      <div className="overflow-y-auto flex-1">
                        {/* Typo Correction Hint */}
                        {liveResults.didYouMean && (
                          <div className="px-3.5 py-2 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between gap-2 text-xs">
                            <span className="text-slate-500">
                              Showing closest matches for{" "}
                              <button
                                type="button"
                                onClick={() => {
                                  setSearchTerm(liveResults.didYouMean!);
                                  setActiveIndex(-1);
                                  searchInputRef.current?.focus();
                                }}
                                className="font-semibold text-[#4F46E5] hover:underline cursor-pointer"
                              >
                                {liveResults.didYouMean}
                              </button>
                            </span>
                          </div>
                        )}

                        {/* YouTube Link Fast Action */}
                        {liveResults.looksLikeYoutubeUrl && (() => {
                          const idx = getIndexForId("spot-yt");
                          const selected = idx === activeIndex;
                          return (
                            <button
                              type="button"
                              role="option"
                              aria-selected={selected}
                              data-spot-id="spot-yt"
                              onMouseEnter={() => setActiveIndex(idx)}
                              onClick={() => navigateTo(`/create?url=${encodeURIComponent(trimmedQuery)}`)}
                              className={`w-full text-left px-4 py-3 border-b border-indigo-100 flex items-center justify-between gap-3 cursor-pointer ${
                                selected ? "bg-indigo-100/80" : "bg-indigo-50/70 hover:bg-indigo-100/70"
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="h-8 w-8 rounded-lg bg-white border border-indigo-200 text-[#4F46E5] inline-flex items-center justify-center shrink-0">
                                  <PlusCircle className="w-4 h-4" aria-hidden="true" />
                                </span>
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-[#4F46E5]">
                                    YouTube Link Detected → Convert Into Structured Course
                                  </p>
                                  <p className="text-[11px] text-slate-600 truncate">{trimmedQuery}</p>
                                </div>
                              </div>
                              <ArrowRight className="w-4 h-4 text-[#4F46E5] shrink-0" aria-hidden="true" />
                            </button>
                          );
                        })()}

                        {/* Courses */}
                        {visibleCourses.length > 0 && (
                          <div className="p-2">
                            <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Courses
                            </p>
                            {visibleCourses.map((hit) => {
                              const rowId = `spot-c-${hit.course.slug}`;
                              const idx = getIndexForId(rowId);
                              const selected = idx === activeIndex;
                              const rowCreators = resolveCourseCreators(hit.course);
                              return (
                                <button
                                  key={hit.course.slug}
                                  type="button"
                                  role="option"
                                  aria-selected={selected}
                                  data-spot-id={rowId}
                                  onMouseEnter={() => setActiveIndex(idx)}
                                  onClick={() => navigateTo(`/courses/${hit.course.slug}`, trimmedQuery)}
                                  className={`w-full text-left px-2.5 py-2 rounded-xl flex items-center justify-between gap-3 cursor-pointer ${
                                    selected ? "bg-indigo-50/85" : "hover:bg-slate-50"
                                  }`}
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={hit.course.thumbnailUrl}
                                      alt=""
                                      loading="eager"
                                      decoding="async"
                                      className="w-14 aspect-video rounded-lg object-cover bg-slate-100 border border-slate-200/70 shrink-0"
                                    />
                                    <div className="min-w-0 space-y-0.5">
                                      <p className="text-xs sm:text-[13px] font-semibold text-[#0B1220] truncate">
                                        <SearchHighlight text={hit.course.title} query={trimmedQuery} />
                                      </p>
                                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500 min-w-0">
                                        <CreatorAvatarStack
                                          creators={rowCreators}
                                          sizeClass="h-4 w-4 text-[7px]"
                                          maxVisible={3}
                                        />
                                        <span className="truncate">{hit.matchHint}</span>
                                      </div>
                                    </div>
                                  </div>
                                  <span className="text-[11px] font-mono-code font-medium text-slate-400 shrink-0">
                                    {hit.course.durationHours}h
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* Lessons & Chapters */}
                        {visibleLessons.length > 0 && (
                          <div className="p-2 border-t border-slate-100">
                            <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Lessons &amp; Chapters
                            </p>
                            {visibleLessons.map((hit) => {
                              const rowId = `spot-l-${hit.courseSlug}-${hit.lessonId}`;
                              const idx = getIndexForId(rowId);
                              const selected = idx === activeIndex;
                              return (
                                <button
                                  key={`${hit.courseSlug}-${hit.lessonId}`}
                                  type="button"
                                  role="option"
                                  aria-selected={selected}
                                  data-spot-id={rowId}
                                  onMouseEnter={() => setActiveIndex(idx)}
                                  onClick={() =>
                                    navigateTo(
                                      `/learn/${hit.courseSlug}?lesson=${encodeURIComponent(hit.lessonId)}`,
                                      trimmedQuery
                                    )
                                  }
                                  className={`w-full text-left px-2.5 py-2 rounded-xl flex items-center justify-between gap-3 cursor-pointer ${
                                    selected ? "bg-indigo-50/85" : "hover:bg-slate-50"
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span className="h-7 w-7 rounded-lg bg-teal-50 text-[#0D9488] inline-flex items-center justify-center shrink-0">
                                      <PlayCircle className="w-4 h-4" aria-hidden="true" />
                                    </span>
                                    <div className="min-w-0">
                                      <p className="text-xs sm:text-[13px] font-semibold text-[#0B1220] truncate">
                                        <SearchHighlight text={hit.lessonTitle} query={trimmedQuery} />
                                      </p>
                                      <p className="text-[11px] text-slate-500 truncate">{hit.matchHint}</p>
                                    </div>
                                  </div>
                                  <span className="text-[10.5px] font-mono-code font-semibold text-[#0D9488] shrink-0">
                                    {hit.timeLabel || "Play"}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* Educators */}
                        {visibleCreators.length > 0 && (
                          <div className="p-2 border-t border-slate-100">
                            <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              YouTube Educators
                            </p>
                            {visibleCreators.map((cr) => {
                              const rowId = `spot-cr-${cr.name}`;
                              const idx = getIndexForId(rowId);
                              const selected = idx === activeIndex;
                              return (
                                <button
                                  key={cr.name}
                                  type="button"
                                  role="option"
                                  aria-selected={selected}
                                  data-spot-id={rowId}
                                  onMouseEnter={() => setActiveIndex(idx)}
                                  onClick={() => navigateTo(cr.href, cr.name)}
                                  className={`w-full text-left px-2.5 py-2 rounded-xl flex items-center justify-between gap-3 cursor-pointer ${
                                    selected ? "bg-indigo-50/85" : "hover:bg-slate-50"
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <CreatorAvatar
                                      name={cr.name}
                                      avatarUrl={cr.avatarUrl}
                                      accentColor="#4F46E5"
                                      sizeClass="h-7 w-7 text-[10px]"
                                    />
                                    <div className="min-w-0">
                                      <p className="text-xs sm:text-[13px] font-semibold text-[#0B1220] truncate">
                                        <SearchHighlight text={cr.name} query={trimmedQuery} />
                                      </p>
                                      <p className="text-[11px] text-slate-500 truncate">{cr.specialty}</p>
                                    </div>
                                  </div>
                                  {cr.courseCount > 0 && (
                                    <span className="text-[11px] font-medium text-slate-400 shrink-0">
                                      {cr.courseCount} {cr.courseCount === 1 ? "course" : "courses"}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* Platform Shortcuts */}
                        {visibleDestinations.length > 0 && (
                          <div className="p-2 border-t border-slate-100">
                            <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Shortcuts
                            </p>
                            {visibleDestinations.map((d) => {
                              const rowId = `spot-d-${d.href}`;
                              const idx = getIndexForId(rowId);
                              const selected = idx === activeIndex;
                              return (
                                <button
                                  key={d.href + d.title}
                                  type="button"
                                  role="option"
                                  aria-selected={selected}
                                  data-spot-id={rowId}
                                  onMouseEnter={() => setActiveIndex(idx)}
                                  onClick={() => navigateTo(d.href)}
                                  className={`w-full text-left px-2.5 py-2 rounded-xl flex items-center gap-2.5 cursor-pointer ${
                                    selected ? "bg-indigo-50/85" : "hover:bg-slate-50"
                                  }`}
                                >
                                  <span className="h-7 w-7 rounded-lg bg-slate-100 text-[#4F46E5] inline-flex items-center justify-center shrink-0">
                                    <Compass className="w-4 h-4" aria-hidden="true" />
                                  </span>
                                  <div className="min-w-0">
                                    <p className="text-xs sm:text-[13px] font-semibold text-[#0B1220] truncate">
                                      {d.title}
                                    </p>
                                    <p className="text-[11px] text-slate-500 truncate">{d.subtitle}</p>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {!hasAnyHit && (
                          <div className="p-6 text-center space-y-2.5">
                            <p className="text-xs font-semibold text-[#0B1220]">
                              No matches for &quot;{trimmedQuery}&quot;
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Try a broader keyword or paste a YouTube course URL into Create Course.
                            </p>
                            <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                              {POPULAR_SEARCH_TOPICS.slice(0, 4).map((topic) => (
                                <button
                                  key={topic}
                                  type="button"
                                  onClick={() => {
                                    setSearchTerm(topic);
                                    setScope("all");
                                    searchInputRef.current?.focus();
                                  }}
                                  className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-indigo-50 text-[11px] font-semibold text-slate-600 hover:text-[#4F46E5] cursor-pointer"
                                >
                                  {topic}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Footer with key hints */}
                      <div className="border-t border-slate-100 bg-[#FAFBFD] px-3.5 py-2 flex items-center justify-between gap-2 text-[11px]">
                        {liveResults.looksLikeYoutubeUrl ? (
                          <button
                            type="button"
                            onClick={() =>
                              navigateTo(`/create?url=${encodeURIComponent(trimmedQuery)}`)
                            }
                            className="font-semibold text-[#4F46E5] hover:underline truncate cursor-pointer"
                          >
                            Press Enter to open in Course Studio →
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              navigateTo(
                                `/explore?q=${encodeURIComponent(trimmedQuery)}`,
                                trimmedQuery
                              )
                            }
                            className="font-semibold text-[#4F46E5] hover:underline truncate cursor-pointer"
                          >
                            See all results for &quot;{trimmedQuery}&quot; →
                          </button>
                        )}
                        <div className="hidden sm:flex items-center gap-2 text-slate-400 font-mono-code shrink-0">
                          <span className="inline-flex items-center gap-0.5">
                            <kbd className="px-1 rounded border border-slate-200 bg-white text-[10px]">↑↓</kbd>
                          </span>
                          <span className="inline-flex items-center gap-0.5">
                            <kbd className="px-1 rounded border border-slate-200 bg-white text-[10px]">
                              <CornerDownLeft className="w-2.5 h-2.5 inline" aria-hidden="true" />
                            </kbd>
                          </span>
                          <span>Esc</span>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="hidden lg:flex items-center relative shrink-0">
              {user ? (
                <div
                  ref={accountMenuRef}
                  className="relative flex items-center gap-2 shrink-0"
                  data-testid="nav-account-cluster"
                >
                  {activeAff && (
                    <div
                      className="relative"
                      onMouseEnter={openAffHover}
                      onMouseLeave={scheduleCloseAffHover}
                    >
                      <button
                        type="button"
                        data-testid="nav-institution-pill"
                        aria-expanded={affHoverOpen}
                        onFocus={openAffHover}
                        onBlur={scheduleCloseAffHover}
                        onClick={() => router.push(activeAff.dashboardHref)}
                        className="btn-press h-9 px-2.5 rounded-full border border-indigo-200/90 bg-indigo-50/75 hover:bg-indigo-100/80 text-[#3730A3] inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer max-w-[140px] xl:max-w-[180px]"
                      >
                        <Building2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{activeAff.name}</span>
                      </button>

                      {affHoverOpen && (
                        <div
                          role="dialog"
                          aria-label="Active institution cohort details"
                          data-testid="nav-institution-hover-popover"
                          className="animate-menu-in origin-top-right absolute right-0 top-12 w-72 rounded-2xl bg-white border border-slate-200 shadow-[0_24px_60px_-14px_rgba(11,18,32,0.24)] p-4 z-[60] space-y-3"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-[#4F46E5] text-[10px] font-bold uppercase tracking-wider">
                                {activeAff.type}
                              </span>
                              <span className="text-[10.5px] font-semibold text-slate-500 capitalize">
                                {activeAff.role}
                              </span>
                            </div>
                            <p className="text-sm font-bold text-[#0B1220] leading-snug">
                              {activeAff.name}
                            </p>
                            {activeAff.parentUniversityName && (
                              <p className="text-[11px] text-slate-500">
                                Under {activeAff.parentUniversityName}
                              </p>
                            )}
                          </div>

                          {activeAff.courses.length > 0 && (
                            <div className="space-y-2 pt-2 border-t border-slate-100">
                              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                Assigned Courses ({activeAff.courses.length})
                              </p>
                              {activeAff.courses.slice(0, 3).map((c) => (
                                <Link
                                  key={c.slug}
                                  href={`/learn/${c.slug}`}
                                  onClick={() => setAffHoverOpen(false)}
                                  className="block space-y-1 group"
                                >
                                  <div className="flex items-center justify-between gap-2 text-[11px]">
                                    <span className="font-semibold text-[#0B1220] group-hover:text-[#4F46E5] truncate">
                                      {c.title}
                                    </span>
                                    <span className="font-mono-code font-bold text-slate-500 shrink-0">
                                      {c.totalLessons > 0
                                        ? `${c.completedLessons}/${c.totalLessons}`
                                        : `${c.percentComplete}%`}
                                    </span>
                                  </div>
                                  <div className="h-1 rounded-full bg-slate-100 overflow-hidden">
                                    <div
                                      className="h-full bg-[#4F46E5] rounded-full"
                                      style={{ width: `${c.percentComplete}%` }}
                                    />
                                  </div>
                                </Link>
                              ))}
                            </div>
                          )}

                          {activeAffiliations.length > 1 && (
                            <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
                              {activeAffiliations.map((item, idx) => (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setActiveAffIdx(idx);
                                  }}
                                  className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold border cursor-pointer truncate max-w-[120px] ${
                                    item.id === activeAff.id
                                      ? "bg-[#0B1220] border-[#0B1220] text-white"
                                      : "bg-slate-50 border-slate-200 text-slate-600"
                                  }`}
                                >
                                  {item.name}
                                </button>
                              ))}
                            </div>
                          )}

                          <Link
                            href={activeAff.dashboardHref}
                            onClick={() => setAffHoverOpen(false)}
                            className="inline-flex items-center gap-1 text-xs font-bold text-[#4F46E5] hover:underline pt-1"
                          >
                            <span>Open Institution Dashboard</span>
                            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                          </Link>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Non-clickable live streak status indicator */}
                  <div
                    role="status"
                    data-testid="nav-streak-badge"
                    title={`${streakState?.currentDays ?? 0}-day study streak`}
                    aria-label={`${streakState?.currentDays ?? 0}-day live study streak`}
                    className={`h-9 px-2.5 rounded-full border inline-flex items-center gap-1 text-xs font-bold tabular-nums select-none ${
                      (streakState?.currentDays ?? 0) > 0
                        ? "bg-orange-50/90 border-orange-200/80 text-orange-700"
                        : "bg-[#F8FAFC] border-slate-200/85 text-slate-600"
                    }`}
                  >
                    <Flame
                      className={`w-3.5 h-3.5 ${
                        (streakState?.currentDays ?? 0) > 0
                          ? "fill-orange-500 text-orange-500"
                          : "text-slate-400"
                      }`}
                      aria-hidden="true"
                    />
                    <span>{streakState?.currentDays ?? 0}</span>
                  </div>

                  {/* Profile photo opens a minimal popover with ONLY Sign out */}
                  <button
                    type="button"
                    data-testid="nav-account-button"
                    aria-haspopup="menu"
                    aria-expanded={accountMenuOpen}
                    aria-label="Account menu"
                    onClick={() => {
                      setExploreOpen(false);
                      setSearchFocused(false);
                      setAccountMenuOpen((prev) => !prev);
                    }}
                    className={`btn-press w-9 h-9 rounded-full overflow-hidden flex items-center justify-center text-xs font-bold transition-[box-shadow,transform] duration-150 shrink-0 cursor-pointer ${
                      accountMenuOpen
                        ? "bg-indigo-50 text-[#4F46E5] ring-2 ring-[#4F46E5]"
                        : "bg-indigo-50 text-[#4F46E5] ring-1 ring-slate-200/90 hover:ring-[#4F46E5]/60"
                    }`}
                  >
                    {user.photoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={user.photoUrl}
                        alt="Account profile"
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      (user.displayName || user.email || "L").slice(0, 1).toUpperCase()
                    )}
                  </button>

                  {accountMenuOpen && (
                    <div
                      role="menu"
                      aria-label="Account options"
                      data-testid="nav-account-popover"
                      className="animate-menu-in origin-top-right absolute right-0 top-12 w-36 rounded-xl bg-white border border-slate-200/95 shadow-[0_18px_38px_-14px_rgba(11,18,32,0.22)] p-1.5 z-50"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        disabled={signingOut}
                        data-testid="nav-signout-button"
                        onClick={() => void handleHeaderSignOut()}
                        className="w-full px-3 py-2 rounded-lg text-left text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer transition-colors"
                      >
                        <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{signingOut ? "Signing out..." : "Sign out"}</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <Link
                  href="/login"
                  data-testid="nav-signin-button"
                  onClick={() => dispatchNavigationStart()}
                  className="inline-flex items-center gap-1.5 py-1.5 text-sm font-semibold text-slate-600 hover:text-[#4F46E5] transition-colors whitespace-nowrap"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Sign in</span>
                </Link>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setMobileOpen((prev) => {
                  const next = !prev;
                  if (next) ensureCloudIndex();
                  return next;
                });
              }}
              aria-expanded={mobileOpen}
              aria-label="Toggle navigation menu"
              className="lg:hidden inline-flex items-center justify-center h-10 w-10 rounded-full border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Hover Mega-Menu (Desktop) */}
        <div onMouseEnter={openExploreMenu}>
          <ExploreMegaMenu open={exploreOpen} onClose={() => setExploreOpen(false)} />
        </div>
        <div onMouseEnter={openInstitutionsMenu}>
          <InstitutionsMegaMenu
            open={institutionsOpen}
            onClose={() => setInstitutionsOpen(false)}
          />
        </div>

        {/* Mobile Menu with Upgraded Search */}
        {mobileOpen && (
          <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-3">
            <form
              onSubmit={handleSearchSubmit}
              className="flex items-center h-11 rounded-full border border-slate-200 bg-[#F5F7FB] focus-within:bg-white focus-within:border-[#4F46E5]/60 focus-within:shadow-[0_0_0_3px_rgba(79,70,229,0.09)] px-1.5 transition-[background-color,border-color,box-shadow] duration-150"
            >
              <span className="pl-2 pr-2 inline-flex items-center shrink-0" aria-hidden="true">
                {isYtUrl ? (
                  <Link2 className="w-[18px] h-[18px] text-[#4F46E5]" />
                ) : (
                  <VeyskillSearchLensIcon className="w-[18px] h-[18px]" active={trimmedQuery.length > 0} />
                )}
              </span>
              <input
                ref={mobileSearchInputRef}
                type="text"
                value={searchTerm}
                onFocus={() => {
                  ensureCloudIndex();
                  triggerNavBuddy(
                    "nav-search",
                    "search",
                    "Tell me what you want to master—let us find it together."
                  );
                }}
                onChange={(e) => {
                  ensureCloudIndex();
                  setSearchTerm(e.target.value);
                }}
                placeholder="Search courses, creators, or YouTube URL..."
                aria-label="Search Veyskill courses"
                className="flex-1 min-w-0 h-full bg-transparent text-sm text-[#0B1220] placeholder:text-slate-400 focus:outline-none"
              />
              {trimmedQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm("");
                    mobileSearchInputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="h-7 w-7 rounded-full text-slate-400 hover:text-slate-700 inline-flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="submit"
                className="h-8 px-3.5 rounded-full bg-[#0B1220] text-white text-xs font-semibold shrink-0"
              >
                {isYtUrl ? "Import" : "Go"}
              </button>
            </form>

            {mobileQuickHits && (mobileQuickHits.looksLikeYoutubeUrl || mobileQuickHits.courses.length > 0) && (
              <div className="rounded-2xl border border-slate-200 bg-[#FAFBFD] p-2 space-y-1">
                {mobileQuickHits.looksLikeYoutubeUrl && (
                  <button
                    type="button"
                    onClick={() => navigateTo(`/create?url=${encodeURIComponent(trimmedQuery)}`)}
                    className="w-full text-left px-2.5 py-2 rounded-xl bg-indigo-50 text-[#4F46E5] text-xs font-semibold flex items-center justify-between"
                  >
                    <span>Convert YouTube URL into Course</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
                {mobileQuickHits.courses.map((hit) => (
                  <button
                    key={hit.course.slug}
                    type="button"
                    onClick={() => navigateTo(`/courses/${hit.course.slug}`, trimmedQuery)}
                    className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-white flex items-center gap-2.5"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={hit.course.thumbnailUrl}
                      alt=""
                      className="w-11 aspect-video rounded object-cover bg-slate-100 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#0B1220] truncate">
                        {hit.course.title}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">{hit.matchHint}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 gap-1.5 text-sm font-semibold">
              <Link
                href="/explore"
                onClick={() => {
                  setMobileOpen(false);
                  triggerNavBuddy(
                    "nav-explore",
                    "celebrate",
                    "Exploring something new? I love watching your curiosity."
                  );
                }}
                className="px-3.5 py-2.5 rounded-lg text-[#0B1220] hover:bg-slate-100"
              >
                Explore All Courses
              </Link>
              <Link
                href="/create"
                onClick={() => {
                  setMobileOpen(false);
                  triggerCompanionEvent("kiss", undefined, { force: true });
                }}
                className="px-3.5 py-2.5 rounded-lg text-[#4F46E5] hover:bg-indigo-50"
              >
                Create Course (Playlist / Video)
              </Link>
              <Link
                href="/dashboard"
                data-testid="mobile-dashboard-link"
                onClick={() => {
                  setMobileOpen(false);
                  triggerNavBuddy(
                    "nav-dashboard",
                    "thumbsup",
                    "Checking your streak? You should be really proud of yourself."
                  );
                }}
                className={`px-3.5 py-2.5 rounded-lg flex items-center justify-between ${
                  pathname === "/dashboard"
                    ? "bg-orange-50 text-orange-700"
                    : "text-[#0B1220] hover:bg-slate-100"
                }`}
              >
                <span>Dashboard &amp; Streak Tracker</span>
                <Flame className="w-4 h-4 text-orange-500" aria-hidden="true" />
              </Link>

              <div className="pt-2 mt-1 border-t border-slate-100 space-y-1">
                <p className="px-3.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                  For Institutions
                </p>
                <Link
                  href="/institutions/onboarding?type=college"
                  onClick={() => setMobileOpen(false)}
                  className="px-3.5 py-2 rounded-lg text-[#0B1220] hover:bg-slate-100 flex items-center gap-2 text-xs"
                >
                  <GraduationCap className="w-4 h-4 text-[#4F46E5]" />
                  <span>Colleges (1–3 Courses)</span>
                </Link>
                <Link
                  href="/institutions/onboarding?type=university"
                  onClick={() => setMobileOpen(false)}
                  className="px-3.5 py-2 rounded-lg text-[#0B1220] hover:bg-slate-100 flex items-center gap-2 text-xs"
                >
                  <Landmark className="w-4 h-4 text-[#4F46E5]" />
                  <span>Universities (Multi-College)</span>
                </Link>
                <Link
                  href="/institutions/onboarding?type=coaching"
                  onClick={() => setMobileOpen(false)}
                  className="px-3.5 py-2 rounded-lg text-[#0B1220] hover:bg-slate-100 flex items-center gap-2 text-xs"
                >
                  <Users className="w-4 h-4 text-[#4F46E5]" />
                  <span>Coaching Institutes</span>
                </Link>
              </div>
              {user ? (
                <div className="px-3.5 py-2.5 rounded-xl bg-slate-50/80 border border-slate-200/75 flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2.5 min-w-0">
                    <span className="w-7 h-7 rounded-full bg-indigo-50 text-[#4F46E5] flex items-center justify-center text-xs font-bold overflow-hidden ring-1 ring-slate-200 shrink-0">
                      {user.photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={user.photoUrl}
                          alt="Account profile"
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        (user.displayName || user.email || "L").slice(0, 1).toUpperCase()
                      )}
                    </span>
                    <div
                      role="status"
                      aria-label={`${streakState?.currentDays ?? 0}-day live study streak`}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold tabular-nums border select-none ${
                        (streakState?.currentDays ?? 0) > 0
                          ? "bg-orange-50 border-orange-200/80 text-orange-700"
                          : "bg-white border-slate-200 text-slate-600"
                      }`}
                    >
                      <Flame
                        className={`w-3.5 h-3.5 ${
                          (streakState?.currentDays ?? 0) > 0
                            ? "fill-orange-500 text-orange-500"
                            : "text-slate-400"
                        }`}
                        aria-hidden="true"
                      />
                      {streakState?.currentDays ?? 0}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={signingOut}
                    onClick={() => void handleHeaderSignOut()}
                    className="px-3 py-1.5 rounded-full text-xs font-semibold text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{signingOut ? "..." : "Sign out"}</span>
                  </button>
                </div>
              ) : (
                <>
                  <Link
                    href="/login"
                    onClick={() => setMobileOpen(false)}
                    className="px-3.5 py-2.5 rounded-lg text-[#0B1220] hover:bg-slate-100"
                  >
                    Sign in
                  </Link>
                  <Link
                    href="/signup"
                    onClick={() => setMobileOpen(false)}
                    className="px-3.5 py-2.5 rounded-lg text-[#4F46E5] hover:bg-indigo-50"
                  >
                    Create Account
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
