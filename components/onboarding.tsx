"use client";

import Image from "next/image";
import { useState } from "react";
import { cropArtFor } from "@/components/crop-art";
import { DistrictChooser } from "@/components/district-chooser";
import { FarmOption } from "@/components/farm-option";
import { OtherCropDialog } from "@/components/other-crop-dialog";
import { useFarm } from "@/components/farm-provider";
import { CROPS, type CropId } from "@/lib/crops";

export function Onboarding() {
  const { showOnboarding, finishOnboarding, dismissOnboarding, hasSavedFarm } = useFarm();
  const [step, setStep] = useState<1 | 2>(1);
  const [districtId, setDistrictId] = useState("huaraz");
  const [cropId, setCropId] = useState<CropId>("papa");

  if (!showOnboarding) return null;

  return (
    <div className="fixed inset-0 z-[60] flex min-h-[100dvh] flex-col bg-cream">
      <div className="mx-auto flex min-h-0 w-full max-w-[1200px] flex-1 flex-col px-4 py-4 sm:px-6">
        <header className="flex shrink-0 flex-col gap-3">
          <div className="flex items-start justify-between gap-3">
            <Image
              src="/brand/logo-agrokallpa.png"
              alt="AgroKallpa"
              width={2172}
              height={724}
              className="h-9 w-auto object-contain sm:h-10"
              priority
            />
            {hasSavedFarm ? (
              <button
                type="button"
                className="shrink-0 rounded-xl border border-card-border px-3 py-2 text-sm font-extrabold text-brand-green-900"
                onClick={dismissOnboarding}
              >
                Volver
              </button>
            ) : null}
          </div>
          <div className="flex w-full items-center gap-2" aria-label={`Paso ${step} de 2`}>
            <span
              className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-extrabold ${
                step === 1 ? "bg-brand-green-900 text-white" : "bg-brand-lime-soft text-brand-green-900"
              }`}
            >
              1 · Lugar
            </span>
            <span className="h-px min-w-0 flex-1 bg-card-border" aria-hidden />
            <span
              className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-extrabold ${
                step === 2 ? "bg-brand-green-900 text-white" : "bg-white text-ink-soft"
              }`}
            >
              2 · Cultivo
            </span>
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold tracking-tight">
              {step === 1 ? "¿Dónde está tu chacra?" : "¿Qué siembras?"}
            </h1>
            <p className="mt-1 text-sm text-ink-soft">
              {step === 1
                ? "Elige el pueblo más cercano. Así te mostramos el clima de tu zona."
                : "Solo calculamos avisos para estos tres cultivos."}
            </p>
          </div>
        </header>

        <div className="mt-4 min-h-0 flex-1">
          {step === 1 ? (
            <DistrictChooser selectedId={districtId} onSelect={setDistrictId} fill />
          ) : (
            <div className="mx-auto grid h-full max-w-3xl grid-cols-2 content-center gap-4">
              {CROPS.map((item) => {
                const Art = cropArtFor(item.id);
                return (
                  <FarmOption
                    key={item.id}
                    selected={item.id === cropId}
                    onSelect={() => setCropId(item.id)}
                    className="flex h-full min-h-[16rem] w-full flex-col overflow-hidden p-0 sm:min-h-[18rem]"
                  >
                    <span className="flex h-[9rem] w-full shrink-0 items-center justify-center bg-brand-lime-soft/40 sm:h-[10.5rem]">
                      <Art className="h-[9rem] w-[9rem] sm:h-[10.5rem] sm:w-[10.5rem]" />
                    </span>
                    <span className="flex flex-1 flex-col justify-center px-4 py-3 text-left">
                      <span className="block text-lg font-extrabold leading-snug">{item.name}</span>
                      <span className="mt-1 block text-sm font-semibold text-ink-soft">{item.blurb}</span>
                    </span>
                  </FarmOption>
                );
              })}
              <OtherCropDialog districtId={districtId} variant="card" />
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-col gap-3 border-t border-card-border bg-cream pt-4 sm:flex-row">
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
