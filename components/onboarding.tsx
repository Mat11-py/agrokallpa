"use client";

import { useState } from "react";
import { CordilleraBg } from "@/components/cordillera-bg";
import { FarmOption } from "@/components/farm-option";
import { useFarm } from "@/components/farm-provider";
import { CROPS, type CropId } from "@/lib/crops";
import { DISTRICTS } from "@/lib/districts";

export function Onboarding() {
  const { showOnboarding, finishOnboarding } = useFarm();
  const [step, setStep] = useState<1 | 2>(1);
  const [districtId, setDistrictId] = useState("huaraz");
  const [cropId, setCropId] = useState<CropId>("papa");

  if (!showOnboarding) return null;

  return (
    <div className="fixed inset-0 z-[60] overflow-auto bg-cream">
      <div className="relative mx-auto flex min-h-full max-w-2xl flex-col px-4 py-8">
        <CordilleraBg className="pointer-events-none absolute inset-x-0 top-0 h-40 w-full" />
        <p className="relative text-sm font-extrabold text-brand-green-900">AgroKallpa</p>
        <h1 className="relative mt-3 text-2xl font-extrabold tracking-tight">
          {step === 1 ? "¿Dónde está tu chacra?" : "¿Qué siembras?"}
        </h1>
        <p className="relative mt-2 text-sm text-ink-soft">
          {step === 1
            ? "Elige el pueblo más cercano. Así te mostramos el clima de tu zona."
            : "Solo calculamos avisos para estos tres cultivos."}
        </p>

        {step === 1 ? (
          <div className="relative mt-6 grid grid-cols-2 gap-3">
            {DISTRICTS.map((item) => (
              <FarmOption
                key={item.id}
                selected={item.id === districtId}
                onSelect={() => setDistrictId(item.id)}
                className="p-3"
              >
                <span className="block pr-5 text-base font-extrabold">{item.name}</span>
                <span className="mt-1 block text-sm text-ink-soft">{item.elevationM} m</span>
              </FarmOption>
            ))}
          </div>
        ) : (
          <div className="relative mt-6 grid gap-3">
            {CROPS.map((item) => (
              <FarmOption
                key={item.id}
                selected={item.id === cropId}
                onSelect={() => setCropId(item.id)}
                className="p-4"
              >
                <span className="block pr-5 text-lg font-extrabold">{item.name}</span>
                <span className="mt-1 block text-sm font-semibold text-ink-soft">{item.watches}</span>
              </FarmOption>
            ))}
          </div>
        )}

        <div className="relative mt-auto flex gap-3 pt-8">
          {step === 2 ? (
            <button
              type="button"
              className="rounded-xl border border-card-border px-4 py-3 text-sm font-extrabold transition-colors duration-150 hover:bg-brand-lime-soft"
              onClick={() => setStep(1)}
            >
              Atrás
            </button>
          ) : null}
          <button
            type="button"
            className="telegram-cta flex-1"
            style={{ background: "var(--brand-green-900)", color: "white" }}
            onClick={() => {
              if (step === 1) setStep(2);
              else finishOnboarding(districtId, cropId);
            }}
          >
            {step === 1 ? "Continuar" : "Ver mi chacra"}
          </button>
        </div>
      </div>
    </div>
  );
}
