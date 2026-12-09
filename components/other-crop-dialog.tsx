"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  districtId: string;
  variant?: "link" | "card";
};

export function OtherCropDialog({ districtId, variant = "link" }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [crop, setCrop] = useState("");
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");

  function open() {
    setStatus("idle");
    dialogRef.current?.showModal();
  }

  function close() {
    dialogRef.current?.close();
  }

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    function onClick(e: MouseEvent) {
      if (e.target === el) close();
    }
    el.addEventListener("click", onClick);
    return () => el.removeEventListener("click", onClick);
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!crop.trim()) return;
    setStatus("saving");
    try {
      const res = await fetch("/api/suggest-crop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ crop: crop.trim(), district_id: districtId }),
      });
      if (!res.ok) throw new Error("save");
      setStatus("saved");
      setCrop("");
    } catch {
      setStatus("error");
    }
  }

  return (
    <>
      {variant === "card" ? (
        <button
          type="button"
          onClick={open}
          className="farm-option relative flex h-full min-h-[16rem] w-full flex-col overflow-hidden p-0 text-center sm:min-h-[18rem]"
        >
          <span className="flex h-[9rem] w-full shrink-0 items-center justify-center bg-brand-lime-soft/50 sm:h-[10.5rem]">
            <span className="text-6xl font-light leading-none text-brand-green-900">+</span>
          </span>
          <span className="flex flex-1 flex-col items-center justify-center gap-1 px-4 py-3">
            <span className="text-lg font-extrabold text-brand-green-900">Otro cultivo</span>
            <span className="text-sm font-semibold text-ink-soft">Sugerir para más adelante</span>
          </span>
        </button>
      ) : (
        <button type="button" className="text-sm font-bold text-brand-green-900 underline underline-offset-4" onClick={open}>
          ¿Otro cultivo?
        </button>
      )}
      <dialog
        ref={dialogRef}
        className="fixed left-1/2 top-[12vh] m-0 w-[min(28rem,calc(100%-2rem))] -translate-x-1/2 rounded-2xl border-0 bg-card p-0 text-ink shadow-[var(--shadow-card)] open:flex open:flex-col backdrop:bg-[rgb(20_48_27_/_0.45)]"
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
              maxLength={80}
            />
          </label>
          <p className="text-xs text-ink-soft">Distrito actual: {districtId}</p>
          {status === "saved" ? (
            <p className="text-sm font-bold text-brand-green-900" role="status">
              Sugerencia guardada. No hay cálculo para ese cultivo.
            </p>
          ) : null}
          {status === "error" ? (
            <p className="text-sm font-bold text-[color:var(--semaforo-rojo)]" role="alert">
              No se pudo guardar. Revisa la conexión e inténtalo de nuevo.
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <button type="button" className="rounded-lg px-3 py-2 text-sm font-bold" onClick={close}>
              Cerrar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-brand-green-900 px-3 py-2 text-sm font-extrabold text-white disabled:opacity-60"
              disabled={status === "saving"}
            >
              {status === "saving" ? "Guardando…" : "Enviar sugerencia"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
