# Guía de integración: webhook de compras (BonusBissen)

Esta guía es para desarrolladores y agentes que quieren que la tienda online de un comercio **sume puntos automáticamente** cuando se confirma un pago. Se asume que ya tenés los dos valores que entrega BonusBissen al crear la integración:

| Valor | Para qué sirve | ¿Secreto? |
|---|---|---|
| `KEY_ID` | Identifica tu integración. Va en un header. | No |
| `SECRET` | Firma cada pedido. **Nunca** se envía. | **Sí** |

> El `SECRET` se muestra una sola vez al crear la integración. Si se perdió, hay que crear otra integración (el administrador puede revocar la anterior).

---

## 1. Cómo funciona (resumen)

1. El cliente paga en tu tienda.
2. **Cuando tu sistema confirma el pago**, tu servidor hace un `POST` firmado a BonusBissen con el pedido.
3. BonusBissen busca al cliente por su `identifier` (usuario, o email **verificado**) y le suma `floor(amount × puntosPorUnidad)` puntos.
4. Respondemos `200` con el resultado.

El llamado sale **de tu servidor**, nunca del navegador del cliente (el `SECRET` no puede estar en el frontend).

## 2. Endpoint

```
POST https://kenoma.cloud/webhooks/merchant
Content-Type: application/json
```

> `kenoma.cloud` es el entorno de pruebas. En producción la URL base cambia; el resto del contrato es idéntico.

### Headers

| Header | Valor |
|---|---|
| `Content-Type` | `application/json` |
| `X-BB-Key-Id` | Tu `KEY_ID` |
| `X-BB-Timestamp` | Segundos epoch (UTC) al momento de **enviar**. Tolerancia: ±5 minutos. |
| `X-BB-Signature` | HMAC-SHA256 en hexadecimal (ver sección 3) |

### Body

```json
{
  "orderId": "ORD-1001",
  "identifier": "ana",
  "amount": 1500.00,
  "currency": "ARS"
}
```

| Campo | Tipo | Reglas |
|---|---|---|
| `orderId` | string | Obligatorio, máx. 128 caracteres. Tu identificador único del pedido (ver idempotencia). |
| `identifier` | string | Obligatorio, máx. 320. **Nombre de usuario** del cliente en BonusBissen, o su **email verificado**. |
| `amount` | número | Obligatorio, `> 0` y `< 1.000.000.000`. Es el monto pagado en la moneda indicada. |
| `currency` | string | Obligatorio. Debe coincidir con la moneda de tu integración (ej. `ARS`); si no, `400`. |

**Puntos acreditados** = `floor(amount × pointsPerUnit)`. Ejemplo con `pointsPerUnit = 0.01`: `1500.00` → `15` puntos.

### Reembolsos y cancelaciones

Si un pago se cancela o se reembolsa (total o parcialmente), avisá a **la misma URL, con los mismos headers y la misma firma**, agregando `"event": "refund"`. Sin `event` (o con `"event": "paid"`) el body es una compra, como arriba.

```json
{
  "event": "refund",
  "orderId": "ORD-1001",
  "amount": 500.00,
  "currency": "ARS",
  "refundId": "RF-77"
}
```

| Campo | Tipo | Reglas |
|---|---|---|
| `event` | string | `"refund"`. Cualquier otro valor distinto de `"paid"` da `400`. |
| `orderId` | string | Obligatorio. El mismo `orderId` de la compra original. **No** hace falta enviar `identifier`: BonusBissen ya sabe a quién se le acreditaron los puntos. |
| `amount` | número | **Opcional (reembolso parcial).** Monto reembolsado. Si lo omitís, se reembolsa **todo lo que falte** del pedido. Si lo enviás, `currency` es obligatoria y debe coincidir con la de la integración. Un monto **mayor al que queda por reembolsar** del pedido se rechaza con `400` y no descuenta nada. |
| `refundId` | string | Máx. 128. Tu identificador de ese reembolso. **Obligatorio si enviás `amount`** (reembolso parcial; sin él, `400`): reenviar el mismo `refundId` nunca descuenta dos veces. En un reembolso total (sin `amount`) es opcional. |

**Puntos descontados:** proporcionales al monto reembolsado, acumulados y redondeados hacia abajo (el último reembolso siempre cierra el total exacto). Si el cliente ya gastó los puntos, su saldo puede quedar **negativo**. Los puntos que ya vencieron no se descuentan de nuevo. Un reembolso funciona aunque la suscripción del comercio esté vencida.

## 3. Firma

```
signature = hex( HMAC_SHA256( key = SECRET, message = timestamp + "." + bodyCrudo ) )
```

Reglas importantes:

- `bodyCrudo` son **los bytes exactos** que enviás. Firmá el string ya serializado y mandá ese mismo string; no lo vuelvas a serializar después de firmar (el orden de claves o los espacios cambiarían la firma).
- El `timestamp` del header es el mismo que usás en el mensaje.
- Firmá de nuevo en **cada reintento** (con un timestamp nuevo): un timestamp de más de 5 minutos se rechaza.
- La salida va en hexadecimal minúscula (64 caracteres).

### Ejemplo: bash + curl

```bash
KEY_ID="..."; SECRET="..."
BODY='{"orderId":"ORD-1001","identifier":"ana","amount":1500.00,"currency":"ARS"}'
TS="$(date +%s)"
SIG="$(printf '%s.%s' "$TS" "$BODY" | openssl dgst -sha256 -hmac "$SECRET" -hex | awk '{print $NF}')"

curl -i -X POST https://kenoma.cloud/webhooks/merchant \
  -H 'Content-Type: application/json' \
  -H "X-BB-Key-Id: $KEY_ID" \
  -H "X-BB-Timestamp: $TS" \
  -H "X-BB-Signature: $SIG" \
  --data-binary "$BODY"
```

### Ejemplo: Node.js

```js
import crypto from "node:crypto";

async function notificarCompra(pedido) {
  const body = JSON.stringify({
    orderId: pedido.id,
    identifier: pedido.usuarioBonusBissen,
    amount: pedido.total,
    currency: "ARS",
  });
  const ts = Math.floor(Date.now() / 1000).toString();
  const signature = crypto
    .createHmac("sha256", process.env.BB_SECRET)
    .update(`${ts}.${body}`)
    .digest("hex");

  return fetch("https://kenoma.cloud/webhooks/merchant", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-BB-Key-Id": process.env.BB_KEY_ID,
      "X-BB-Timestamp": ts,
      "X-BB-Signature": signature,
    },
    body, // el mismo string que se firmó
  });
}
```

### Ejemplo: Python

```python
import hashlib, hmac, json, os, time, requests

def notificar_compra(pedido):
    body = json.dumps(
        {"orderId": pedido["id"], "identifier": pedido["usuario"],
         "amount": pedido["total"], "currency": "ARS"},
        separators=(",", ":"),
    )
    ts = str(int(time.time()))
    sig = hmac.new(os.environ["BB_SECRET"].encode(), f"{ts}.{body}".encode(), hashlib.sha256).hexdigest()
    return requests.post(
        "https://kenoma.cloud/webhooks/merchant",
        data=body.encode(),  # los mismos bytes que se firmaron
        headers={
            "Content-Type": "application/json",
            "X-BB-Key-Id": os.environ["BB_KEY_ID"],
            "X-BB-Timestamp": ts,
            "X-BB-Signature": sig,
        },
        timeout=15,
    )
```

### Lotes (varias compras en una sola llamada)

Si tenés muchas notificaciones acumuladas, podés mandarlas juntas a **la misma URL, con los mismos headers y una sola firma sobre el body completo**. En vez de un pedido, el body lleva `orders`: una lista de hasta **300** pedidos, cada uno con la misma forma que arriba (compras y reembolsos pueden ir mezclados).

```json
{
  "orders": [
    { "orderId": "ORD-1001", "identifier": "ana", "amount": 1500.00, "currency": "ARS" },
    { "event": "refund", "orderId": "ORD-0990" }
  ]
}
```

La respuesta es `200` y trae **un resultado por pedido, en el mismo orden**, así sabés cuáles quedaron notificados:

```json
{
  "results": [
    { "orderId": "ORD-1001", "event": "paid", "status": "CREDITED", "points": 15, "error": null },
    { "orderId": "ORD-0990", "event": "refund", "status": "REFUNDED", "points": 4, "error": null }
  ],
  "processed": 2,
  "ignored": 0
}
```

- Cada pedido se procesa **por separado**: uno inválido no afecta a los demás. Queda con `status: "REJECTED"` y el motivo en `error`; los demás estados son los de la sección 4. Un reembolso de un pedido desconocido figura como `UNKNOWN_ORDER` dentro del lote (el lote igual responde `200`).
- **Solo se toman los primeros 300 pedidos.** Si mandás más, el resto **no se mira**: `ignored` dice cuántos fueron y tenés que reenviarlos en otro lote.
- Si la llamada falla por red o timeout, **reenviá el lote entero**: cada pedido es idempotente y los ya acreditados vuelven como `DUPLICATE`.
- Un body que supere los 128 KB se rechaza antes de llegar a BonusBissen (`413`); con 300 pedidos normales hay margen de sobra.

### Límite de uso

Cada integración puede enviar hasta **600 pedidos por minuto** (un lote de N pedidos cuenta como N). Pasado el límite la respuesta es `429` con el header `Retry-After` (segundos) y cuerpo `{"status":"RATE_LIMITED","points":0}`, y **no se procesa nada** de esa llamada. Esperá lo que indica `Retry-After` y reenviá. Es un límite pensado para ráfagas razonables; si necesitás más, avisanos.

## 4. Respuestas

Éxito (`200`), con cuerpo `{"status": "...", "points": N}`:

| `status` | Significado | Qué hacer |
|---|---|---|
| `CREDITED` | Se sumaron `points` puntos ahora. | Dar el pedido por notificado. |
| `DUPLICATE` | Ese `orderId` ya estaba acreditado; devuelve los mismos puntos. | Dar por notificado. No se suma dos veces. |
| `UNMATCHED` | No existe una cuenta de BonusBissen para ese `identifier`. **No se registró nada.** | Podés reenviar el mismo pedido más tarde, cuando el cliente tenga cuenta. |
| `IGNORED` | Notificación auténtica, pero no hay nada que acreditar. | Dar por notificado. |
| `REFUNDED` | Se descontaron `points` puntos ahora (puede ser `0`, p. ej. si la compra no sumó puntos). | Dar el reembolso por notificado. |

Errores:

| HTTP | Causa | ¿Reintentar? |
|---|---|---|
| `401` | `KEY_ID` desconocido o revocado, firma inválida, o timestamp fuera de ±5 min. (Todos se ven igual a propósito.) | No, salvo que sea el reloj: revisá la hora del servidor y la firma. |
| `404` | Reembolso de un `orderId` que BonusBissen no tiene (cuerpo `{"status":"UNKNOWN_ORDER","points":0}`). Puede pasar si el reembolso llega antes que la compra o si la compra nunca se acreditó. | Sí, con backoff: se resuelve cuando llegue la compra. Si nunca llegó, no hay nada que descontar. |
| `400` | Body inválido, faltan campos, monto fuera de rango, **moneda distinta a la de la integración** o un reembolso **mayor al monto que queda** de la compra. | No. Corregí el pedido. |
| `402` | La suscripción del comercio está vencida. | No hasta que el comercio regularice. Guardá el pedido y reintentá luego. |
| `408` / `425` | Temporal. | Sí, con backoff. |
| `429` | Superaste el límite de pedidos por minuto de tu integración. No se procesó nada. | Sí: esperá `Retry-After` segundos. |
| `5xx` o error de red/timeout | Falla temporal del servicio. | **Sí**, con backoff. |

## 5. Idempotencia y reintentos (lo más importante)

La entrega debe ser **al menos una vez**. El servidor deduplica por `(integración, orderId)`, así que **reenviar el mismo pedido es siempre seguro**: nunca suma puntos dos veces.

Recomendación para tu implementación:

0. En reembolsos, el repetido se detecta por `refundId` (parciales) o porque ya no queda monto por reembolsar (totales); devuelve `DUPLICATE`.
1. **Enviá desde donde verificás los pagos**, no desde el checkout. Cuando el pago pasa a "aprobado" en tu sistema (o en tu proveedor de cobro), encolá la notificación.
2. Persistí la notificación (tabla/cola) *antes* de enviarla. Así no se pierde si tu proceso se cae.
3. Marcá como entregada **solo** si recibiste `2xx`.
4. Ante red/`5xx`/`408`/`425`/`429`: reintentá con **backoff exponencial con jitter** (1 s, 2 s, 4 s … tope ~30 s), respetando `Retry-After` si viene. Usá el mismo `orderId`.
5. Ante otros `4xx`: no reintentes en bucle; es un error de datos o de credenciales. Dejalo en una lista de fallidos para revisar.
6. Si se cae el servicio, seguí acumulando pedidos y entregalos **en orden** cuando vuelva.
7. `orderId` debe ser **estable** por pedido (no uses un valor aleatorio por intento).

## 6. Probarlo rápido

Con la firma de la sección 3 (el ejemplo curl) deberías ver:

- Primera vez: `{"status":"CREDITED","points":15}`
- Repetir el mismo comando: `{"status":"DUPLICATE","points":15}`
- Con `identifier` inexistente: `{"status":"UNMATCHED","points":0}`
- Con la firma alterada: `401`.

Para probar un reembolso, con la misma firma y el body `{"event":"refund","orderId":"ORD-1001"}`: `{"status":"REFUNDED","points":15}`, y al repetirlo `{"status":"DUPLICATE","points":0}`.

Para verificar que el servicio está vivo sin crear nada, un `POST` sin headers devuelve `401`.

El `identifier` debe corresponder a un usuario existente de BonusBissen (por nombre de usuario, o por email **verificado**). En el entorno de pruebas, pedí al administrador que te indique usuarios de prueba, o creá uno desde la app de clientes.

## 7. Checklist de integración

- [ ] `KEY_ID` y `SECRET` en variables de entorno del servidor (no en el repo ni en el frontend).
- [ ] Firma sobre `timestamp + "." + bodyCrudo`, mismo body firmado y enviado.
- [ ] Timestamp en segundos, generado en cada intento; reloj del servidor sincronizado (NTP).
- [ ] `currency` igual a la de la integración.
- [ ] `orderId` único y estable por pedido.
- [ ] Cola persistente + reintentos con backoff; éxito solo con `2xx`.
- [ ] Reembolsos con `"event": "refund"` y, si son parciales, un `refundId` propio; reintentar el `404` con backoff.
- [ ] Manejo de `UNMATCHED` (decidir si reenviar luego) y `402`.
- [ ] No loguear el `SECRET` ni la firma.

## 8. Notas para agentes (LLM)

- Nunca imprimas, loguees ni commitees el `SECRET`; leelo de `BB_SECRET`.
- Firmá siempre el string exacto del body que vas a enviar y usá `--data-binary` (curl) o `data=` con bytes (no un `json=` que reserialice).
- Un `401` casi siempre es firma mal calculada, body modificado después de firmar, o reloj desfasado; no es un problema de reintento.
- Para validar tu implementación contra un oráculo local, comparás tu firma con `printf '%s.%s' "$TS" "$BODY" | openssl dgst -sha256 -hmac "$SECRET" -hex`.
