import { ConsultShell } from "@/components/consult-shell";
import { AlertsBoard } from "@/components/alerts-board";

export const dynamic = "force-dynamic";

export default function AlertasPage() {
  return (
    <ConsultShell>
      <AlertsBoard />
    </ConsultShell>
  );
}
