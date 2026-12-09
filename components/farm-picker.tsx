"use client";

import { useEffect, useState } from "react";
import { cropArtFor } from "@/components/crop-art";
import { DistrictChooser } from "@/components/district-chooser";
import { FarmOption } from "@/components/farm-option";
import { OtherCropDialog } from "@/components/other-crop-dialog";
import { useFarm } from "@/components/farm-provider";
import { CROPS, getCrop, type CropId } from "@/lib/crops";
import { getDistrict } from "@/lib/districts";

function ProgressBar({ step }: { step: 1 | 2 }) {
  return (
    <div className="mb-3 flex w-full items-center gap-2" aria-label={`Paso ${step} de 2`}>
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
          step === 2 ? "bg-brand-green-900 text-white" : "bg-cream text-ink-soft"
        }`}
      >
        2 · Cultivo
      </span>
    </div>
  );
}

export function FarmPicker() {
  const { districtId, cropId, setFarm, pickerOpen, setPickerOpen } = useFarm();
  const [draftDistrict, setDraftDistrict] = useState(districtId);
  const [draftCrop, setDraftCrop] = useState<CropId>(cropId);
  const [step, setStep] = useState<1 | 2>(1);
  const [savedNote, setSavedNote] = useState<string | null>(null);

  useEffect(() => {
    if (!pickerOpen) return;
    queueMicrotask(() => {
      setDraftDistrict(districtId);
      setDraftCrop(cropId);
      setStep(1);
      setSavedNote(null);
    });
  }, [pickerOpen, districtId, cropId]);

  if (!pickerOpen) return null;

  const dirty = draftDistrict !== districtId || draftCrop !== cropId;
  const draftName = getDistrict(draftDistrict).name;
  const draftCropName = getCrop(draftCrop).name;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[rgb(20_48_27/0.35)] p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="picker-title"
    >
      <div className="card flex max-h-[92dvh] w-full max-w-[1200px] flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl">
        <div className="flex shrink-0 items-start justify-between gap-3 p-4 sm:p-5">
          <div>
            <h2 id="picker-title" className="text-lg font-extrabold">
              Tu chacra
            </h2>
            <p className="mt-1 text-sm text-ink-soft">
              {step === 1 ? "Elige el lugar más cercano a tu chacra." : "Elige el cultivo para ver el aviso."}
            </p>
          </div>
          <button
            type="button"
            className="rounded-xl border border-card-border px-3 py-1.5 text-sm font-extrabold transition-colors duration-150 hover:bg-brand-lime-soft"
            onClick={() => setPickerOpen(false)}
          >
            Cerrar
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-4 sm:px-5">
          <ProgressBar step={step} />
          {step === 1 ? (
            <div className="min-h-0 flex-1 pb-3">
              <DistrictChooser selectedId={draftDistrict} onSelect={setDraftDistrict} fill />
            </div>
          ) : (
            <div className="min-h-0 flex-1 overflow-auto pb-3">
              <div className="mx-auto grid h-full max-w-3xl grid-cols-2 content-center gap-4">
                {CROPS.map((item) => {
                  const Art = cropArtFor(item.id);
                  return (
                    <FarmOption
                      key={item.id}
                      selected={item.id === draftCrop}
                      onSelect={() => setDraftCrop(item.id)}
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
                <OtherCropDialog districtId={draftDistrict} variant="card" />
              </div>
            </div>
          )}
        </div>

        <div className="shrink-0 border-t border-card-border bg-cream/80 p-4 sm:p-5">
          <p className="text-sm font-extrabold text-brand-green-900">
            Tu chacra: {draftName} · {draftCropName}
          </p>
          {savedNote ? <p className="mt-1 text-sm font-semibold text-ink-soft">{savedNote}</p> : null}
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            {step === 2 ? (
              <button
                type="button"
                className="rounded-xl border border-card-border px-4 py-3 text-sm font-extrabold text-brand-green-900"
                onClick={() => setStep(1)}
              >
                Atrás
              </button>
            ) : null}
            {step === 1 ? (
              <button
                type="button"
                className="telegram-cta flex-1"
                style={{ background: "var(--brand-green-900)", color: "white" }}
                onClick={() => setStep(2)}
              >
                Continuar
              </button>
            ) : (
              <button
                type="button"
                disabled={!dirty}
                className="telegram-cta flex-1 disabled:cursor-not-allowed disabled:opacity-50"
                style={{ background: "var(--brand-green-900)", color: "white" }}
                onClick={() => {
                  setFarm(draftDistrict, draftCrop);
                  setSavedNote(`Listo, ahora ves ${draftName}`);
                  window.setTimeout(() => setPickerOpen(false), 700);
                }}
              >
                Guardar chacra
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
