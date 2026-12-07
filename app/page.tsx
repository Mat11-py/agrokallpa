import { ConsultShell } from "@/components/consult-shell";
import { HomeBoard } from "@/components/home-board";

export const dynamic = "force-dynamic";

export default function HomePage() {
  return (
    <ConsultShell>
      <HomeBoard />
    </ConsultShell>
  );
}
