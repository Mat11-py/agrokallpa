"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { isValidNickname, nicknameHelp, normalizeNickname } from "@/lib/nickname";

const GREETING = "¡Hola! Soy Kallpa. ¿Cómo te llamamos?";

type Props = {
  value: string;
  onChange: (value: string) => void;
  onReady: (nickname: string) => void;
};

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  return reduced;
}

function useTypewriter(full: string, active: boolean, reduced: boolean) {
  const [text, setText] = useState(reduced || !active ? full : "");
  useEffect(() => {
    if (reduced || !active) {
      setText(full);
      return;
    }
    setText("");
    let i = 0;
    const id = window.setInterval(() => {
      i += 1;
      setText(full.slice(0, i));
      if (i >= full.length) window.clearInterval(id);
    }, 28);
    return () => window.clearInterval(id);
  }, [full, active, reduced]);
  return text;
}

export function KallpaNameStep({ value, onChange, onReady }: Props) {
  const inputId = useId();
  const helpId = useId();
  const reduced = useReducedMotion();
  const [bubbleOn, setBubbleOn] = useState(reduced);
  const [idle, setIdle] = useState(reduced);
  const [celebrating, setCelebrating] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const typed = useTypewriter(GREETING, bubbleOn, reduced);
  const help = nicknameHelp(value);
  const valid = isValidNickname(value);
  const nick = normalizeNickname(value);
  const bubbleText = nick.length >= 2 && !help ? `¡Mucho gusto, ${nick}!` : typed;

  useEffect(() => {
    if (reduced) {
      setBubbleOn(true);
      setIdle(true);
      return;
    }
    const bubbleTimer = window.setTimeout(() => setBubbleOn(true), 300);
    const idleTimer = window.setTimeout(() => setIdle(true), 600);
    return () => {
      window.clearTimeout(bubbleTimer);
      window.clearTimeout(idleTimer);
    };
  }, [reduced]);

  useEffect(() => {
    const id = window.setTimeout(() => inputRef.current?.focus(), reduced ? 0 : 700);
    return () => window.clearTimeout(id);
  }, [reduced]);

  function submit() {
    if (!valid || celebrating) return;
    const name = normalizeNickname(value);
    if (reduced) {
      onReady(name);
      return;
    }
    setCelebrating(true);
    window.setTimeout(() => onReady(name), 420);
  }

  const listening = !celebrating && idle && !reduced && nick.length > 0;

  return (
    <div className="flex h-full min-h-0 flex-col items-center justify-center gap-6 lg:flex-row lg:items-center lg:justify-center lg:gap-10">
      <div className={`kallpa-stage mx-auto w-auto max-w-full ${celebrating ? "kallpa-celebrate" : reduced ? "" : "kallpa-enter"}`}>
        <div
          className={
            !celebrating && idle && !reduced
              ? `kallpa-idle${listening ? " is-listening" : ""}`
              : undefined
          }
        >
          <Image
            src="/brand/mascota-agrokallpa.webp"
            alt="Kallpa, el asistente de AgroKallpa"
            width={720}
            height={900}
            priority
            className="h-[200px] w-auto object-contain lg:h-[360px]"
          />
        </div>
        {!reduced ? (
          <span
            className={`kallpa-shadow${listening ? " is-listening" : ""}${celebrating ? " is-celebrating" : ""}`}
            aria-hidden
          />
        ) : null}
      </div>

      <div className={`w-full max-w-md ${bubbleOn || reduced ? "kallpa-bubble" : "opacity-0"}`}>
        <div
          className="rounded-2xl rounded-tl-md border border-card-border bg-card px-4 py-3 text-base font-extrabold text-brand-green-900 shadow-[var(--shadow-card)]"
          aria-live="polite"
        >
          {bubbleText}
          {!reduced && bubbleOn && nick.length < 2 && typed.length < GREETING.length ? (
            <span className="ml-0.5 inline-block w-2 animate-pulse" aria-hidden>
              |
            </span>
          ) : null}
        </div>

        <form
          className="mt-4 flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <label htmlFor={inputId} className="sr-only">
            ¿Cómo te llamamos?
          </label>
          <input
            ref={inputRef}
            id={inputId}
            name="nickname"
            autoComplete="nickname"
            maxLength={30}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Ej.: Don Eladio"
            aria-invalid={value.length > 0 && !valid}
            aria-describedby={help ? helpId : undefined}
            className="w-full rounded-xl border border-card-border bg-cream px-4 py-3 text-base font-extrabold text-ink outline-none focus-visible:outline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-lime-500"
          />
          {help ? (
            <p id={helpId} className="text-sm font-semibold text-ink-soft">
              {help}
            </p>
          ) : (
            <p className="text-sm font-semibold text-ink-soft">Entre 2 y 30 letras. Sin números.</p>
          )}
          <button type="submit" className="telegram-cta mt-2" style={{ background: "var(--brand-green-900)", color: "white" }} disabled={!valid || celebrating}>
            Listo
          </button>
        </form>
      </div>
    </div>
  );
}
