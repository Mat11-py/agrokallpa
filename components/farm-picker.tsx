"use client";

import { useEffect, useState } from "react";
import { OtherCropDialog } from "@/components/other-crop-dialog";
import { useFarm } from "@/components/farm-provider";
import { CROPS, type CropId } from "@/lib/crops";
import { DISTRICTS } from "@/lib/districts";

export function FarmPicker() {
  const { districtId, cropId, setFarm, pickerOpen, setPickerOpen } = useFarm();
  const [draftDistrict, setDraftDistrict] = useState(districtId);
  const [draftCrop, setDraftCrop] = useState<CropId>(cropId);

  useEffect(() => {
    if (pickerOpen) {
      setDraftDistrict(districtId);
      setDraftCrop(cropId);
    }
  }, [pickerOpen, districtId, cropId]);

  if (!pickerOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[rgb(20_48_27/0.35)] p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="picker-title">
      <div className="card max-h-[90vh] w-full max-w-xl overflow-auto rounded-t-2xl p-4 sm:rounded-2xl sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="picker-title" className="text-lg font-extrabold">
              Tu chacra
            </h2>
            <p className="mt-1 text-sm text-ink-soft">Elige el distrito y el cultivo para ver el aviso de esta noche.</p>
          </div>
          <button type="button" className="rounded-xl border border-card-border px-3 py-1.5 text-sm font-extrabold" onClick={() => setPickerOpen(false)}>
            Cerrar
          </button>
        </div>

        <p className="mt-4 text-sm font-extrabold">Distrito</p>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {DISTRICTS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={item.id === draftDistrict}
              className={`rounded-xl border px-2 py-2 text-left transition-colors duration-150 ${
                item.id === draftDistrict
                  ? "border-brand-lime-500 bg-brand-lime-soft text-brand-green-900"
                  : "border-card-border bg-card text-ink"
              }`}
              onClick={() => setDraftDistrict(item.id)}
            >
              <span className="block text-sm font-extrabold">{item.name}</span>
              <span className="block text-xs font-semibold text-ink-soft">{item.elevationM} m</span>
            </button>
          ))}
        </div>

        <p className="mt-4 text-sm font-extrabold">Cultivo</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {CROPS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={item.id === draftCrop}
              className={`rounded-xl border px-3 py-2 text-left text-sm font-extrabold transition-colors duration-150 ${
                item.id === draftCrop
                  ? "border-brand-lime-500 bg-brand-lime-soft text-brand-green-900"
                  : "border-card-border bg-card text-ink"
              }`}
              onClick={() => setDraftCrop(item.id)}
            >
              {item.name}
            </button>
          ))}
        </div>

        <div className="mt-3">
          <OtherCropDialog districtId={draftDistrict} />
        </div>

        <button
          type="button"
          className="telegram-cta mt-5 w-full"
          style={{ background: "var(--brand-green-900)", color: "white" }}
          onClick={() => {
            setFarm(draftDistrict, draftCrop);
            setPickerOpen(false);
          }}
        >
          Guardar chacra
        </button>
      </div>
    </div>
  );
}
