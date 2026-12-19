export interface FaqEntry {
  question: string;
  answer: string;
}

/** Preguntas frecuentes de la landing (`/`). Agregár entradas acá; el acordeón las muestra en este orden. */
export const landingFaq: FaqEntry[] = [
  {
    question: "¿Necesito instalar algún programa?",
    answer:
      "No. Entrás al panel desde el navegador, en la compu o en el celular.",
  },
  {
    question: "¿Puedo elegir mis propias recompensas?",
    answer:
      'Sí. En "Gestionar recompensas" creás todas las que quieras, cada una con su título, descripción, imagen y los puntos que cuesta.',
  },
  {
    question: "¿Cuánto cuesta el servicio?",
    answer:
      'Depende del plan que elijas. Los precios y lo que incluye cada uno están más abajo, en la sección "Planes".',
  },
  {
    question: "¿Qué medios de pago aceptan?",
    answer: "Cobramos con Mercado Pago.",
  },
  {
    question: "¿Qué soporte recibo?",
    answer:
      "Te acompañamos de punta a punta: desde las dudas que tengas antes de arrancar hasta cuando tu tienda de puntos o tu menú ya estén funcionando. Siempre podes escribinos a info@glauxlabs.studio o mandarnos un mensaje por cualquiera de nuestras redes.",
  },
];
