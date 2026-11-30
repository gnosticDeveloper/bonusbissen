export interface FaqEntry {
  question: string;
  answer: string;
}

/** Preguntas frecuentes de la landing (`/`). Agregá entradas acá; el acordeón las muestra en este orden. */
export const landingFaq: FaqEntry[] = [
  {
    question: "¿Necesito instalar algún programa?",
    answer:
      "Sin definir.",
  },
  {
    question: "¿Puedo elegir mis propias recompensas?",
    answer:
      "Sin definir.",
  },
  {
    question: "¿Cómo se incorpora a mi negocio?",
    answer:
      "Sin definir.",
  },
  {
    question: "¿Cuánto cuesta el servicio?",
    answer:
      "Sin definir.",
  },
  {
    question: "¿Qué soporte recibo?",
    answer:
      "Sin definir.",
  },
];
