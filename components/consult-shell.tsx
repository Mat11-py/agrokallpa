import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { FarmProvider } from "@/components/farm-provider";
import { loadLatestConsult } from "@/lib/load-consult";

export async function ConsultShell({ children }: { children: React.ReactNode }) {
  const loaded = await loadLatestConsult();

  if (!loaded.ok) {
    return (
      <div className="min-h-full bg-cream">
        <a className="skip-link" href="#contenido">
          Saltar al contenido
        </a>
        <main id="contenido" className="mx-auto max-w-3xl px-4 py-10">
          <div className="card p-6">
            <h1 className="text-xl font-extrabold">Consulta no disponible</h1>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              {loaded.reason} Si una corrida nueva falla, se muestra la última buena. Vuelve a cargar en unos minutos.
            </p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <>
      <a className="skip-link" href="#contenido">
        Saltar al contenido
      </a>
      <Suspense fallback={<p className="px-4 py-8 text-sm font-semibold">Cargando…</p>}>
        <FarmProvider bundle={loaded.bundle}>
          <AppShell>{children}</AppShell>
        </FarmProvider>
      </Suspense>
    </>
  );
}
