"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { getCrop, type CropId } from "@/lib/crops";
import { getDistrict } from "@/lib/districts";
import {
  clearLocalSession,
  readFarmSelection,
  readOnboarded,
  writeFarmSelection,
  writeOnboarded,
} from "@/lib/farm-storage";
import type { ConsultBundle } from "@/lib/types";

type FarmContextValue = {
  bundle: ConsultBundle;
  districtId: string;
  cropId: CropId;
  setFarm: (districtId: string, cropId: CropId) => void;
  pickerOpen: boolean;
  setPickerOpen: (open: boolean) => void;
  showOnboarding: boolean;
  hasSavedFarm: boolean;
  finishOnboarding: (districtId: string, cropId: CropId) => void;
  dismissOnboarding: () => void;
  openOnboarding: () => void;
  restartSession: () => void;
};

const FarmContext = createContext<FarmContextValue | null>(null);

export function FarmProvider({ bundle, children }: { bundle: ConsultBundle; children: ReactNode }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const [districtId, setDistrictId] = useState(() => getDistrict(params.get("d") ?? undefined).id);
  const [cropId, setCropId] = useState(() => getCrop(params.get("c") ?? undefined).id);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [hasSavedFarm, setHasSavedFarm] = useState(false);
  /** Se pidió ?inicio=1: mientras el asistente esté abierto, no cerrarlo por d/c de la URL. */
  const inicioHoldRef = useRef(false);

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

  function finishOnboarding(nextDistrict: string, nextCrop: CropId) {
    inicioHoldRef.current = false;
    setFarm(nextDistrict, nextCrop);
    writeOnboarded();
    setShowOnboarding(false);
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
    setPickerOpen(false);
    setShowOnboarding(true);
    window.history.replaceState(null, "", pathname);
  }

  const value = useMemo(
    () => ({
      bundle,
      districtId,
      cropId,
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
    [bundle, cropId, districtId, pickerOpen, showOnboarding, hasSavedFarm, pathname],
  );

  return <FarmContext.Provider value={value}>{children}</FarmContext.Provider>;
}

export function useFarm() {
  const ctx = useContext(FarmContext);
  if (!ctx) throw new Error("useFarm debe usarse dentro de FarmProvider");
  return ctx;
}
