import { ConsultShell } from "@/components/consult-shell";
import { AccountBoard } from "@/components/account-board";

export const dynamic = "force-dynamic";

export default function CuentaPage() {
  return (
    <ConsultShell>
      <AccountBoard />
    </ConsultShell>
  );
}
