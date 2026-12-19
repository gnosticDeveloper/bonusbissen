import type { ReactNode } from "react";
import { Tooltip } from "@/components/tooltip";

function TablesGuide() {
  return (
    <div className="space-y-4 text-sm leading-relaxed text-foreground/80">
      <section className="space-y-1">
        <h3 className="font-semibold text-foreground">Para qué sirve</h3>
        <p>
          Acá cargás las mesas de este local. Cada mesa tiene su propio código QR: el cliente lo escanea desde la mesa, abre el menú digital y, cuando
          paga, su pedido queda registrado con el número de esa mesa. Así el equipo sabe adónde llevarlo.
        </p>
      </section>
      <section className="space-y-1">
        <h3 className="font-semibold text-foreground">Número, nombre y nota</h3>
        <p>
          El <strong>número</strong> es lo que lleva el QR y lo que aparece en los pedidos, por eso no se puede repetir en el mismo local. El{" "}
          <strong>nombre</strong> te ayuda a ubicarla, por ejemplo «Terraza 2». La <strong>nota</strong> es opcional y solo la ve tu equipo.
        </p>
      </section>
      <section className="space-y-1">
        <h3 className="font-semibold text-foreground">El código QR</h3>
        <p>
          Descargalo en PNG para imprimir en papel o en SVG si lo va a preparar una imprenta. Si le cambiás el número a una mesa, su QR anterior deja de
          corresponder: descargalo e imprimilo de nuevo.
        </p>
      </section>
      <section className="space-y-1">
        <h3 className="font-semibold text-foreground">Pedidos pendientes</h3>
        <p>
          Si una mesa tiene pedidos pagados que nadie del equipo confirmó todavía, la vas a ver marcada con la cantidad. Los pedidos guardan el número de
          mesa, no la mesa en sí: si cambiás un número, los pedidos anteriores siguen con el número viejo.
        </p>
      </section>
      <section className="space-y-1">
        <h3 className="font-semibold text-foreground">Quién puede cambiarlas</h3>
        <p>
          Solo los administradores crean y editan mesas. Los cajeros pueden verlas y descargar sus códigos QR. Por ahora las mesas no se pueden eliminar.
        </p>
      </section>
    </div>
  );
}

/** Title, the page's "?" explanation and, on the right, the page's actions. */
export function TablesHeader({ storefrontName, actions }: { storefrontName: string | null; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <h1 className="text-3xl font-semibold tracking-tighter sm:text-4xl">Mesas</h1>
          <Tooltip
            type="modal"
            label="Para qué sirve la pantalla de mesas"
            title="Cómo funcionan las mesas"
            description="Qué es cada dato de una mesa y para qué sirve su código QR."
            content={<TablesGuide />}
          />
        </div>
        <p className="mt-2 max-w-xl text-sm leading-6 text-foreground/80">
          Las mesas de {storefrontName ?? "tu local"}, cada una con su código QR para pedir desde el menú digital.
        </p>
      </div>
      {actions}
    </header>
  );
}
