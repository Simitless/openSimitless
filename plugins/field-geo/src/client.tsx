import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import { MapContainer, Polygon, Polyline, TileLayer, useMapEvents } from "react-leaflet";
import {
  defineClientPlugin,
  type FieldInputProps,
  type FieldTypeClientPlugin,
  useAutofocusRef,
} from "@simitless/plugin-sdk/client";
import { asGeoShape, asLatLng, shapePoints, type GeoShape } from "./index";

/**
 * B21 (legacy trackingCentrale, the in-form slice): while enabled, the
 * device position refreshes the field every `intervalSeconds`. Tracking
 * stops when the input unmounts — the legacy background "centrale" that
 * kept recording across navigation stays open in the roadmap.
 */
function useDevicePositionTracking(
  enabled: boolean,
  intervalSeconds: number,
  onPosition: (position: { lat: number; lng: number }) => void,
): { error: string | null } {
  const [error, setError] = useState<string | null>(null);
  const callback = useRef(onPosition);
  callback.current = onPosition;
  useEffect(() => {
    if (!enabled) return;
    if (!navigator.geolocation) {
      setError("geolocation unavailable");
      return;
    }
    setError(null);
    const capture = () =>
      navigator.geolocation.getCurrentPosition(
        (position) =>
          callback.current({
            lat: Number(position.coords.latitude.toFixed(6)),
            lng: Number(position.coords.longitude.toFixed(6)),
          }),
        (failure) => setError(failure.message),
        { enableHighAccuracy: true, maximumAge: 10_000, timeout: 30_000 },
      );
    capture();
    const timer = window.setInterval(capture, Math.max(5, intervalSeconds) * 1000);
    return () => window.clearInterval(timer);
  }, [enabled, intervalSeconds]);
  return { error };
}

function CoordsInput({ value, onChange, autoFocus, context }: FieldInputProps) {
  const coords = asLatLng(value ?? null);
  const [query, setQuery] = useState("");
  const [candidates, setCandidates] = useState<{ lat: number; lng: number; label: string }[]>([]);
  const [searching, setSearching] = useState(false);
  const [tracking, setTracking] = useState(false);
  const [intervalSeconds, setIntervalSeconds] = useState(30);
  const trackState = useDevicePositionTracking(tracking, intervalSeconds, onChange);
  const set = (part: "lat" | "lng") => (event: React.ChangeEvent<HTMLInputElement>) => {
    const parsed = event.target.valueAsNumber;
    onChange({
      lat: coords?.lat ?? 0,
      lng: coords?.lng ?? 0,
      [part]: Number.isFinite(parsed) ? parsed : 0,
    });
  };
  const search = () => {
    if (!context?.geocode || query.trim().length < 3) return;
    setSearching(true);
    void context
      .geocode(query.trim())
      .then(setCandidates)
      .catch(() => setCandidates([]))
      .finally(() => setSearching(false));
  };
  const latRef = useAutofocusRef<HTMLInputElement>(autoFocus);
  return (
    <span className="text-sm">
      <span className="flex items-center gap-1">
        <input
          className="w-24 rounded border px-2 py-1 text-right"
          type="number"
          step="any"
          placeholder="lat"
          ref={latRef}
          value={coords?.lat ?? ""}
          onChange={set("lat")}
        />
        ,
        <input
          className="w-24 rounded border px-2 py-1 text-right"
          type="number"
          step="any"
          placeholder="lng"
          value={coords?.lng ?? ""}
          onChange={set("lng")}
        />
        <button
          className={`rounded border px-2 py-1 ${tracking ? "border-red-400 bg-red-50 text-red-700" : ""}`}
          type="button"
          title={
            tracking
              ? "Stop following the device position"
              : "Follow the device position (updates the field every interval — legacy position tracking)"
          }
          onClick={() => setTracking((previous) => !previous)}
        >
          {tracking ? "⏺ tracking" : "📍 track"}
        </button>
        {tracking && (
          <select
            className="rounded border px-1 py-1 text-xs"
            value={intervalSeconds}
            onChange={(event) => setIntervalSeconds(Number(event.target.value))}
          >
            <option value={10}>10s</option>
            <option value={30}>30s</option>
            <option value={60}>1min</option>
            <option value={300}>5min</option>
          </select>
        )}
        {trackState.error && <span className="text-xs text-red-600">{trackState.error}</span>}
        {context?.geocode && (
          <>
            <input
              className="w-36 rounded border px-2 py-1"
              placeholder="address…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  search();
                }
              }}
            />
            <button
              className="rounded border px-2 py-1 disabled:opacity-50"
              type="button"
              disabled={searching}
              title="find coordinates for this address"
              onClick={search}
            >
              {searching ? "…" : "🔍"}
            </button>
          </>
        )}
      </span>
      {candidates.length > 0 && (
        <ul className="mt-1 max-w-md rounded border bg-white text-xs shadow">
          {candidates.map((candidate) => (
            <li key={`${candidate.lat},${candidate.lng}`}>
              <button
                className="block w-full truncate px-2 py-1 text-left hover:bg-gray-50"
                type="button"
                onClick={() => {
                  onChange({ lat: candidate.lat, lng: candidate.lng });
                  setCandidates([]);
                  setQuery("");
                }}
              >
                {candidate.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </span>
  );
}

function TextCell({ value }: { value: unknown }) {
  const coords = asLatLng((value ?? null) as never);
  return (
    <span className="tabular-nums text-sm">
      {coords ? `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}` : ""}
    </span>
  );
}

/** OSM embed preview; interactive Leaflet editing is a later enhancement. */
function MapCell({ value }: { value: unknown }) {
  const coords = asLatLng((value ?? null) as never);
  if (!coords) return <span />;
  const delta = 0.005;
  const bbox = [
    coords.lng - delta,
    coords.lat - delta,
    coords.lng + delta,
    coords.lat + delta,
  ].join(",");
  return (
    <a
      href={`https://www.openstreetmap.org/?mlat=${coords.lat}&mlon=${coords.lng}#map=15/${coords.lat}/${coords.lng}`}
      target="_blank"
      rel="noreferrer"
      className="block"
      title={`${coords.lat}, ${coords.lng}`}
    >
      <iframe
        className="pointer-events-none h-24 w-40 rounded border"
        loading="lazy"
        src={`https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${coords.lat},${coords.lng}`}
        title="map"
      />
    </a>
  );
}

// Legacy gps stats: fill rate + bounding box + centroid.
function GeoStats({ values, total }: { values: unknown[]; total: number }) {
  const coords = values
    .map((value) => (value ?? null) as { lat?: unknown; lng?: unknown } | null)
    .filter(
      (candidate): candidate is { lat: number; lng: number } =>
        candidate !== null &&
        typeof candidate.lat === "number" &&
        typeof candidate.lng === "number",
    );
  if (coords.length === 0)
    return <span className="text-xs text-gray-500 dark:text-gray-400">no locations</span>;
  const lats = coords.map((c) => c.lat);
  const lngs = coords.map((c) => c.lng);
  const round = (n: number) => Math.round(n * 10_000) / 10_000;
  const centerLat = round(lats.reduce((a, b) => a + b, 0) / coords.length);
  const centerLng = round(lngs.reduce((a, b) => a + b, 0) / coords.length);
  return (
    <div className="text-xs">
      <p className="tabular-nums text-gray-600">
        {coords.length}/{total} located · center {centerLat}, {centerLng}
      </p>
      <p className="tabular-nums text-gray-500">
        lat {round(Math.min(...lats))} … {round(Math.max(...lats))} · lng {round(Math.min(...lngs))}{" "}
        … {round(Math.max(...lngs))}
      </p>
    </div>
  );
}

// ---- geoshape: click-to-draw polygon/line (legacy leaflet-draw) ------------

/** [lng,lat] → Leaflet [lat,lng]. */
const toLatLngs = (points: number[][]) =>
  points.map(([lng, lat]) => [lat, lng] as [number, number]);

function ClickCollector({ onPoint }: { onPoint: (lng: number, lat: number) => void }) {
  useMapEvents({
    click(event) {
      onPoint(event.latlng.lng, event.latlng.lat);
    },
  });
  return null;
}

function centerOf(points: number[][]): [number, number] {
  if (points.length === 0) return [48.85, 2.35];
  const lat = points.reduce((sum, point) => sum + point[1]!, 0) / points.length;
  const lng = points.reduce((sum, point) => sum + point[0]!, 0) / points.length;
  return [lat, lng];
}

function GeoshapeInput({ value, onChange }: FieldInputProps) {
  const shape = asGeoShape(value ?? null);
  const [mode, setMode] = useState<"Polygon" | "LineString">(shape?.type ?? "Polygon");
  const points = shape ? shapePoints(shape) : [];

  const emit = (nextPoints: number[][], nextMode = mode) => {
    if (nextPoints.length === 0) {
      onChange(null);
      return;
    }
    const geometry: GeoShape =
      nextMode === "Polygon"
        ? { type: "Polygon", coordinates: [nextPoints] }
        : { type: "LineString", coordinates: nextPoints };
    onChange(geometry as never);
  };

  return (
    <div className="text-sm">
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <select
          className="rounded border px-2 py-1"
          value={mode}
          onChange={(event) => {
            const nextMode = event.target.value as "Polygon" | "LineString";
            setMode(nextMode);
            emit(points, nextMode);
          }}
        >
          <option value="Polygon">polygon</option>
          <option value="LineString">line</option>
        </select>
        <span className="text-gray-500 dark:text-gray-400">
          {points.length} points — click the map to add
        </span>
        <button
          className="rounded border px-2 py-0.5"
          type="button"
          disabled={points.length === 0}
          onClick={() => emit(points.slice(0, -1))}
        >
          undo
        </button>
        <button
          className="rounded border px-2 py-0.5 text-red-600"
          type="button"
          disabled={points.length === 0}
          onClick={() => emit([])}
        >
          clear
        </button>
      </div>
      <MapContainer
        center={centerOf(points)}
        zoom={points.length > 0 ? 13 : 4}
        style={{ height: 240, width: "100%", borderRadius: 8 }}
      >
        <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <ClickCollector onPoint={(lng, lat) => emit([...points, [lng, lat]])} />
        {points.length > 1 &&
          (mode === "Polygon" ? (
            <Polygon positions={toLatLngs(points)} />
          ) : (
            <Polyline positions={toLatLngs(points)} />
          ))}
      </MapContainer>
    </div>
  );
}

function GeoshapeCell({ value }: { value: unknown }) {
  const shape = asGeoShape((value ?? null) as never);
  if (!shape) return <span />;
  const points = shapePoints(shape);
  return (
    <span className="text-sm text-gray-600">
      {shape.type === "Polygon" ? "⬠" : "〰"} {shape.type} · {points.length} pts
    </span>
  );
}

const geoshape: FieldTypeClientPlugin = {
  kind: "geoshape",
  Input: GeoshapeInput,
  Cell: GeoshapeCell,
};

const latlng: FieldTypeClientPlugin = {
  kind: "latlng",
  Input: CoordsInput,
  Cell: TextCell,
  Stats: GeoStats,
};
const latlngmap: FieldTypeClientPlugin = {
  kind: "latlngmap",
  Input: CoordsInput,
  Cell: MapCell,
  Stats: GeoStats,
};

export default defineClientPlugin({
  name: "@simitless/field-geo",
  fieldTypes: [latlng, latlngmap, geoshape],
});
