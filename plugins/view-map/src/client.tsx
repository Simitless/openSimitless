import "leaflet/dist/leaflet.css";
import { CircleMarker, MapContainer, Polygon, Polyline, Popup, TileLayer } from "react-leaflet";
import {
  defineClientPlugin,
  type FieldLike,
  useMapTiles,
  type ViewConfigEditorProps,
  type ViewProps,
} from "@simitless/plugin-sdk/client";

/**
 * Interactive map view (legacy map, Leaflet): plots entries carrying a
 * geo field. CircleMarkers avoid Leaflet's bundler-hostile icon assets.
 * Drawing/editing shapes (leaflet-draw) is a later enhancement.
 */

interface LatLng {
  lat: number;
  lng: number;
}

function geoFields(fields: FieldLike[]): FieldLike[] {
  return fields.filter((field) => ["latlng", "latlngmap"].includes(field.kind));
}

function coordsOf(value: unknown): LatLng | null {
  const candidate = value as { lat?: unknown; lng?: unknown } | null;
  return candidate && typeof candidate.lat === "number" && typeof candidate.lng === "number"
    ? { lat: candidate.lat, lng: candidate.lng }
    : null;
}

function GeoFieldEditor({ config, onChange, fields }: ViewConfigEditorProps) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-gray-500">Location field</span>
      <select
        className="rounded border px-2 py-1"
        value={typeof config.geoFieldId === "string" ? config.geoFieldId : ""}
        onChange={(event) => onChange({ ...config, geoFieldId: event.target.value || undefined })}
      >
        <option value="">—</option>
        {geoFields(fields).map((field) => (
          <option key={field.id} value={field.id}>
            {field.name}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Minimal GeoJSON reading for geoshape fields (M28, legacy leaflet-draw). */
function shapeOf(value: unknown): { type: string; points: [number, number][] } | null {
  const candidate = value as { type?: unknown; coordinates?: unknown } | null;
  if (!candidate || (candidate.type !== "Polygon" && candidate.type !== "LineString")) return null;
  const ring =
    candidate.type === "Polygon"
      ? (candidate.coordinates as number[][][] | undefined)?.[0]
      : (candidate.coordinates as number[][] | undefined);
  if (!Array.isArray(ring)) return null;
  return {
    type: candidate.type as string,
    points: ring
      .filter((point): point is number[] => Array.isArray(point) && point.length === 2)
      .map(([lng, lat]) => [lat, lng] as [number, number]),
  };
}

function MapView({ entries, fields, config, renderCell, onEdit }: ViewProps) {
  const geoField = fields.find((field) => field.id === config.geoFieldId) ?? geoFields(fields)[0];
  const shapeFields = fields.filter((field) => field.kind === "geoshape");
  if (!geoField && shapeFields.length === 0) {
    return (
      <p className="text-sm text-gray-500 dark:text-gray-400">
        Add a coordinates field to use the map view.
      </p>
    );
  }
  const titleField = fields.find((field) => field.id !== geoField?.id);

  const located = geoField
    ? entries
        .map((entry) => ({ entry, coords: coordsOf(entry.data[geoField.id]) }))
        .filter(
          (item): item is { entry: typeof item.entry; coords: LatLng } => item.coords !== null,
        )
    : [];
  const shaped = entries.flatMap((entry) =>
    shapeFields.flatMap((field) => {
      const shape = shapeOf(entry.data[field.id]);
      return shape && shape.points.length > 1 ? [{ entry, field, shape }] : [];
    }),
  );

  const tiles = useMapTiles();
  const anchors: LatLng[] = [
    ...located.map((item) => item.coords),
    ...shaped.flatMap((item) => item.shape.points.map(([lat, lng]) => ({ lat, lng }))),
  ];
  const center: LatLng =
    anchors.length > 0
      ? {
          lat: anchors.reduce((sum, point) => sum + point.lat, 0) / anchors.length,
          lng: anchors.reduce((sum, point) => sum + point.lng, 0) / anchors.length,
        }
      : { lat: 48.8566, lng: 2.3522 };

  return (
    <div className="overflow-hidden rounded-lg border" style={{ height: 420 }}>
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={anchors.length > 0 ? 6 : 4}
        style={{ height: "100%", width: "100%" }}
      >
        {/* B73 — no tiles until the deployment has said which server, so a
            map never draws one frame from a host the operator turned off. */}
        {tiles && <TileLayer attribution={tiles.attribution} url={tiles.url} />}
        {located.map(({ entry, coords }) => (
          <CircleMarker
            key={entry.id}
            center={[coords.lat, coords.lng]}
            radius={8}
            pathOptions={{ color: "#2563eb", fillColor: "#3b82f6", fillOpacity: 0.7 }}
          >
            <Popup>
              <span className="font-medium">
                {titleField
                  ? renderCell(titleField, entry.data[titleField.id])
                  : entry.id.slice(0, 8)}
              </span>
              <br />
              <button
                type="button"
                className="text-blue-600 underline"
                onClick={() => onEdit(entry.id)}
              >
                Open
              </button>
            </Popup>
          </CircleMarker>
        ))}
        {shaped.map(({ entry, field, shape }) => {
          const popup = (
            <Popup>
              <span className="font-medium">
                {titleField
                  ? renderCell(titleField, entry.data[titleField.id])
                  : entry.id.slice(0, 8)}
              </span>
              <br />
              <button
                type="button"
                className="text-blue-600 underline"
                onClick={() => onEdit(entry.id)}
              >
                Open
              </button>
            </Popup>
          );
          // One keyed element either way — a closed shape draws filled, an
          // open one as a line.
          const Shape = shape.type === "Polygon" ? Polygon : Polyline;
          return (
            <Shape
              key={`${entry.id}-${field.id}`}
              positions={shape.points}
              pathOptions={{
                color: "#7c3aed",
                ...(shape.type === "Polygon" ? { fillOpacity: 0.25 } : {}),
              }}
            >
              {popup}
            </Shape>
          );
        })}
      </MapContainer>
    </div>
  );
}

export default defineClientPlugin({
  name: "@simitless/view-map",
  views: [
    {
      kind: "map",
      name: "Map",
      View: MapView,
      ConfigEditor: GeoFieldEditor,
      // M43 item 8: no position field, no pins (legacy autofields.req).
      requires: [{ kinds: ["latlng", "latlngmap"] }],
    },
  ],
});
