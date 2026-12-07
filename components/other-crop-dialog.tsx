"use client";

import { useRef, useState } from "react";

export function OtherCropDialog({ districtId }: { districtId: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [crop, setCrop] = useState("");
  const [saved, setSaved] = useState(false);

  function open() {
    setSaved(false);
    dialogRef.current?.showModal();
  }

  function close() {
    dialogRef.current?.close();
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!crop.trim()) return;
    setSaved(true);
  }

  return (
    <>
      <button type="button" className="text-sm font-bold text-brand-green-900 underline underline-offset-4" onClick={open}>
        ¿Otro cultivo?
      </button>
      <dialog
        ref={dialogRef}
        className="w-[min(28rem,calc(100%-2rem))] rounded-2xl border-0 bg-snow p-0 text-ink shadow-[var(--shadow)] backdrop:bg-[rgb(0_84_12_/_0.45)]"
        aria-labelledby="otro-cultivo-title"
      >
        <form onSubmit={submit} className="flex flex-col gap-4 p-5">
          <h2 id="otro-cultivo-title" className="text-lg font-extrabold">
            Sugerir otro cultivo
          </h2>
          <p className="text-sm leading-relaxed text-ink-soft">
            Guardamos la sugerencia para más adelante. Hoy no calculamos semáforos de cultivos fuera de papa, flores y palta.
          </p>
          <label className="flex flex-col gap-1 text-sm font-bold">
            Cultivo
            <input
              className="field"
              name="crop"
              value={crop}
              onChange={(e) => setCrop(e.target.value)}
              placeholder="Ejemplo: maíz choclo"
              required
            />
          </label>
          <p className="text-xs text-ink-soft">Distrito actual: {districtId}</p>
          {saved ? (
            <p className="text-sm font-bold text-brand-green-900" role="status">
              Sugerencia anotada en esta vista de ejemplo. El guardado real llega con Supabase.
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <button type="button" className="rounded-lg px-3 py-2 text-sm font-bold" onClick={close}>
              Cerrar
            </button>
            <button type="submit" className="rounded-lg bg-brand-green-900 px-3 py-2 text-sm font-extrabold text-snow">
              Enviar sugerencia
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
