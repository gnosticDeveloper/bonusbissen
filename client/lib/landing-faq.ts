export interface FaqEntry {
  question: string;
  answer: string;
}

/** Preguntas frecuentes de la landing (`/`). Agregá entradas acá; el acordeón las muestra en este orden. */
export const landingFaq: FaqEntry[] = [
  {
    question: "¿Qué es BonusBissen?",
    answer:
      "BonusBissen es una plataforma de fidelización para negocios: tus clientes suman puntos con cada visita y los canjean por recompensas que vos elegís. (Respuesta provisoria.)",
  },
];
