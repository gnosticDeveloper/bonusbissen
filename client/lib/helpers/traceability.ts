import type { AuditFilters, AuditRecord, TransactionSummary } from "../types/traceability";
import { formatMoney, formatNumber } from "@/lib/helpers/format";

export function auditQuery(filters: AuditFilters): string {
  const params = new URLSearchParams();
  if (filters.originatingUserId) params.set("originatingUserId", filters.originatingUserId);
  if (filters.affectedUserId) params.set("affectedUserId", filters.affectedUserId);
  if (filters.operationType) params.set("operationType", filters.operationType);
  return params.toString();
}

const signedPoints = (value: number) => `${value > 0 ? "+" : ""}${formatNumber(value)} puntos`;

function transactionContext(transaction: TransactionSummary | null): string[] {
  if (!transaction) return [];
  return [
    transaction.reward && `Recompensa: ${transaction.reward.title ?? "Nombre no disponible"}`,
    transaction.program && `Programa: ${transaction.program.name ?? "Nombre no disponible"}`,
    transaction.storefront && `Sucursal: ${transaction.storefront.name ?? "Nombre no disponible"}`,
  ].filter((line): line is string => Boolean(line));
}

const roleLabel = (role: string | null) => (role === "ADMIN" ? "administrador" : role === "CASHIER" ? "cajero" : "rol no disponible");

const expirationLabel = (months: number | null) => (months === null ? "sin vencimiento" : `${months} ${months === 1 ? "mes" : "meses"}`);

const programLine = (program: { name: string | null } | null) => (program ? [`Programa: ${program.name ?? "Nombre no disponible"}`] : []);

function purchaseAmount(amount: string | null, currency: string | null): string | null {
  if (!amount) return null;
  const value = Number(amount);
  if (!Number.isFinite(value)) return currency ? `${amount} ${currency}` : amount;
  return currency ? formatMoney(value, currency) : formatNumber(value);
}

function purchaseContext(details: { orderId: string | null; amount: string | null; currency: string | null; program: { name: string | null } | null }): string[] {
  const amount = purchaseAmount(details.amount, details.currency);
  return [
    ...(details.orderId ? [`Pedido: ${details.orderId}`] : []),
    ...(amount ? [`Monto: ${amount}`] : []),
    ...programLine(details.program),
  ];
}

function storefrontList(storefronts: { name: string | null }[]): string {
  return storefronts.map((storefront) => storefront.name ?? "Nombre no disponible").join(", ");
}

/** Describes a "before → after" change, or null when the value didn't change. */
function change(label: string, before: string, after: string): string | null {
  return before === after ? null : `${label}: ${before} → ${after}`;
}

export function auditDetailLines(record: AuditRecord): string[] {
  switch (record.operationType) {
    case "SESSION_REVOKE":
      return ["Se revocaron todas las sesiones del usuario afectado."];
    case "STAFF_CREATE": {
      const { role, organization, storefront } = record.details;
      return [
        `Se incorporó al usuario al personal como ${roleLabel(role)}.`,
        ...(organization ? [`Negocio: ${organization.name ?? "Nombre no disponible"}`] : []),
        ...(storefront ? [`Sucursal: ${storefront.name ?? "Nombre no disponible"}`] : []),
      ];
    }
    case "USER_CREATE":
      return [`Se creó la cuenta ${record.details.username ?? "(usuario no disponible)"}.`];
    case "POINTS_GRANT": {
      const { points: amount, program, storefront, note } = record.details;
      return [
        `Movimiento: ${signedPoints(amount)}.`,
        ...(program ? [`Programa: ${program.name ?? "Nombre no disponible"}`] : []),
        ...(storefront ? [`Sucursal: ${storefront.name ?? "Nombre no disponible"}`] : []),
        ...(note ? [`Nota: ${note}`] : []),
      ];
    }
    case "POINTS_CORRECTION":
      return [
        `Ajuste sobre el movimiento original: ${signedPoints(record.details.points)} (no es el saldo final).`,
        ...transactionContext(record.details.transaction),
        ...(record.details.note ? [`Motivo: ${record.details.note}`] : []),
      ];
    case "REWARD_CLAIM":
      return [
        `Se solicitó la recompensa «${record.details.reward?.title ?? "Nombre no disponible"}».`,
        `Costo descontado: ${formatNumber(record.details.costPoints)} puntos. Pendiente de entrega.`,
        ...(record.details.program ? [`Programa: ${record.details.program.name ?? "Nombre no disponible"}`] : []),
      ];
    case "EXCHANGE_VERIFY":
      return [
        "Se verificó el código; esto no confirma la entrega ni modifica los puntos.",
        ...(record.details.code ? [`Código: ${record.details.code}`] : []),
        ...transactionContext(record.details.transaction),
      ];
    case "EXCHANGE_APPROVE":
      return [
        `Se confirmó la entrega de un canje de ${formatNumber(record.details.points)} puntos. No se sumaron puntos.`,
        ...transactionContext(record.details.transaction),
      ];
    case "EXCHANGE_CANCEL":
      return [
        "El personal canceló el canje.",
        record.details.refunded ? `Se devolvieron ${formatNumber(record.details.points)} puntos.` : `Sin devolución de puntos. Costo del canje: ${formatNumber(record.details.points)} puntos.`,
        ...transactionContext(record.details.transaction),
      ];
    case "EXCHANGE_USER_CANCEL":
      return [
        `El cliente canceló el canje y se le devolvieron ${formatNumber(record.details.points)} puntos.`,
        ...transactionContext(record.details.transaction),
      ];
    case "STAFF_ROLE_UPDATE":
      return [
        `Se cambió el rol de ${roleLabel(record.details.previousRole)} a ${roleLabel(record.details.newRole)}.`,
        "La persona tuvo que volver a iniciar sesión.",
      ];
    case "ONLINE_PURCHASE_GRANT":
      return [`Compra en la tienda online: ${signedPoints(record.details.points)}.`, ...purchaseContext(record.details)];
    case "ONLINE_PURCHASE_REFUND":
      return [
        `Reembolso de una compra en la tienda online: se descontaron ${formatNumber(record.details.points)} puntos.`,
        ...purchaseContext(record.details),
      ];
    case "STAFF_DEACTIVATE":
      return ["Se dio de baja a la persona del personal y se cerraron sus sesiones.", `Rol que tenía: ${roleLabel(record.details.role)}`];
    case "STAFF_STOREFRONTS_UPDATE": {
      const { action, storefronts } = record.details;
      const list = storefrontList(storefronts);
      if (action === "attach") return [`Se le asignaron sucursales: ${list || "nombres no disponibles"}.`];
      if (action === "detach") return [`Se le quitaron sucursales: ${list || "nombres no disponibles"}.`];
      return ["Se cambiaron las sucursales asignadas.", ...(list ? [`Sucursales: ${list}`] : [])];
    }
    case "USER_UPDATE": {
      const { previousName, name, previousEmail, email } = record.details;
      const lines = [
        change("Nombre", previousName ?? "sin nombre", name ?? "sin nombre"),
        change("Email", previousEmail ?? "sin email", email ?? "sin email"),
      ].filter((line): line is string => line !== null);
      return ["Se modificaron los datos de la cuenta.", ...lines];
    }
    case "USER_DEACTIVATE":
      return ["Se desactivó la cuenta del usuario y se cerraron sus sesiones."];
    case "USER_REACTIVATE":
      return ["Se reactivó la cuenta del usuario."];
    case "PASSWORD_CHANGE":
      return ["El usuario cambió su contraseña."];
    case "POINT_PROGRAM_UPDATE": {
      const { program, previousName, name, previousActive, active, previousExpirationMonths, expirationMonths } = record.details;
      const lines = [
        change("Nombre", previousName ?? "sin nombre", name ?? "sin nombre"),
        change("Estado", previousActive ? "activo" : "inactivo", active ? "activo" : "inactivo"),
        change("Vencimiento de puntos", expirationLabel(previousExpirationMonths), expirationLabel(expirationMonths)),
      ].filter((line): line is string => line !== null);
      return ["Se modificó la configuración del programa.", ...programLine(program), ...lines];
    }
    case "PROGRAM_STOREFRONTS_UPDATE": {
      const { program, action, storefronts } = record.details;
      const list = storefrontList(storefronts) || "nombres no disponibles";
      const summary =
        action === "attach"
          ? `Se sumaron sucursales al programa: ${list}.`
          : action === "detach"
            ? `Se quitaron sucursales del programa: ${list}.`
            : `Se cambiaron las sucursales del programa: ${list}.`;
      return [summary, ...programLine(program)];
    }
    case "ORGANIZATION_DEACTIVATE":
      return [
        "Se dio de baja el negocio y se cerraron las sesiones de su personal.",
        ...(record.details.organization ? [`Negocio: ${record.details.organization.name ?? "Nombre no disponible"}`] : []),
      ];
  }
}

export function sortAuditRecords(records: AuditRecord[]): AuditRecord[] {
  return [...records].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.operationId.localeCompare(a.operationId));
}
