import type { Metadata } from "next";
import { ConsultShell } from "@/components/consult-shell";
import { HomeBoard } from "@/components/home-board";
import { getCrop, type CropId } from "@/lib/crops";
import { getDistrict } from "@/lib/districts";
import { SEMAFORO_LABEL } from "@/lib/glossary";
import type { Level } from "@/lib/types";

export const dynamic = "force-dynamic";

type Search = { d?: string; c?: string; level?: string; phrase?: string };

function asLevel(raw: string | undefined): Level {
  if (raw === "amarillo" || raw === "rojo") return raw;
  return "verde";
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Search>;
}): Promise<Metadata> {
  const sp = await searchParams;
  const district = getDistrict(sp.d);
  const crop = getCrop((sp.c as CropId) || "papa");
  const level = asLevel(sp.level);
  const phrase = sp.phrase?.trim() || `Clima de ${district.name} · ${crop.name}`;
  const title = `${SEMAFORO_LABEL[level]} · ${district.name} · ${crop.name} · AgroKallpa`;
  const description = phrase;
  const og = `/api/og?d=${encodeURIComponent(district.id)}&c=${encodeURIComponent(crop.id)}&level=${level}&phrase=${encodeURIComponent(phrase)}`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: `https://agrokallpa.vercel.app/?d=${district.id}&c=${crop.id}`,
      siteName: "AgroKallpa",
      images: [{ url: og, width: 1200, height: 630, alt: title }],
      locale: "es_PE",
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [og],
    },
  };
}

export default function HomePage() {
  return (
    <ConsultShell>
      <HomeBoard />
    </ConsultShell>
  );
}
