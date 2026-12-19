"use client";

import { CreatorAvatar } from "@/components/CreatorAvatar";
import type { CreatorBadge } from "@/lib/types";

const ACCENT_PALETTE = ["#4F46E5", "#0D9488", "#0B1220", "#2563EB", "#059669", "#D97706"];

interface CreatorAvatarStackProps {
  creators: CreatorBadge[];
  sizeClass?: string;
  maxVisible?: number;
}

export function CreatorAvatarStack({
  creators,
  sizeClass = "h-5 w-5 text-[9px]",
  maxVisible = 6,
}: CreatorAvatarStackProps) {
  if (creators.length === 0) return null;

  if (creators.length === 1) {
    const only = creators[0];
    return (
      <CreatorAvatar
        name={only.name}
        avatarUrl={only.avatarUrl}
        accentColor={ACCENT_PALETTE[0]}
        sizeClass={sizeClass}
      />
    );
  }

  const visible = creators.slice(0, maxVisible);
  return (
    <div
      className="flex items-center -space-x-2 shrink-0"
      aria-label={`Creators: ${creators.map((c) => c.name).join(", ")}`}
    >
      {visible.map((creator, idx) => (
        <span
          key={creator.name}
          title={creator.name}
          style={{ zIndex: visible.length - idx }}
          className="rounded-full ring-2 ring-white bg-white inline-flex shrink-0"
        >
          <CreatorAvatar
            name={creator.name}
            avatarUrl={creator.avatarUrl}
            accentColor={ACCENT_PALETTE[idx % ACCENT_PALETTE.length]}
            sizeClass={sizeClass}
          />
        </span>
      ))}
    </div>
  );
}
