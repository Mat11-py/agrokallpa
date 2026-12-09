import type { Level } from "@/lib/types";

/** Escala única del sitio y Telegram. */
export const SEMAFORO_LABEL: Record<Level, string> = {
  verde: "Sin riesgo",
  amarillo: "Atento",
  rojo: "Peligro",
};

export const SEMAFORO_COLOR: Record<Level, string> = {
  verde: "#1E8E3E",
  amarillo: "#F2B600",
  rojo: "#D93025",
};

export const GLOSSARY = {
  helada:
    "Cuando el frío de la madrugada congela el agua dentro de las hojas y las quema.",
  "lo-mas-frio":
    "La temperatura más baja que tendrá el aire esta noche, a la altura de una persona.",
  "en-las-hojas":
    "Las hojas se enfrían más que el aire en noches despejadas. Por eso miramos este número para la helada.",
  "humedad-alta":
    "Cuando el aire está casi saturado de agua (90 % o más). Si dura muchas horas, el hongo crece.",
  rancha: "El hongo que más ataca a tu cultivo cuando hay mucha humedad.",
  "moho-gris": "El hongo que más ataca a tu cultivo cuando hay mucha humedad.",
  antracnosis: "El hongo que más ataca a tu cultivo cuando hay mucha humedad.",
  "frio-madrugada":
    "La temperatura más baja de la próxima noche en cada lugar. Azul y morado: riesgo de helada.",
  "prob-lluvia":
    "Viene del pronóstico global; cuenta cualquier lluvia, aunque sea poca.",
  lluvia:
    "Viene del pronóstico global; cuenta cualquier lluvia, aunque sea poca.",
  temperatura: "Qué tan caliente o frío estará el aire a la hora elegida.",
  humedad: "Cuánta agua hay en el aire. Azul fuerte: muy húmedo, el hongo crece.",
  viento: "Qué tan fuerte sopla. Las líneas blancas muestran hacia dónde va.",
  comparar: "A la izquierda, el pronóstico mundial; a la derecha, el nuestro a 3 km. Mueve la barra.",
  "sin-riesgo-helada": "Esta noche no hará tanto frío como para dañar tu cultivo.",
  "atento-helada": "Puede hacer mucho frío en la madrugada. Revisa tus plantas antes de las 5 a. m.",
  "peligro-helada": "Es probable que hiele en la madrugada y tu cultivo se dañe. Protégelo esta tarde.",
  "sin-riesgo-hongo": "Las próximas horas no estarán tan húmedas como para que crezca el hongo.",
  "atento-hongo": "Habrá varias horas húmedas seguidas. Revisa las hojas en los próximos días.",
  "peligro-hongo": "Muchas horas húmedas seguidas: condiciones ideales para el hongo.",
} as const;

export type GlossaryTerm = keyof typeof GLOSSARY;

export function levelHelpTerm(kind: "helada" | "hongo", level: Level): GlossaryTerm {
  const prefix = level === "verde" ? "sin-riesgo" : level === "amarillo" ? "atento" : "peligro";
  return `${prefix}-${kind}` as GlossaryTerm;
}

export function pathogenTerm(name: string): GlossaryTerm {
  const n = name.toLowerCase();
  if (n.includes("rancha")) return "rancha";
  if (n.includes("moho")) return "moho-gris";
  return "antracnosis";
}
