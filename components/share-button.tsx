"use client";

import { useEffect, useId, useRef, useState } from "react";
import { shareLinks, shareText, shareUrl } from "@/lib/share";
import type { Level } from "@/lib/types";

type Props = {
  level: Level;
  districtId: string;
  districtName: string;
  cropId: string;
  cropName: string;
  phrase: string;
  /** Icono solo (fila de acciones) o con etiqueta corta en celular. */
  variant?: "icon" | "chip" | "row";
  className?: string;
};

function ShareIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <path d="M8.6 13.5 15.4 17.5M15.4 6.5 8.6 10.5" />
    </svg>
  );
}

export function ShareButton({
  level,
  districtId,
  districtName,
  cropId,
  cropName,
  phrase,
  variant = "icon",
  className = "",
}: Props) {
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const url = shareUrl(districtId, cropId);
  const text = shareText({ level, districtName, cropName, phrase });
  const links = shareLinks(url, text);

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function onShare() {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "AgroKallpa", text, url });
        return;
      } catch {
        /* cancelado o no soportado: menú propio */
      }
    }
    setOpen((v) => !v);
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const btnClass =
    variant === "row"
      ? "flex min-h-11 w-full flex-col items-center justify-center gap-0.5 rounded-xl border border-card-border px-2 py-2 text-brand-green-900 sm:w-auto sm:flex-row sm:gap-2 sm:px-3"
      : variant === "chip"
        ? "inline-flex min-h-9 items-center gap-1.5 rounded-full border border-card-border px-3 text-xs font-extrabold text-brand-green-900"
        : "inline-flex h-11 w-11 items-center justify-center rounded-xl border border-card-border text-brand-green-900";

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        className={btnClass}
        aria-label="Compartir"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => void onShare()}
      >
        <ShareIcon className="h-5 w-5" />
        {variant === "row" ? <span className="text-[10px] font-extrabold sm:text-sm">Compartir</span> : null}
        {variant === "chip" ? <span>Compartir</span> : null}
      </button>
      {open ? (
        <div
          id={menuId}
          role="menu"
          className="absolute bottom-full right-0 z-40 mb-2 min-w-[11rem] overflow-hidden rounded-xl border border-card-border bg-card shadow-[var(--shadow-card)]"
        >
          <a role="menuitem" className="block px-3 py-2.5 text-sm font-extrabold hover:bg-brand-lime-soft" href={links.whatsapp} target="_blank" rel="noreferrer">
            WhatsApp
          </a>
          <a role="menuitem" className="block px-3 py-2.5 text-sm font-extrabold hover:bg-brand-lime-soft" href={links.telegram} target="_blank" rel="noreferrer">
            Telegram
          </a>
          <a role="menuitem" className="block px-3 py-2.5 text-sm font-extrabold hover:bg-brand-lime-soft" href={links.facebook} target="_blank" rel="noreferrer">
            Facebook
          </a>
          <button
            type="button"
            role="menuitem"
            className="block w-full px-3 py-2.5 text-left text-sm font-extrabold hover:bg-brand-lime-soft"
            onClick={() => void copyLink()}
          >
            {copied ? "Enlace copiado" : "Copiar enlace"}
          </button>
        </div>
      ) : null}
      {copied && !open ? (
        <p role="status" className="absolute -top-8 right-0 whitespace-nowrap rounded-lg bg-brand-green-900 px-2 py-1 text-[11px] font-extrabold text-white">
          Enlace copiado
        </p>
      ) : null}
    </div>
  );
}
