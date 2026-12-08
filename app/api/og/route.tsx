import { ImageResponse } from "next/og";
import { getCrop, type CropId } from "@/lib/crops";
import { getDistrict } from "@/lib/districts";
import { SEMAFORO_LABEL } from "@/lib/glossary";
import type { Level } from "@/lib/types";

export const runtime = "edge";

const COLORS: Record<Level, string> = {
  verde: "#1E8E3E",
  amarillo: "#F2B600",
  rojo: "#D93025",
};

function asLevel(raw: string | null): Level {
  if (raw === "amarillo" || raw === "rojo") return raw;
  return "verde";
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const d = searchParams.get("d") || "huaraz";
  const c = (searchParams.get("c") || "papa") as CropId;
  const level = asLevel(searchParams.get("level"));
  const phrase =
    searchParams.get("phrase") ||
    "El clima de tu chacra, noche a noche";
  const district = getDistrict(d);
  const crop = getCrop(c);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 48,
          background: "#FBF8F1",
          color: "#1A1A1A",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 16,
              background: "#0B3D2E",
              color: "#FBF8F1",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 28,
              fontWeight: 800,
            }}
          >
            AK
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 28, fontWeight: 800 }}>AgroKallpa</div>
            <div style={{ fontSize: 18, color: "#5C6B60" }}>El clima de tu chacra</div>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              fontSize: 22,
              fontWeight: 800,
              color: COLORS[level],
            }}
          >
            <div
              style={{
                width: 18,
                height: 18,
                borderRadius: 999,
                background: COLORS[level],
              }}
            />
            {SEMAFORO_LABEL[level]}
          </div>
          <div style={{ fontSize: 40, fontWeight: 800, lineHeight: 1.15, maxWidth: 980 }}>
            {district.name} · {crop.name}
          </div>
          <div style={{ fontSize: 26, color: "#3D4A41", lineHeight: 1.3, maxWidth: 980 }}>{phrase}</div>
        </div>
        <div style={{ fontSize: 18, color: "#5C6B60" }}>agrokallpa.vercel.app</div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
