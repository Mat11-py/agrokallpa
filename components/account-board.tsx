"use client";

import { useEffect, useState } from "react";
import { cropArtFor } from "@/components/crop-art";
import { DistrictChooser } from "@/components/district-chooser";
import { FarmOption } from "@/components/farm-option";
import { OtherCropDialog } from "@/components/other-crop-dialog";
import { useFarm } from "@/components/farm-provider";
import { CROPS, getCrop, type CropId } from "@/lib/crops";
import { getDistrict } from "@/lib/districts";
import { isValidNickname, nicknameHelp, normalizeNickname } from "@/lib/nickname";
import { writeLocalNickname } from "@/lib/farm-storage";

export function AccountBoard() {
  const { districtId, cropId, setFarm, nickname, setNickname } = useFarm();
  const [draftDistrict, setDraftDistrict] = useState(districtId);
  const [draftCrop, setDraftCrop] = useState<CropId>(cropId);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(nickname);
  const [savedNote, setSavedNote] = useState<string | null>(null);

  useEffect(() => {
    setDraftDistrict(districtId);
    setDraftCrop(cropId);
  }, [districtId, cropId]);

  useEffect(() => {
    if (!editingName) setNameDraft(nickname);
  }, [nickname, editingName]);

  const dirty = draftDistrict !== districtId || draftCrop !== cropId;
  const initial = (nickname || "A").trim().charAt(0).toUpperCase();
  const nameHelp = nicknameHelp(nameDraft);
  const nameValid = isValidNickname(nameDraft);

  function startEditName() {
    setNameDraft(nickname);
    setEditingName(true);
    setSavedNote(null);
  }

  function cancelEditName() {
    setNameDraft(nickname);
    setEditingName(false);
  }

  function saveName() {
    if (!nameValid) return;
    const next = normalizeNickname(nameDraft);
    writeLocalNickname(next);
    setNickname(next);
    setEditingName(false);
  }

  function discardFarmChanges() {
    setDraftDistrict(districtId);
    setDraftCrop(cropId);
    setSavedNote(null);
  }

  function saveFarmChanges() {
    setFarm(draftDistrict, draftCrop);
    const d = getDistrict(draftDistrict);
    const c = getCrop(draftCrop);
    setSavedNote(`Listo, ahora ves ${d.name} · ${c.name}`);
  }

  return (
    <main id="contenido" className="mx-auto w-full max-w-[1200px] px-4 py-5 sm:py-8">
      <h1 className="text-2xl font-extrabold tracking-tight">Mi cuenta</h1>
      <p className="mt-1 text-sm text-ink-soft">Tu perfil y tu chacra.</p>

      <section className="card mt-5 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:gap-5 sm:p-6">
        <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-brand-green-900 text-2xl font-extrabold text-white">
          {initial}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-extrabold uppercase tracking-wide text-ink-soft">Tu perfil</h2>
          {editingName ? (
            <div className="mt-2 flex flex-col gap-2">
              <label className="sr-only" htmlFor="cuenta-nombre">
                Nombre
              </label>
              <input
                id="cuenta-nombre"
                className="w-full max-w-md rounded-xl border border-card-border bg-cream px-3 py-2 text-lg font-extrabold text-ink"
                value={nameDraft}
                maxLength={30}
                autoComplete="nickname"
                onChange={(e) => setNameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    saveName();
                  }
                  if (e.key === "Escape") cancelEditName();
                }}
              />
              <p className="text-sm font-semibold text-ink-soft">
                {nameHelp || "Entre 2 y 30 letras. Sin números."}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="rounded-xl bg-brand-green-900 px-3 py-2 text-sm font-extrabold text-white disabled:opacity-50"
                  disabled={!nameValid}
                  onClick={saveName}
                >
                  Guardar
                </button>
                <button
                  type="button"
                  className="rounded-xl border border-card-border px-3 py-2 text-sm font-extrabold text-brand-green-900"
                  onClick={cancelEditName}
                >
                  Cancelar
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <p className="text-2xl font-extrabold tracking-tight text-brand-green-900">
                {nickname || "Sin nombre"}
              </p>
              <button
                type="button"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-card-border text-brand-green-900 hover:bg-brand-lime-soft"
                aria-label="Editar nombre"
                onClick={startEditName}
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
                </svg>
              </button>
            </div>
          )}
        </div>
      </section>

      <section className="card mt-4 p-5 sm:p-6">
        <h2 className="text-lg font-extrabold">Tu lugar</h2>
        <p className="mt-1 text-sm text-ink-soft">Elige el pueblo más cercano a tu chacra.</p>
        <div className="mt-4 h-auto min-h-[320px] lg:h-[420px]">
          <DistrictChooser
            selectedId={draftDistrict}
            onSelect={(id) => {
              setDraftDistrict(id);
              setSavedNote(null);
            }}
            fill
          />
        </div>
      </section>

      <section className="card mt-4 p-5 sm:p-6">
        <h2 className="text-lg font-extrabold">Tu cultivo</h2>
        <p className="mt-1 text-sm text-ink-soft">Solo calculamos avisos para estos tres cultivos.</p>
        <div className="mx-auto mt-4 grid max-w-3xl grid-cols-2 gap-4">
          {CROPS.map((item) => {
            const Art = cropArtFor(item.id);
            return (
              <FarmOption
                key={item.id}
                selected={item.id === draftCrop}
                onSelect={() => {
                  setDraftCrop(item.id);
                  setSavedNote(null);
                }}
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
      </section>

      {savedNote ? (
        <p className="mt-4 rounded-xl border border-brand-lime-500/40 bg-brand-lime-soft px-4 py-3 text-sm font-extrabold text-brand-green-900" role="status">
          {savedNote}
        </p>
      ) : null}

      <p className="mt-6 text-center text-xs font-semibold text-ink-soft">
        Guardamos solo tu nombre y tu chacra. No pedimos teléfono ni correo.
      </p>

      {dirty ? (
        <div
          className="fixed inset-x-0 z-40 border-t border-card-border bg-card/95 px-4 py-3 shadow-[0_-4px_20px_rgb(20_48_27_/_0.08)] backdrop-blur-sm bottom-[calc(var(--bottom-nav)+env(safe-area-inset-bottom))] lg:bottom-0"
          role="status"
        >
          <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm font-extrabold text-brand-green-900">Tienes cambios sin guardar</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="rounded-xl border border-card-border px-4 py-2.5 text-sm font-extrabold text-brand-green-900"
                onClick={discardFarmChanges}
              >
                Descartar
              </button>
              <button
                type="button"
                className="rounded-xl bg-brand-green-900 px-4 py-2.5 text-sm font-extrabold text-white"
                onClick={saveFarmChanges}
              >
                Guardar cambios
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {dirty ? <div className="h-24 lg:h-16" aria-hidden /> : null}
    </main>
  );
}
