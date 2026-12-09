/** Apodo del productor: letras y espacios, 2–30 caracteres. */

export function normalizeNickname(raw: string) {
  return raw.trim().replace(/\s+/g, " ");
}

export function nicknameHelp(raw: string): string | null {
  const t = normalizeNickname(raw);
  if (!t) return "Escribe cómo te llamamos (mínimo 2 letras).";
  if (t.length < 2) return "Escribe al menos 2 letras.";
  if (t.length > 30) return "Máximo 30 caracteres.";
  if (/[0-9]/.test(t)) return "Sin números, solo letras y espacios.";
  if (!/^[\p{L}][\p{L}\s.'’-]*$/u.test(t)) return "Sin símbolos raros: solo letras y espacios.";
  return null;
}

export function isValidNickname(raw: string) {
  return nicknameHelp(raw) === null;
}
