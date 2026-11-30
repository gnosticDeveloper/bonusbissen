"use client";

import { useMemo, useState } from "react";
import { Field, Input } from "@/components/ui/input";
import { fetchProvincias, fetchLocalidades, fetchCalles, type GeorefItem } from "@/lib/georef";
import type { PagedRequestFunction } from "@/lib/types/paging";
import { Autocomplete } from "./autocomplete-input";

/** Placeholder for fields that are disabled until the previous one is chosen; never called. */
const noResults: PagedRequestFunction<GeorefItem> = async () => ({ items: [], page: 0, size: 0, totalElements: 0, totalPages: 0 });

/** A search that ends in digits ("Urquiza 742") usually has the street number in it. */
const TRAILING_NUMBER = /\s(\d+)\s*$/;

const lockedHint = "text-xs text-foreground/70";

/** Same 40px box as the "Altura" `Input`, so selected chips and search inputs line up in every row. */
const fieldBox = "h-10 rounded-lg py-0";

/**
 * Province → city → street (GeoRef) and street number. Every field is visible from
 * the start and unlocks in order, so the "Altura" field is always in sight next
 * to "Calle". Submits `province`, `city` and the combined `address` as hidden inputs.
 */
export function AddressSelector({
  initialProvince,
  initialCity,
  initialAddress,
}: {
  initialProvince?: string;
  initialCity?: string;
  initialAddress?: string;
}) {
  const [province, setProvince] = useState<GeorefItem | null>(initialProvince ? { id: "", nombre: initialProvince } : null);
  const [city, setCity] = useState<GeorefItem | null>(initialCity ? { id: "", nombre: initialCity } : null);
  const [street, setStreet] = useState<GeorefItem | null>(null);
  const [streetNumber, setStreetNumber] = useState("");
  const [streetQuery, setStreetQuery] = useState("");

  const fetchLocalidadesFn = useMemo(() => (province ? fetchLocalidades(province.nombre) : null), [province]);
  const fetchCallesFn = useMemo(() => (province && city ? fetchCalles(province.nombre, city.nombre) : null), [province, city]);

  const addressValue = street ? `${street.nombre} ${streetNumber.trim()}`.trim() : (initialAddress ?? "");
  const typedNumber = !street ? TRAILING_NUMBER.exec(streetQuery)?.[1] : undefined;

  function resetStreet() {
    setStreet(null);
    setStreetNumber("");
    setStreetQuery("");
  }

  function selectProvince(item: GeorefItem) {
    setProvince(item);
    setCity(null);
    resetStreet();
  }

  function clearProvince() {
    setProvince(null);
    setCity(null);
    resetStreet();
  }

  function selectCity(item: GeorefItem) {
    setCity(item);
    resetStreet();
  }

  function clearCity() {
    setCity(null);
    resetStreet();
  }

  return (
    <div className="flex flex-col items-stretch gap-3 rounded-2xl border border-border bg-card p-3">
      <input type="hidden" name="province" value={province?.nombre ?? ""} />
      <input type="hidden" name="city" value={city?.nombre ?? ""} />
      <input type="hidden" name="address" value={addressValue} />

      <div className="flex flex-col items-stretch justify-between gap-3 sm:flex-row">
        <Field className="min-w-0 w-full sm:flex-1" label="Provincia" htmlFor="sf-province" required>
          <Autocomplete<GeorefItem>
            inputId="sf-province"
            selected={province}
            onSelect={selectProvince}
            onClear={clearProvince}
            fetchFn={fetchProvincias}
            getId={(item) => item.id}
            displayKeys={["nombre"]}
            placeholder="Santa Fe"
            showPicture={false}
            className={fieldBox}
          />
        </Field>

        <Field className="min-w-0 w-full sm:flex-1" label="Localidad" htmlFor="sf-city" required>
          <Autocomplete<GeorefItem>
            key={province?.nombre ?? "no-province"}
            inputId="sf-city"
            selected={city}
            onSelect={selectCity}
            onClear={clearCity}
            fetchFn={fetchLocalidadesFn ?? noResults}
            disabled={!province}
            describedBy={!province ? "sf-city-locked" : undefined}
            getId={(item) => item.id}
            displayKeys={["nombre"]}
            placeholder="Rosario"
            showPicture={false}
            className={fieldBox}
          />
          {!province && (
            <p id="sf-city-locked" className={lockedHint}>
              Elegí una provincia primero.
            </p>
          )}
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_8.5rem]">
        <Field className="min-w-0" label="Calle" htmlFor="sf-street" required>
          <Autocomplete<GeorefItem>
            key={`${province?.nombre ?? ""}-${city?.nombre ?? "no-city"}`}
            inputId="sf-street"
            selected={street}
            onSelect={setStreet}
            onClear={resetStreet}
            onQueryChange={setStreetQuery}
            fetchFn={fetchCallesFn ?? noResults}
            disabled={!city}
            describedBy={!city ? "sf-street-locked" : typedNumber ? "sf-street-number-hint" : undefined}
            getId={(item) => item.id}
            displayKeys={["nombre"]}
            placeholder="Urquiza"
            showPicture={false}
            className={fieldBox}
          />
          {!city ? (
            <p id="sf-street-locked" className={lockedHint}>
              Elegí una localidad primero.
            </p>
          ) : typedNumber ? (
            <p id="sf-street-number-hint" role="status" className="text-xs text-foreground">
              ¿“{typedNumber}” es la altura? Buscá solo el nombre de la calle y cargá la altura en el campo Altura.
            </p>
          ) : null}
        </Field>

        <Field className="min-w-0" label="Altura" htmlFor="sf-street-number">
          <Input
            id="sf-street-number"
            value={streetNumber}
            onChange={(e) => setStreetNumber(e.target.value)}
            disabled={!street}
            aria-describedby={!street ? "sf-street-number-locked" : undefined}
            placeholder="742"
            inputMode="numeric"
            autoComplete="off"
            maxLength={20}
          />
          {!street && (
            <p id="sf-street-number-locked" className={lockedHint}>
              Elegí la calle primero.
            </p>
          )}
        </Field>
      </div>

      {!street && initialAddress && (
        <p className="text-xs text-foreground/80">
          Dirección actual: <span className="text-foreground">{initialAddress}</span>. Buscá y seleccioná una calle para reemplazarla.
        </p>
      )}
    </div>
  );
}
