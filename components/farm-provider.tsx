"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { getCrop, type CropId } from "@/lib/crops";
import { getDistrict } from "@/lib/districts";
import {
  clearLocalSession,
  readFarmSelection,
  readLocalNickname,
  readOnboarded,
  writeFarmSelection,
  writeLocalNickname,
  writeOnboarded,
} from "@/lib/farm-storage";
import { normalizeNickname } from "@/lib/nickname";
import type { ConsultBundle } from "@/lib/types";

type FarmContextValue = {
  bundle: ConsultBundle;
  districtId: string;
  cropId: CropId;
  nickname: string;
  setNickname: (nick: string) => void;
  welcomeLine: string | null;
  clearWelcomeLine: () => void;
  setFarm: (districtId: string, cropId: CropId) => void;
  pickerOpen: boolean;
  setPickerOpen: (open: boolean) => void;
  showOnboarding: boolean;
  hasSavedFarm: boolean;
  finishOnboarding: (districtId: string, cropId: CropId, nickname: string) => void;
  dismissOnboarding: () => void;
  openOnboarding: () => void;
  restartSession: () => void;
};

const FarmContext = createContext<FarmContextValue | null>(null);

async function syncNicknameToAccount(nick: string, districtId: string, cropId: CropId) {
  try {
    const res = await fetch("/api/account");
    const json = (await res.json()) as {
      linked?: boolean;
      account?: {
        prefs?: {
          mode?: string;
          hora?: string;
          inmediato?: boolean;
          rules?: unknown;
        };
      };
    };
    if (!json.linked) return;
    const prefs = json.account?.prefs;
    await fetch("/api/account", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nickname: nick,
        districtId,
        cropId,
        mode: prefs?.mode === "personalizado" ? "personalizado" : "recomendado",
        hora: prefs?.hora ?? "18:00",
        inmediato: prefs?.inmediato !== false,
        rules: prefs?.rules ?? null,
      }),
    });
  } catch {
    /* local nickname already saved */
  }
}

export function FarmProvider({ bundle, children }: { bundle: ConsultBundle; children: ReactNode }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const [districtId, setDistrictId] = useState(() => getDistrict(params.get("d") ?? undefined).id);
  const [cropId, setCropId] = useState(() => getCrop(params.get("c") ?? undefined).id);
  const [nickname, setNicknameState] = useState("");
  const [welcomeLine, setWelcomeLine] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [hasSavedFarm, setHasSavedFarm] = useState(false);
  /** Se pidió ?inicio=1: mientras el asistente esté abierto, no cerrarlo por d/c de la URL. */
  const inicioHoldRef = useRef(false);

  useEffect(() => {
    setNicknameState(readLocalNickname());
  }, []);

  useEffect(() => {
    const inicio = params.get("inicio") === "1";
    const fromUrl = params.get("d") || params.get("c");

    if (inicio) {
      inicioHoldRef.current = true;
      setShowOnboarding(true);
      const saved = readFarmSelection();
      setHasSavedFarm(Boolean(saved || readOnboarded()));
      if (saved) {
        setDistrictId(saved.districtId);
        setCropId(saved.cropId);
      }
      const q = new URLSearchParams(params.toString());
      q.delete("inicio");
      const next = q.toString();
      window.history.replaceState(null, "", next ? `${pathname}?${next}` : pathname);
      return;
    }

    // Con asistente pedido por ?inicio=1: no cerrar ni marcar onboarded al ver d/c.
    if (inicioHoldRef.current) {
      return;
    }

    if (fromUrl) {
      const nextD = getDistrict(params.get("d") ?? undefined).id;
      const nextC = getCrop(params.get("c") ?? undefined).id;
      setDistrictId(nextD);
      setCropId(nextC);
      writeFarmSelection({ districtId: nextD, cropId: nextC });
      writeOnboarded();
      setHasSavedFarm(true);
      setShowOnboarding(false);
      inicioHoldRef.current = false;
      return;
    }

    const saved = readFarmSelection();
    if (saved) {
      setDistrictId(saved.districtId);
      setCropId(saved.cropId);
      setHasSavedFarm(true);
      const q = new URLSearchParams();
      q.set("d", saved.districtId);
      q.set("c", saved.cropId);
      window.history.replaceState(null, "", `${pathname}?${q.toString()}`);
    } else {
      setHasSavedFarm(false);
    }
    if (!readOnboarded() && !saved) setShowOnboarding(true);
  }, [params, pathname]);

  function setNickname(nick: string) {
    const t = normalizeNickname(nick);
    writeLocalNickname(t);
    setNicknameState(t);
  }

  function clearWelcomeLine() {
    setWelcomeLine(null);
  }

  function setFarm(nextDistrict: string, nextCrop: CropId) {
    const d = getDistrict(nextDistrict).id;
    const c = getCrop(nextCrop).id;
    setDistrictId(d);
    setCropId(c);
    writeFarmSelection({ districtId: d, cropId: c });
    setHasSavedFarm(true);
    const q = new URLSearchParams();
    q.set("d", d);
    q.set("c", c);
    window.history.replaceState(null, "", `${pathname}?${q.toString()}`);
  }

  function finishOnboarding(nextDistrict: string, nextCrop: CropId, nick: string) {
    const name = normalizeNickname(nick);
    inicioHoldRef.current = false;
    setNickname(name);
    const d = getDistrict(nextDistrict).id;
    const c = getCrop(nextCrop).id;
    void syncNicknameToAccount(name, d, c);
    setFarm(nextDistrict, nextCrop);
    writeOnboarded();
    setShowOnboarding(false);
    const place = getDistrict(nextDistrict).name;
    setWelcomeLine(`¡Listo, ${name}! Esta es tu chacra en ${place}`);
  }

  function dismissOnboarding() {
    inicioHoldRef.current = false;
    setShowOnboarding(false);
    const saved = readFarmSelection();
    if (saved) {
      const q = new URLSearchParams();
      q.set("d", saved.districtId);
      q.set("c", saved.cropId);
      window.history.replaceState(null, "", `${pathname}?${q.toString()}`);
    }
  }

  function openOnboarding() {
    setShowOnboarding(true);
  }

  function restartSession() {
    clearLocalSession();
    inicioHoldRef.current = true;
    setHasSavedFarm(false);
    setNicknameState("");
    setWelcomeLine(null);
    setPickerOpen(false);
    setShowOnboarding(true);
    window.history.replaceState(null, "", pathname);
  }

  const value = useMemo(
    () => ({
      bundle,
      districtId,
      cropId,
      nickname,
      setNickname,
      welcomeLine,
      clearWelcomeLine,
      setFarm,
      pickerOpen,
      setPickerOpen,
      showOnboarding,
      hasSavedFarm,
      finishOnboarding,
      dismissOnboarding,
      openOnboarding,
      restartSession,
    }),
    [bundle, cropId, districtId, nickname, welcomeLine, pickerOpen, showOnboarding, hasSavedFarm, pathname],
  );

  return <FarmContext.Provider value={value}>{children}</FarmContext.Provider>;
}

export function useFarm() {
  const ctx = useContext(FarmContext);
  if (!ctx) throw new Error("useFarm debe usarse dentro de FarmProvider");
  return ctx;
}
