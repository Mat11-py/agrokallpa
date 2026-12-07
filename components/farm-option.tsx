"use client";

import type { ReactNode } from "react";

type Props = {
  selected: boolean;
  onSelect: () => void;
  children: ReactNode;
  className?: string;
  "aria-label"?: string;
};

/** Tarjeta seleccionable con hover / foco / check (fase 1 segunda revisión). */
export function FarmOption({ selected, onSelect, children, className = "", ...rest }: Props) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={`farm-option relative text-left ${selected ? "is-selected" : ""} ${className}`}
      {...rest}
    >
      {selected ? (
        <span className="farm-option-check" aria-hidden>
          ✓
        </span>
      ) : null}
      {children}
    </button>
  );
}
