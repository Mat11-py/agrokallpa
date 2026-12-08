import type { Level } from "@/lib/types";

const EMOJI: Record<Level, string> = {
  verde: "🟢",
  amarillo: "🟡",
  rojo: "🔴",
};

export function shareUrl(districtId: string, cropId: string) {
  return `https://agrokallpa.vercel.app/?d=${encodeURIComponent(districtId)}&c=${encodeURIComponent(cropId)}`;
}

export function shareText(opts: {
  level: Level;
  districtName: string;
  cropName: string;
  phrase: string;
}) {
  return `${EMOJI[opts.level]} ${opts.districtName} · ${opts.cropName}: ${opts.phrase}`;
}

export function shareLinks(url: string, text: string) {
  const encodedText = encodeURIComponent(`${text}\n${url}`);
  const encodedUrl = encodeURIComponent(url);
  const encodedOnlyText = encodeURIComponent(text);
  return {
    whatsapp: `https://wa.me/?text=${encodedText}`,
    telegram: `https://t.me/share/url?url=${encodedUrl}&text=${encodedOnlyText}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
  };
}
