"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { FarmPicker } from "@/components/farm-picker";
import { useFarm } from "@/components/farm-provider";
import { Onboarding } from "@/components/onboarding";
import { IconBulb, IconCalendar, IconHome, IconMap } from "@/components/nav-icons";
import { getCrop } from "@/lib/crops";
import { getDistrict } from "@/lib/districts";
import { formatUpdatedFarmer, formatUpdatedShort, isStaleUpdate } from "@/lib/format";

const NAV_DESKTOP = [
  { href: "/", label: "Mi chacra", icon: IconHome },
  { href: "/pronostico", label: "Pronóstico", icon: IconCalendar },
  { href: "/mapa", label: "Mapa", icon: IconMap },
  { href: "/como-funciona", label: "Cómo funciona", icon: IconBulb },
];

const NAV_MOBILE = [
  { href: "/", short: "Chacra", icon: IconHome },
  { href: "/pronostico", short: "Clima", icon: IconCalendar },
  { href: "/mapa", short: "Mapa", icon: IconMap },
  { href: "/como-funciona", short: "Info", icon: IconBulb },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { bundle, districtId, cropId, setPickerOpen, restartSession, nickname: farmNick, setNickname: setFarmNick } =
    useFarm();
  const district = getDistrict(districtId);
  const crop = getCrop(cropId);
  const createdAt = bundle.run.created_at;
  const [nowMs, setNowMs] = useState(() => Date.parse(createdAt));
  const [nickname, setNickname] = useState<string | null>(farmNick || null);
  const [linked, setLinked] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  const menuIdMobile = useId();
  const menuRef = useRef<HTMLDivElement>(null);
  const menuRefMobile = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const tick = () => setNowMs(Date.now());
    tick();
    const id = window.setInterval(tick, 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (farmNick) setNickname(farmNick);
  }, [farmNick]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/account")
      .then((r) => r.json())
      .then((json: { linked?: boolean; account?: { nickname: string | null } }) => {
        if (cancelled) return;
        setLinked(Boolean(json.linked));
        const fromApi = json.account?.nickname?.trim() || "";
        if (fromApi) {
          setNickname(fromApi);
          setFarmNick(fromApi);
        }
      })
      .catch(() => {
        if (!cancelled) setLinked(false);
      });
    return () => {
      cancelled = true;
    };
  }, [pathname, setFarmNick]);

  useEffect(() => {
    if (!menuOpen) return;
    function onDoc(e: MouseEvent) {
      const t = e.target as Node;
      if (menuRef.current?.contains(t) || menuRefMobile.current?.contains(t)) return;
      setMenuOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  async function startOver() {
    setMenuOpen(false);
    if (linked) await fetch("/api/account", { method: "DELETE" });
    restartSession();
  }

  const updated = formatUpdatedFarmer(createdAt, nowMs);
  const updatedShort = formatUpdatedShort(createdAt, nowMs);
  const stale = isStaleUpdate(createdAt, nowMs);
  const initial = (nickname || "A").trim().charAt(0).toUpperCase();

  function isActive(href: string) {
    if (href === "/") return pathname === "/";
    return pathname.startsWith(href);
  }

  const profileHref = `/mi-cuenta?d=${districtId}&c=${cropId}`;

  return (
    <div className="app-shell min-h-full">
      <aside className="hidden border-r border-card-border bg-card lg:flex lg:flex-col lg:px-4 lg:py-5">
        <Link href="/" className="flex shrink-0 items-center gap-2">
          <Image src="/brand/logo-agrokallpa.png" alt="AgroKallpa" width={2172} height={724} className="h-10 w-auto object-contain" priority />
        </Link>
        <div ref={menuRef} className="relative mt-4 shrink-0">
          <button
            type="button"
            className="flex w-full items-center gap-3 rounded-xl border border-card-border px-3 py-2.5 text-left transition-colors hover:bg-brand-lime-soft"
            aria-expanded={menuOpen}
            aria-controls={menuId}
            aria-current={pathname.startsWith("/mi-cuenta") ? "page" : undefined}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-green-900 text-sm font-extrabold text-white">
              {initial}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-extrabold">{nickname || "Tu perfil"}</span>
              <span className="mt-0.5 block truncate text-xs font-semibold text-ink-soft">
                {district.name} · {crop.name}
              </span>
              <span className="mt-0.5 block text-xs font-semibold text-ink-soft">
                {linked ? "🟢 Telegram conectado" : "Telegram sin conectar"}
              </span>
            </span>
            <span className="text-ink-soft" aria-hidden>
              ▾
            </span>
          </button>
          {menuOpen ? (
            <div
              id={menuId}
              role="menu"
              className="absolute left-0 right-0 top-full z-30 mt-1 overflow-hidden rounded-xl border border-card-border bg-card shadow-[var(--shadow-card)]"
            >
              <Link
                role="menuitem"
                href={profileHref}
                className="block px-3 py-2.5 text-sm font-extrabold hover:bg-brand-lime-soft"
                onClick={() => setMenuOpen(false)}
              >
                Mi cuenta
              </Link>
              <button
                type="button"
                role="menuitem"
                className="block w-full px-3 py-2.5 text-left text-sm font-extrabold text-brand-green-900 hover:bg-brand-lime-soft"
                onClick={() => void startOver()}
              >
                Empezar de nuevo
              </button>
            </div>
          ) : null}
        </div>
        <p className="mt-3 shrink-0 text-sm leading-snug text-ink-soft">El clima de tu chacra, noche a noche</p>
        <p className="mt-2 shrink-0 text-xs font-semibold text-ink-soft">{updated}</p>
        {stale ? (
          <p className="mt-1 shrink-0 text-[11px] font-semibold leading-snug text-ink-soft/90">
            Mostramos la última actualización disponible
          </p>
        ) : null}
        <nav className="mt-6 flex min-h-0 flex-1 flex-col gap-1" aria-label="Secciones">
          {NAV_DESKTOP.map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.href} href={`${item.href}?d=${districtId}&c=${cropId}`} className="nav-link" aria-current={isActive(item.href) ? "page" : undefined}>
                <Icon className="h-5 w-5 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col pb-[calc(64px+env(safe-area-inset-bottom))] lg:pb-0">
        <header className="border-b border-card-border bg-card/90 px-4 py-3 backdrop-blur lg:hidden">
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <Image src="/brand/logo-agrokallpa.png" alt="AgroKallpa" width={2172} height={724} className="h-7 w-auto object-contain" priority />
              <p className="mt-1 truncate text-xs font-semibold leading-none text-ink-soft">{updatedShort}</p>
              {stale ? (
                <p className="mt-1 text-[10px] font-semibold leading-snug text-ink-soft/90">
                  Última actualización disponible
                </p>
              ) : null}
            </div>
            <button
              type="button"
              className="max-w-[42%] shrink rounded-full bg-brand-lime-soft px-3 py-1.5 text-left text-[11px] font-extrabold leading-tight text-brand-green-900"
              onClick={() => setPickerOpen(true)}
            >
              <span className="block truncate">{district.name}</span>
              <span className="block truncate opacity-80">{crop.name}</span>
            </button>
            <div ref={menuRefMobile} className="relative shrink-0">
              <button
                type="button"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-green-900 text-sm font-extrabold text-white"
                aria-label="Tu perfil"
                aria-expanded={menuOpen}
                aria-controls={menuIdMobile}
                aria-current={pathname.startsWith("/mi-cuenta") ? "page" : undefined}
                onClick={() => setMenuOpen((v) => !v)}
              >
                {initial}
              </button>
              {menuOpen ? (
                <div
                  id={menuIdMobile}
                  role="menu"
                  className="absolute right-0 top-full z-30 mt-1 w-48 overflow-hidden rounded-xl border border-card-border bg-card shadow-[var(--shadow-card)]"
                >
                  <Link
                    role="menuitem"
                    href={profileHref}
                    className="block px-3 py-2.5 text-sm font-extrabold hover:bg-brand-lime-soft"
                    onClick={() => setMenuOpen(false)}
                  >
                    Mi cuenta
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    className="block w-full px-3 py-2.5 text-left text-sm font-extrabold text-brand-green-900 hover:bg-brand-lime-soft"
                    onClick={() => void startOver()}
                  >
                    Empezar de nuevo
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </header>
        <div className="flex-1">{children}</div>
      </div>

      <nav className="bottom-nav lg:hidden" aria-label="Secciones">
        {NAV_MOBILE.map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.href} href={`${item.href}?d=${districtId}&c=${cropId}`} aria-current={isActive(item.href) ? "page" : undefined}>
              <Icon className="h-5 w-5" />
              {item.short}
            </Link>
          );
        })}
      </nav>

      <FarmPicker />
      <Onboarding />
    </div>
  );
}
