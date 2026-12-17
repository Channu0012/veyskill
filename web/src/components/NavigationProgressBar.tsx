"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

export function dispatchNavigationStart(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("veyskill:nav-start"));
  }
}

export function NavigationProgressBar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams.toString()}`;

  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);
  const trickleRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const hideRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const startBar = () => {
    if (trickleRef.current) clearInterval(trickleRef.current);
    if (hideRef.current) clearTimeout(hideRef.current);
    setVisible(true);
    setProgress(22);

    trickleRef.current = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 90) return prev;
        const step = prev < 50 ? 9 : prev < 75 ? 4 : 1.5;
        return Math.min(90, prev + step);
      });
    }, 180);
  };

  useEffect(() => {
    const onNavEvent = () => startBar();

    const onDocumentClick = (ev: MouseEvent) => {
      if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey) {
        return;
      }
      const target = ev.target as HTMLElement | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.target === "_blank" || anchor.hasAttribute("download")) return;

      const rawHref = anchor.getAttribute("href") ?? "";
      if (
        !rawHref ||
        rawHref.startsWith("#") ||
        rawHref.startsWith("mailto:") ||
        rawHref.startsWith("tel:")
      ) {
        return;
      }

      try {
        const dest = new URL(anchor.href, window.location.origin);
        if (dest.origin !== window.location.origin) return;
        const currentFull = `${window.location.pathname}${window.location.search}`;
        const nextFull = `${dest.pathname}${dest.search}`;
        if (currentFull !== nextFull) {
          startBar();
        }
      } catch {
        // Ignore invalid href
      }
    };

    window.addEventListener("veyskill:nav-start", onNavEvent);
    document.addEventListener("click", onDocumentClick, true);
    return () => {
      window.removeEventListener("veyskill:nav-start", onNavEvent);
      document.removeEventListener("click", onDocumentClick, true);
    };
  }, []);

  // Finish loading bar smoothly whenever route settles
  useEffect(() => {
    const finishTimer = setTimeout(() => {
      if (trickleRef.current) {
        clearInterval(trickleRef.current);
        trickleRef.current = null;
      }
      setProgress(100);
      hideRef.current = setTimeout(() => {
        setVisible(false);
        setProgress(0);
      }, 220);
    }, 30);

    return () => {
      clearTimeout(finishTimer);
    };
  }, [routeKey]);

  if (!visible) return null;

  return (
    <div
      role="progressbar"
      aria-label="Page loading progress"
      aria-valuenow={Math.round(progress)}
      aria-valuemin={0}
      aria-valuemax={100}
      className="no-print fixed top-0 left-0 right-0 z-50 h-[3px] bg-transparent pointer-events-none"
    >
      <div
        className="h-full bg-gradient-to-r from-[#4F46E5] via-[#3B82F6] to-[#0EA597] shadow-[0_0_10px_rgba(79,70,229,0.45)] transition-[width,opacity] duration-200 ease-out"
        style={{
          width: `${progress}%`,
          opacity: progress >= 100 ? 0.4 : 1,
        }}
      />
    </div>
  );
}
