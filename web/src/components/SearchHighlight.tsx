"use client";

import { getHighlightParts } from "@/lib/search";

interface SearchHighlightProps {
  text: string;
  query: string;
}

export function SearchHighlight({ text, query }: SearchHighlightProps) {
  const parts = getHighlightParts(text, query);
  if (parts.length <= 1 && !parts[0]?.highlight) {
    return <>{text}</>;
  }
  return (
    <>
      {parts.map((part, idx) =>
        part.highlight ? (
          <mark
            key={idx}
            className="bg-indigo-100/90 text-[#3730A3] rounded-[3px] px-0.5 font-semibold"
          >
            {part.text}
          </mark>
        ) : (
          <span key={idx}>{part.text}</span>
        )
      )}
    </>
  );
}
