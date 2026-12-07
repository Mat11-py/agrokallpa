"use client";

import { useEffect, useState } from "react";
import { FarmOption } from "@/components/farm-option";
import { OtherCropDialog } from "@/components/other-crop-dialog";
import { useFarm } from "@/components/farm-provider";
import { CROPS, getCrop, type CropId } from "@/lib/crops";
import { DISTRICTS, getDistrict } from "@/lib/districts";

export function FarmPicker() {
  const { districtId, cropId, setFarm, pickerOpen, setPickerOpen } = useFarm();
  const [draftDistrict, setDraftDistrict] = useState(districtId);
  const [draftCrop, setDraftCrop] = useState<CropId>(cropId);
  const [savedNote, setSavedNote] = useState<string | null>(null);

  useEffect(() => {
    if (pickerOpen) {
      setDraftDistrict(districtId);
      setDraftCrop(cropId);
      setSavedNote(null);
    }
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
      <div className="card flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3 p-4 sm:p-5">
          <div>
            <h2 id="picker-title" className="text-lg font-extrabold">
              Tu chacra
            </h2>
            <p className="mt-1 text-sm text-ink-soft">Elige el distrito y el cultivo para ver el aviso de esta noche.</p>
          </div>
          <button
            type="button"
            className="rounded-xl border border-card-border px-3 py-1.5 text-sm font-extrabold transition-colors duration-150 hover:bg-brand-lime-soft"
            onClick={() => setPickerOpen(false)}
          >
            Cerrar
          </button>
        </div>

        <div className="flex-1 overflow-auto px-4 pb-3 sm:px-5">
          <p className="text-sm font-extrabold">Distrito</p>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {DISTRICTS.map((item) => (
              <FarmOption key={item.id} selected={item.id === draftDistrict} onSelect={() => setDraftDistrict(item.id)}>
                <span className="block pr-5 text-sm font-extrabold">{item.name}</span>
                <span className="mt-1 block text-xs font-semibold text-ink-soft">{item.elevationM} m</span>
              </FarmOption>
            ))}
          </div>

          <p className="mt-4 text-sm font-extrabold">Cultivo</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {CROPS.map((item) => (
              <FarmOption
                key={item.id}
                selected={item.id === draftCrop}
                onSelect={() => setDraftCrop(item.id)}
                className="min-h-[5.5rem] p-3"
              >
                <span className="block pr-5 text-sm font-extrabold">{item.name}</span>
                <span className="mt-2 block text-xs font-semibold text-ink-soft">{item.watches}</span>
              </FarmOption>
            ))}
          </div>

          <div className="mt-3">
            <OtherCropDialog districtId={draftDistrict} />
          </div>
        </div>

        <div className="border-t border-card-border bg-cream/80 p-4 sm:p-5">
          <p className="text-sm font-extrabold text-brand-green-900">
            Tu chacra: {draftName} · {draftCropName}
          </p>
          {savedNote ? <p className="mt-1 text-sm font-semibold text-ink-soft">{savedNote}</p> : null}
          <button
            type="button"
            disabled={!dirty}
            className="telegram-cta mt-3 w-full disabled:cursor-not-allowed disabled:opacity-50"
            style={{ background: "var(--brand-green-900)", color: "white" }}
            onClick={() => {
              setFarm(draftDistrict, draftCrop);
              setSavedNote(`Listo, ahora ves ${draftName}`);
              window.setTimeout(() => setPickerOpen(false), 700);
            }}
          >
            Guardar chacra
          </button>
        </div>
      </div>
    </div>
  );
}
