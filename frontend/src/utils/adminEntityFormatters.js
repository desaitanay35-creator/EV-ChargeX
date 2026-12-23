/**
 * Safe Admin & Multi-Shape Entity Formatters
 * Formats station, charger, vehicle, and trip details regardless of whether the API
 * returns a nested object, numeric ID, string, or null.
 */

export function getStationId(record) {
  const s = record?.station;
  if (s && typeof s === "object") {
    return s.id ?? s.station_id ?? null;
  }
  return s ?? record?.station_id ?? null;
}

export function getStationLabel(record, stationsList = []) {
  const s = record?.station;
  if (s && typeof s === "object") {
    return s.station_name || s.name || `Station #${s.id ?? "N/A"}`;
  }
  if (s && typeof s === "number" && stationsList?.length) {
    const found = stationsList.find((item) => Number(item.id) === Number(s));
    if (found?.station_name) return found.station_name;
  }
  if (record?.station_name) return record.station_name;
  if (s && typeof s !== "object") return `Station #${s}`;
  return "Station unavailable";
}

export function getChargerId(record) {
  const c = record?.charger;
  if (c && typeof c === "object") {
    return c.id ?? c.charger_id ?? null;
  }
  return c ?? record?.charger_id ?? null;
}

export function getChargerLabel(record, chargersList = []) {
  const c = record?.charger;
  if (c && typeof c === "object") {
    return c.charger_name || c.name || c.charger_number || `Charger #${c.id ?? "N/A"}`;
  }
  if (c && typeof c === "number" && chargersList?.length) {
    const found = chargersList.find((item) => Number(item.id) === Number(c));
    if (found?.charger_name) return found.charger_name;
  }
  if (record?.charger_name) return record.charger_name;
  if (record?.charger_number) return `Charger ${record.charger_number}`;
  if (c && typeof c !== "object") return `Charger #${c}`;
  return "Charger unavailable";
}

export function getChargerNumber(record) {
  const c = record?.charger;
  if (c && typeof c === "object") {
    return c.charger_number ?? null;
  }
  return record?.charger_number ?? null;
}

export function getVehicleId(record) {
  const v = record?.vehicle;
  if (v && typeof v === "object") {
    return v.id ?? v.vehicle_id ?? null;
  }
  return v ?? record?.vehicle_id ?? null;
}

export function getVehicleLabel(record, vehiclesList = []) {
  const v = record?.vehicle;
  if (v && typeof v === "object") {
    const name = [v.brand, v.model].filter(Boolean).join(" ").trim();
    const reg = v.registration_number || v.number_plate || v.registration_no;
    if (name && reg) return `${name} (${reg})`;
    if (name) return name;
    if (reg) return reg;
    return `Vehicle #${v.id ?? "N/A"}`;
  }

  const vId = typeof v === "number" ? v : (record?.vehicle_id ?? null);
  if (vId && vehiclesList?.length) {
    const found = vehiclesList.find((item) => Number(item.id) === Number(vId));
    if (found) {
      const name = [found.brand, found.model].filter(Boolean).join(" ").trim();
      const reg = found.registration_number;
      if (name && reg) return `${name} (${reg})`;
      if (name) return name;
      if (reg) return reg;
    }
  }

  if (record?.vehicle_name) return record.vehicle_name;
  if (record?.vehicle_display) return record.vehicle_display;
  if (vId && typeof vId !== "object") return `Vehicle #${vId}`;
  return "Vehicle unavailable";
}

export function getTripId(record) {
  const t = record?.trip;
  if (t && typeof t === "object") {
    return t.id ?? t.trip_id ?? null;
  }
  return t ?? record?.trip_id ?? null;
}

export function getTripLabel(record, tripsList = []) {
  const t = record?.trip;
  if (t && typeof t === "object") {
    if (t.source && t.destination) return `Trip: ${t.source} ➜ ${t.destination}`;
    return `Trip #${t.id ?? "N/A"}`;
  }
  if (t && typeof t === "number" && tripsList?.length) {
    const found = tripsList.find((item) => Number(item.id) === Number(t));
    if (found?.source && found?.destination) return `Trip: ${found.source} ➜ ${found.destination}`;
  }
  if (t && typeof t !== "object") return `Trip #${t}`;
  return "Charging-only booking";
}
