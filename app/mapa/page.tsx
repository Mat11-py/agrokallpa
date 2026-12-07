import { ConsultShell } from "@/components/consult-shell";
import { MapBoard } from "@/components/map-board";

export const dynamic = "force-dynamic";

export default function MapaPage() {
  return (
    <ConsultShell>
      <MapBoard />
    </ConsultShell>
  );
}
