"use client";

import { useEffect, useId, useRef, useState } from "react";
import { GLOSSARY, type GlossaryTerm } from "@/lib/glossary";

type Props = {
  term: GlossaryTerm;
  label?: string;
  className?: string;
};

export function HelpTip({ term, label, className }: Props) {
  const text = GLOSSARY[term];
  const tipId = useId();
  const rootRef = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [coarse, setCoarse] = useState(false);

  useEffect(() => {
    setCoarse(window.matchMedia("(pointer: coarse)").matches);
  }, []);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    function onPointer(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  return (
    <span ref={rootRef} className={`relative inline-flex align-middle ${className ?? ""}`}>
      <button
        type="button"
        className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-ink-soft/40 text-[10px] font-extrabold leading-none text-ink-soft hover:border-brand-green-900 hover:text-brand-green-900"
        aria-label={label || "Más información"}
        aria-describedby={open ? tipId : undefined}
        onMouseEnter={() => {
          if (!coarse) setOpen(true);
        }}
        onMouseLeave={() => {
          if (!coarse) setOpen(false);
        }}
        onFocus={() => {
          if (!coarse) setOpen(true);
        }}
        onBlur={() => {
          if (!coarse) setOpen(false);
        }}
        onClick={() => {
          if (coarse) setOpen((v) => !v);
        }}
      >
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden="true">
          <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <path d="M8 7.2v4M8 5.2h.01" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>
      {open ? (
        <span
          id={tipId}
          role="tooltip"
          className="help-tip-bubble absolute bottom-[calc(100%+8px)] left-1/2 z-40 w-max max-w-[260px] -translate-x-1/2 rounded-lg bg-[#14301B] px-3 py-2 text-left text-sm leading-snug text-white shadow-lg"
        >
          {text}
          <span
            className="absolute left-1/2 top-full h-0 w-0 -translate-x-1/2 border-x-[6px] border-t-[6px] border-x-transparent border-t-[#14301B]"
            aria-hidden="true"
          />
        </span>
      ) : null}
    </span>
  );
}
