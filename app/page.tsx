import { Suspense } from "react";
import { ConsultBoard } from "@/components/consult-board";
import { SiteHeader } from "@/components/site-header";
import { loadLatestConsult } from "@/lib/load-consult";
import { formatUpdated } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function Home() {
  const loaded = await loadLatestConsult();

  return (
    <>
      <a className="skip-link" href="#contenido">
        Saltar al contenido
      </a>
      <SiteHeader
        updated={
          loaded.ok ? formatUpdated(loaded.bundle.run.created_at, loaded.bundle.run.gfs_cycle_utc) : "Actualizado: sin corrida lista"
        }
      />
      {!loaded.ok ? (
        <main id="contenido" className="anden px-4 py-8">
          <h1 className="text-lg font-extrabold">Consulta no disponible</h1>
          <p className="mt-2 max-w-[65ch] text-sm leading-relaxed text-ink-soft">
            {loaded.reason} Si una corrida nueva falla, se muestra la última buena. Vuelve a cargar en unos minutos.
          </p>
        </main>
      ) : (
        <Suspense fallback={<p className="px-4 py-8 text-sm font-semibold">Cargando consulta…</p>}>
          <ConsultBoard bundle={loaded.bundle} />
        </Suspense>
      )}
    </>
  );
}
