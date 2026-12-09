"use client";

import { useState } from "react";
import { CordilleraBg } from "@/components/cordillera-bg";
import { cropArtFor } from "@/components/crop-art";
import { DistrictChooser } from "@/components/district-chooser";
import { FarmOption } from "@/components/farm-option";
import { OtherCropDialog } from "@/components/other-crop-dialog";
import { useFarm } from "@/components/farm-provider";
import { CROPS, type CropId } from "@/lib/crops";

export function Onboarding() {
  const { showOnboarding, finishOnboarding } = useFarm();
  const [step, setStep] = useState<1 | 2>(1);
  const [districtId, setDistrictId] = useState("huaraz");
  const [cropId, setCropId] = useState<CropId>("papa");

  if (!showOnboarding) return null;

  function pickDistrict(id: string) {
    setDistrictId(id);
    setStep(2);
  }

  return (
    <div className="fixed inset-0 z-[60] overflow-auto bg-cream">
      <div className="relative mx-auto flex min-h-full max-w-3xl flex-col px-4 py-8">
        <CordilleraBg className="pointer-events-none absolute inset-x-0 top-0 h-40 w-full" />
        <p className="relative text-sm font-extrabold text-brand-green-900">AgroKallpa</p>
        <div className="relative mt-3 flex items-center gap-2" aria-label={`Paso ${step} de 2`}>
          <span className={`rounded-lg px-2.5 py-1 text-xs font-extrabold ${step === 1 ? "bg-brand-green-900 text-white" : "bg-brand-lime-soft text-brand-green-900"}`}>
            1 · Lugar
          </span>
          <span className="h-px flex-1 bg-card-border" aria-hidden />
          <span className={`rounded-lg px-2.5 py-1 text-xs font-extrabold ${step === 2 ? "bg-brand-green-900 text-white" : "bg-white text-ink-soft"}`}>
            2 · Cultivo
          </span>
        </div>
        <h1 className="relative mt-3 text-2xl font-extrabold tracking-tight">
          {step === 1 ? "¿Dónde está tu chacra?" : "¿Qué siembras?"}
        </h1>
        <p className="relative mt-2 text-sm text-ink-soft">
          {step === 1
            ? "Elige el pueblo más cercano. Así te mostramos el clima de tu zona."
            : "Solo calculamos avisos para estos tres cultivos."}
        </p>

        {step === 1 ? (
          <div className="relative mt-6">
            <DistrictChooser selectedId={districtId} onSelect={pickDistrict} />
          </div>
        ) : (
          <div className="relative mt-6 grid gap-3 sm:grid-cols-2">
            {CROPS.map((item) => {
              const Art = cropArtFor(item.id);
              return (
                <FarmOption
                  key={item.id}
                  selected={item.id === cropId}
                  onSelect={() => setCropId(item.id)}
                  className="min-h-[8.5rem] p-4"
                >
                  <div className="flex items-start gap-3 pr-4">
                    <Art className="h-14 w-14 shrink-0" />
                    <span className="min-w-0">
                      <span className="block text-lg font-extrabold">{item.name}</span>
                      <span className="mt-1 block text-sm font-semibold text-ink-soft">{item.blurb}</span>
                    </span>
                  </div>
                </FarmOption>
              );
            })}
            <OtherCropDialog districtId={districtId} variant="card" />
          </div>
        )}

        <div className="relative mt-auto flex flex-col gap-3 pt-8 sm:flex-row">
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
