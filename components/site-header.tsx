import Image from "next/image";

export function SiteHeader({ updated }: { updated: string }) {
  return (
    <header className="brand-bar">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-2 px-3 py-2 sm:gap-4 sm:px-4 sm:py-3">
        <div className="shrink-0 rounded-lg bg-snow px-1.5 py-1">
          <Image
            src="/brand/logo-agrokallpa.png"
            alt="AgroKallpa"
            width={2172}
            height={724}
            className="h-8 w-auto object-contain sm:h-11"
            priority
          />
        </div>
        <p className="min-w-0 flex-1 text-xs leading-snug text-[color:var(--brand-lime-300)] sm:text-sm">
          Alertas agroclimáticas a 3 km para Áncash
        </p>
        <p className="w-full text-xs font-semibold sm:ml-auto sm:w-auto sm:text-right">
          {updated}
          <span className="mt-0.5 block font-medium opacity-90">hora Perú · UTC-5</span>
        </p>
        <a className="telegram-cta shrink-0 text-xs sm:text-sm" href="#paso-telegram">
          Recibir alertas en Telegram
        </a>
      </div>
    </header>
  );
}
