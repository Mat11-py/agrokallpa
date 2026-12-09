"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { cropArtFor } from "@/components/crop-art";
import { DistrictChooser } from "@/components/district-chooser";
import { FarmOption } from "@/components/farm-option";
import { KallpaNameStep } from "@/components/kallpa-name-step";
import { OtherCropDialog } from "@/components/other-crop-dialog";
import { useFarm } from "@/components/farm-provider";
import { CROPS, type CropId } from "@/lib/crops";
import { getDistrict } from "@/lib/districts";

const STEPS = [
  { n: 1 as const, label: "1 · Lugar" },
  { n: 2 as const, label: "2 · Cultivo" },
  { n: 3 as const, label: "3 · Tu nombre" },
];

export function Onboarding() {
  const { showOnboarding, finishOnboarding, dismissOnboarding, hasSavedFarm, nickname: savedNick } = useFarm();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [districtId, setDistrictId] = useState("huaraz");
  const [cropId, setCropId] = useState<CropId>("papa");
  const [nameDraft, setNameDraft] = useState(savedNick || "");

  useEffect(() => {
    if (savedNick) setNameDraft((prev) => prev || savedNick);
  }, [savedNick]);

  if (!showOnboarding) return null;

  const title =
    step === 1 ? "¿Dónde está tu chacra?" : step === 2 ? "¿Qué siembras?" : "Tu nombre";
  const subtitle =
    step === 1
      ? "Elige el pueblo más cercano. Así te mostramos el clima de tu zona."
      : step === 2
        ? "Solo calculamos avisos para estos tres cultivos."
        : "Así te saludamos en la app y en Telegram.";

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
          <div className="flex w-full items-center gap-2" aria-label={`Paso ${step} de 3`}>
            {STEPS.map((s, i) => (
              <div key={s.n} className="flex min-w-0 flex-1 items-center gap-2">
                <span
                  className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-extrabold ${
                    step === s.n
                      ? "bg-brand-green-900 text-white"
                      : step > s.n
                        ? "bg-brand-lime-soft text-brand-green-900"
                        : "bg-white text-ink-soft"
                  }`}
                >
                  {s.label}
                </span>
                {i < STEPS.length - 1 ? <span className="h-px min-w-0 flex-1 bg-card-border" aria-hidden /> : null}
              </div>
            ))}
          </div>
          {step !== 3 ? (
            <div className="min-w-0">
              <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
              <p className="mt-1 text-sm text-ink-soft">{subtitle}</p>
            </div>
          ) : (
            <h1 className="sr-only">{title}</h1>
          )}
        </header>

        <div className="mt-4 min-h-0 flex-1">
          {step === 1 ? (
            <DistrictChooser selectedId={districtId} onSelect={setDistrictId} fill />
          ) : step === 2 ? (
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
          ) : (
            <KallpaNameStep
              value={nameDraft}
              onChange={setNameDraft}
              onReady={(name) => finishOnboarding(districtId, cropId, name)}
            />
          )}
        </div>

        <div className="flex shrink-0 flex-col gap-3 border-t border-card-border bg-cream pt-4 sm:flex-row">
          {step > 1 ? (
            <button
              type="button"
              className="rounded-xl border border-card-border px-4 py-3 text-sm font-extrabold transition-colors duration-150 hover:bg-brand-lime-soft"
              onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
            >
              Atrás
            </button>
          ) : null}
          {step < 3 ? (
            <button
              type="button"
              className="telegram-cta flex-1"
              style={{ background: "var(--brand-green-900)", color: "white" }}
              onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
            >
              Continuar
            </button>
          ) : (
            <p className="flex flex-1 items-center text-sm font-semibold text-ink-soft">
              Chacra en {getDistrict(districtId).name}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
