"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowRight,
  Award,
  BookOpen,
  Building2,
  ChevronDown,
  Cloud,
  Compass,
  LayoutDashboard,
  Loader2,
  LogIn,
  LogOut,
  Menu,
  PlayCircle,
  PlusCircle,
  Search,
  UserCheck,
  X,
} from "lucide-react";
import { VeyskillLogo } from "@/components/VeyskillLogo";
import { ExploreMegaMenu } from "@/components/ExploreMegaMenu";
import { dispatchNavigationStart } from "@/components/NavigationProgressBar";
import { useVeyskillAuth } from "@/components/AuthProvider";
import { CURATED_COURSES } from "@/data/courses";
import { getAllAvailableCourses } from "@/lib/storage";
import { useStorageRevision } from "@/lib/useStorage";
import { searchEntireSite } from "@/lib/search";

interface NavbarProps {
  initialQuery?: string;
}

export function Navbar({ initialQuery = "" }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const rev = useStorageRevision();
  const allCourses = useMemo(
    () => (rev >= 0 ? getAllAvailableCourses() : CURATED_COURSES),
    [rev]
  );

  const { user, cloudSyncing, signOut } = useVeyskillAuth();
  const [searchTerm, setSearchTerm] = useState(initialQuery);
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchingNav, setSearchingNav] = useState(false);
  const [exploreOpen, setExploreOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoverOpenedAtRef = useRef<number>(0);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);

  const liveResults = useMemo(
    () => searchEntireSite(searchTerm, allCourses, { courses: 4, lessons: 3, creators: 2, destinations: 2 }),
    [searchTerm, allCourses]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setExploreOpen(false);
        setMobileOpen(false);
        setSearchFocused(false);
        setAccountMenuOpen(false);
      }
      if (
        e.key === "/" &&
        !["INPUT", "TEXTAREA", "SELECT"].includes(
          (document.activeElement?.tagName ?? "").toUpperCase()
        )
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    const onDocClick = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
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
  }, []);

  // Reset button spinner smoothly on path settle cleanly
  useEffect(() => {
    const t = setTimeout(() => setSearchingNav(false), 0);
    return () => clearTimeout(t);
  }, [pathname, initialQuery]);

  const openExploreMenu = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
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
  };

  const navigateTo = (href: string) => {
    dispatchNavigationStart();
    setSearchingNav(true);
    setExploreOpen(false);
    setSearchFocused(false);
    setMobileOpen(false);
    router.push(href);
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const q = searchTerm.trim();
    if (liveResults.looksLikeYoutubeUrl) {
      navigateTo(`/create?url=${encodeURIComponent(q)}`);
      return;
    }
    navigateTo(q ? `/explore?q=${encodeURIComponent(q)}` : "/explore");
  };

  const showLiveDropdown = searchFocused && searchTerm.trim().length > 0;
  const hasAnyHit =
    liveResults.looksLikeYoutubeUrl ||
    liveResults.courses.length > 0 ||
    liveResults.lessons.length > 0 ||
    liveResults.creators.length > 0 ||
    liveResults.destinations.length > 0;

  return (
    <header
      onMouseLeave={scheduleCloseExploreMenu}
      className="no-print sticky top-0 z-40 w-full bg-white/95 backdrop-blur-md border-b border-slate-200/80"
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

            {/* Minimal Apple/Google Typographic Header Links */}
            <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-6 pl-2">
              <div onMouseEnter={openExploreMenu}>
                <button
                  type="button"
                  aria-expanded={exploreOpen}
                  aria-haspopup="true"
                  onClick={() => {
                    if (Date.now() - hoverOpenedAtRef.current < 500) {
                      setExploreOpen(true);
                      return;
                    }
                    setExploreOpen((prev) => !prev);
                  }}
                  className={`inline-flex items-center gap-1 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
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
                onClick={() => setExploreOpen(false)}
                className={`relative py-1.5 text-sm font-medium transition-colors ${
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
            </nav>
          </div>

          {/* Right/Center: Refined Apple/Google Spotlight Search + Mobile Toggle */}
          <div className="flex-1 flex items-center justify-end gap-3 min-w-0">
            <div ref={searchBoxRef} className="hidden md:block w-full max-w-lg relative">
              <form
                onSubmit={handleSearchSubmit}
                className="flex items-center relative"
                role="search"
              >
                <Search
                  className="w-4 h-4 text-slate-400 pointer-events-none absolute left-3.5"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchTerm}
                  onFocus={() => {
                    setSearchFocused(true);
                    setExploreOpen(false);
                  }}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setSearchFocused(true);
                  }}
                  placeholder="Search courses, creators, or paste YouTube URL..."
                  aria-label="Search entire Veyskill platform"
                  className="w-full h-10 pl-10 pr-16 rounded-full border border-slate-200/90 bg-slate-50/90 text-sm text-[#0B1220] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#4F46E5]/60 focus:ring-4 focus:ring-indigo-500/10 transition-all"
                />
                {!searchTerm && (
                  <kbd
                    aria-hidden="true"
                    className="pointer-events-none absolute right-10 px-1.5 py-0.5 rounded border border-slate-200 bg-white text-[10px] font-mono-code text-slate-400"
                  >
                    /
                  </kbd>
                )}
                <button
                  type="submit"
                  disabled={searchingNav}
                  aria-label="Search entire site"
                  className="btn-press absolute right-1.5 h-7 w-7 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white inline-flex items-center justify-center cursor-pointer"
                >
                  {searchingNav ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
              </form>

            {/* Live Instant Search Overlay */}
            {showLiveDropdown && (
              <div
                role="listbox"
                aria-label="Instant search matches"
                className="absolute left-0 right-0 top-12 rounded-2xl bg-white border border-slate-200 shadow-[0_24px_48px_-12px_rgba(11,18,32,0.16)] overflow-hidden z-50 max-h-[75vh] overflow-y-auto"
              >
                {liveResults.looksLikeYoutubeUrl && (
                  <button
                    type="button"
                    onClick={() => navigateTo(`/create?url=${encodeURIComponent(searchTerm.trim())}`)}
                    className="w-full text-left px-4 py-3 bg-indigo-50/70 hover:bg-indigo-100/70 border-b border-indigo-100 flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PlusCircle className="w-4 h-4 text-[#4F46E5] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#4F46E5]">
                          YouTube Link Detected → Convert Into Structured Course
                        </p>
                        <p className="text-xs text-slate-600 truncate">{searchTerm}</p>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#4F46E5] shrink-0" />
                  </button>
                )}

                {liveResults.courses.length > 0 && (
                  <div className="p-2">
                    <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Courses
                    </p>
                    {liveResults.courses.map((hit) => (
                      <button
                        key={hit.course.slug}
                        type="button"
                        onClick={() => navigateTo(`/courses/${hit.course.slug}`)}
                        className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-slate-50 flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <BookOpen className="w-4 h-4 text-[#4F46E5] shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-semibold text-[#0B1220] truncate">
                              {hit.course.title}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">{hit.matchHint}</p>
                          </div>
                        </div>
                        <span className="text-[11px] font-semibold text-slate-400 shrink-0">
                          {hit.course.durationHours}h
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {liveResults.lessons.length > 0 && (
                  <div className="p-2 border-t border-slate-100">
                    <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Lessons &amp; Video Chapters
                    </p>
                    {liveResults.lessons.map((hit) => (
                      <button
                        key={`${hit.courseSlug}-${hit.lessonId}`}
                        type="button"
                        onClick={() =>
                          navigateTo(`/learn/${hit.courseSlug}?lesson=${encodeURIComponent(hit.lessonId)}`)
                        }
                        className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-slate-50 flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <PlayCircle className="w-4 h-4 text-[#0D9488] shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-semibold text-[#0B1220] truncate">
                              {hit.lessonTitle}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">{hit.matchHint}</p>
                          </div>
                        </div>
                        <span className="text-[11px] font-semibold text-[#0D9488] shrink-0">
                          Play
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {liveResults.creators.length > 0 && (
                  <div className="p-2 border-t border-slate-100">
                    <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      YouTube Educators
                    </p>
                    {liveResults.creators.map((cr) => (
                      <button
                        key={cr.name}
                        type="button"
                        onClick={() => navigateTo(cr.href)}
                        className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                      >
                        <UserCheck className="w-4 h-4 text-slate-600 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-semibold text-[#0B1220] truncate">
                            {cr.name}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">{cr.specialty}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {liveResults.destinations.length > 0 && (
                  <div className="p-2 border-t border-slate-100">
                    <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Platform Shortcuts
                    </p>
                    {liveResults.destinations.map((d) => (
                      <button
                        key={d.href + d.title}
                        type="button"
                        onClick={() => navigateTo(d.href)}
                        className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                      >
                        <Compass className="w-4 h-4 text-[#4F46E5] shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-semibold text-[#0B1220] truncate">
                            {d.title}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">{d.subtitle}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {!hasAnyHit && (
                  <div className="p-4 text-center text-xs text-slate-500">
                    No instant matches for &quot;{searchTerm}&quot; — press Enter to search full
                    catalog or open Create Course.
                  </div>
                )}

                <div className="border-t border-slate-100 bg-slate-50/80 px-4 py-2.5 flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => navigateTo(`/explore?q=${encodeURIComponent(searchTerm.trim())}`)}
                    className="font-semibold text-[#4F46E5] hover:underline cursor-pointer"
                  >
                    See all results for &quot;{searchTerm.trim()}&quot; →
                  </button>
                  <span className="text-slate-400 font-mono-code">Esc to close</span>
                </div>
              </div>
            )}
            </div>

            <div className="hidden lg:flex items-center relative shrink-0" ref={accountMenuRef}>
              {user ? (
                <>
                  <button
                    type="button"
                    data-testid="nav-account-button"
                    onClick={() => setAccountMenuOpen((prev) => !prev)}
                    aria-expanded={accountMenuOpen}
                    aria-label="Open account menu"
                    className="inline-flex items-center gap-2 py-1 px-1.5 text-sm font-semibold text-[#0B1220] hover:text-[#4F46E5] transition-colors cursor-pointer"
                  >
                    <span className="w-7 h-7 rounded-full bg-indigo-50 text-[#4F46E5] flex items-center justify-center text-xs font-bold overflow-hidden">
                      {user.photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={user.photoUrl}
                          alt={user.displayName}
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        user.displayName.slice(0, 1).toUpperCase()
                      )}
                    </span>
                    <span className="max-w-[110px] truncate">{user.displayName}</span>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  </button>

                  {accountMenuOpen && (
                    <div className="absolute right-0 top-[calc(100%+10px)] w-64 rounded-2xl border border-slate-200 bg-white shadow-[0_24px_60px_-20px_rgba(11,18,32,0.22)] overflow-hidden z-50">
                      <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70">
                        <p className="text-xs font-bold text-[#0B1220] truncate">
                          {user.displayName}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
                        <p className="mt-1.5 inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#0D9488]">
                          <Cloud className="w-3 h-3" />
                          {cloudSyncing ? "Syncing Firestore..." : "Cloud Sync Active"}
                        </p>
                      </div>
                      <div className="p-1.5 space-y-0.5 text-xs font-semibold">
                        <button
                          type="button"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            navigateTo("/account");
                          }}
                          className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-50 flex items-center gap-2 text-[#0B1220] cursor-pointer"
                        >
                          <LayoutDashboard className="w-3.5 h-3.5 text-[#4F46E5]" />
                          My Learning Hub
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            navigateTo("/certificates");
                          }}
                          className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-50 flex items-center gap-2 text-[#0B1220] cursor-pointer"
                        >
                          <Award className="w-3.5 h-3.5 text-[#4F46E5]" />
                          Credential Vault
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            navigateTo("/business");
                          }}
                          className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-50 flex items-center gap-2 text-[#0B1220] cursor-pointer"
                        >
                          <Building2 className="w-3.5 h-3.5 text-[#0D9488]" />
                          Teams & Onboarding
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            setAccountMenuOpen(false);
                            await signOut();
                          }}
                          className="w-full text-left px-3 py-2 rounded-xl hover:bg-rose-50 flex items-center gap-2 text-rose-600 cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          Sign out
                        </button>
                      </div>
                    </div>
                  )}
                </>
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
              onClick={() => setMobileOpen((prev) => !prev)}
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

        {/* Mobile Menu */}
        {mobileOpen && (
          <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-3">
            <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search courses, creators, chapters..."
                aria-label="Search Veyskill courses"
                className="flex-1 h-10 px-3.5 rounded-full border border-slate-200 text-sm focus:outline-none focus:border-[#4F46E5]"
              />
              <button
                type="submit"
                className="btn-press h-10 px-4 rounded-full bg-[#0B1220] text-white text-sm font-semibold"
              >
                Search
              </button>
            </form>
            <div className="grid grid-cols-1 gap-1.5 text-sm font-semibold">
              <Link
                href="/explore"
                onClick={() => setMobileOpen(false)}
                className="px-3.5 py-2.5 rounded-lg text-[#0B1220] hover:bg-slate-100"
              >
                Explore All Courses
              </Link>
              <Link
                href="/create"
                onClick={() => setMobileOpen(false)}
                className="px-3.5 py-2.5 rounded-lg text-[#4F46E5] hover:bg-indigo-50"
              >
                Create Course (Playlist / Video)
              </Link>
              {user ? (
                <>
                  <Link
                    href="/account"
                    onClick={() => setMobileOpen(false)}
                    className="px-3.5 py-2.5 rounded-lg text-[#0B1220] hover:bg-slate-100"
                  >
                    My Learning Hub ({user.displayName})
                  </Link>
                  <button
                    type="button"
                    onClick={async () => {
                      setMobileOpen(false);
                      await signOut();
                    }}
                    className="w-full text-left px-3.5 py-2.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    Sign out
                  </button>
                </>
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
