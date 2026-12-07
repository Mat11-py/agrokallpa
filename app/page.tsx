import { Suspense } from "react";
import { ConsultBoard } from "@/components/consult-board";
import { SiteHeader } from "@/components/site-header";

export default function Home() {
  return (
    <>
      <a className="skip-link" href="#contenido">
        Saltar al contenido
      </a>
      <SiteHeader />
      <p className="demo-banner px-4 py-1.5 text-center text-xs font-semibold sm:text-sm">
        Datos de ejemplo para el layout. No es una corrida del modelo.
      </p>
      <Suspense fallback={<p className="px-4 py-8 text-sm font-semibold">Cargando consulta…</p>}>
        <ConsultBoard />
      </Suspense>
    </>
  );
}
