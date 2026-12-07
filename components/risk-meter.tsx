"use client";

import type { Level } from "@/lib/types";

const OFFSET: Record<Level, number> = {
  verde: 188,
  amarillo: 94,
  rojo: 8,
};

export function RiskMeter({ level, label }: { level: Level; label: string }) {
  const color = level === "verde" ? "#1E8E3E" : level === "amarillo" ? "#F2B600" : "#D93025";
  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 120 70" className="h-16 w-28" aria-hidden="true">
        <path d="M10 60 A50 50 0 0 1 110 60" fill="none" stroke="#ECE6D8" strokeWidth="10" strokeLinecap="round" />
        <path
          className="meter-arc"
          d="M10 60 A50 50 0 0 1 110 60"
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray="157"
          strokeDashoffset={OFFSET[level]}
        />
      </svg>
      <p className="text-xs font-extrabold text-ink-soft">{label}</p>
    </div>
  );
}
