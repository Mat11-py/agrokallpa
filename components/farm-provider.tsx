"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { getCrop, type CropId } from "@/lib/crops";
import { getDistrict } from "@/lib/districts";
import { readFarmSelection, readOnboarded, writeFarmSelection, writeOnboarded } from "@/lib/farm-storage";
import type { ConsultBundle } from "@/lib/types";

type FarmContextValue = {
  bundle: ConsultBundle;
  districtId: string;
  cropId: CropId;
  setFarm: (districtId: string, cropId: CropId) => void;
  pickerOpen: boolean;
  setPickerOpen: (open: boolean) => void;
  showOnboarding: boolean;
  finishOnboarding: (districtId: string, cropId: CropId) => void;
};

const FarmContext = createContext<FarmContextValue | null>(null);

export function FarmProvider({ bundle, children }: { bundle: ConsultBundle; children: ReactNode }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const [districtId, setDistrictId] = useState(() => getDistrict(params.get("d") ?? undefined).id);
  const [cropId, setCropId] = useState(() => getCrop(params.get("c") ?? undefined).id);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);

  useEffect(() => {
    const fromUrl = params.get("d") || params.get("c");
    if (fromUrl) {
      const nextD = getDistrict(params.get("d") ?? undefined).id;
      const nextC = getCrop(params.get("c") ?? undefined).id;
      setDistrictId(nextD);
      setCropId(nextC);
      writeFarmSelection({ districtId: nextD, cropId: nextC });
      writeOnboarded();
      setShowOnboarding(false);
      return;
    }
    const saved = readFarmSelection();
    if (saved) {
      setDistrictId(saved.districtId);
      setCropId(saved.cropId);
      const q = new URLSearchParams();
      q.set("d", saved.districtId);
      q.set("c", saved.cropId);
      window.history.replaceState(null, "", `${pathname}?${q.toString()}`);
    }
    if (!readOnboarded() && !saved) setShowOnboarding(true);
  }, [params, pathname]);

  function setFarm(nextDistrict: string, nextCrop: CropId) {
    const d = getDistrict(nextDistrict).id;
    const c = getCrop(nextCrop).id;
    setDistrictId(d);
    setCropId(c);
    writeFarmSelection({ districtId: d, cropId: c });
    const q = new URLSearchParams();
    q.set("d", d);
    q.set("c", c);
    window.history.replaceState(null, "", `${pathname}?${q.toString()}`);
  }

  function finishOnboarding(nextDistrict: string, nextCrop: CropId) {
    setFarm(nextDistrict, nextCrop);
    writeOnboarded();
    setShowOnboarding(false);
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
      finishOnboarding,
    }),
    [bundle, cropId, districtId, pickerOpen, showOnboarding, pathname],
  );

  return <FarmContext.Provider value={value}>{children}</FarmContext.Provider>;
}

export function useFarm() {
  const ctx = useContext(FarmContext);
  if (!ctx) throw new Error("useFarm debe usarse dentro de FarmProvider");
  return ctx;
}
