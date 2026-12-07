import { ConsultShell } from "@/components/consult-shell";
import { ForecastBoard } from "@/components/forecast-board";

export const dynamic = "force-dynamic";

export default function PronosticoPage() {
  return (
    <ConsultShell>
      <ForecastBoard />
    </ConsultShell>
  );
}
