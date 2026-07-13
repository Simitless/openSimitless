import "leaflet/dist/leaflet.css";
import { CircleMarker, MapContainer, Popup, TileLayer } from "react-leaflet";
import {
  defineClientPlugin,
  type FieldLike,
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

function MapView({ entries, fields, config, renderCell, onEdit }: ViewProps) {
  const geoField =
    fields.find((field) => field.id === config.geoFieldId) ?? geoFields(fields)[0];
  if (!geoField) {
    return <p className="text-sm text-gray-400">Add a coordinates field to use the map view.</p>;
  }
  const titleField = fields.find((field) => field.id !== geoField.id);

  const located = entries
    .map((entry) => ({ entry, coords: coordsOf(entry.data[geoField.id]) }))
    .filter((item): item is { entry: typeof item.entry; coords: LatLng } => item.coords !== null);

  const center: LatLng =
    located.length > 0
      ? {
          lat: located.reduce((sum, item) => sum + item.coords.lat, 0) / located.length,
          lng: located.reduce((sum, item) => sum + item.coords.lng, 0) / located.length,
        }
      : { lat: 48.8566, lng: 2.3522 };

  return (
    <div className="overflow-hidden rounded-lg border" style={{ height: 420 }}>
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={located.length > 0 ? 6 : 4}
        style={{ height: "100%", width: "100%" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {located.map(({ entry, coords }) => (
          <CircleMarker
            key={entry.id}
            center={[coords.lat, coords.lng]}
            radius={8}
            pathOptions={{ color: "#2563eb", fillColor: "#3b82f6", fillOpacity: 0.7 }}
          >
            <Popup>
              <span className="font-medium">
                {titleField ? renderCell(titleField, entry.data[titleField.id]) : entry.id.slice(0, 8)}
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
      </MapContainer>
    </div>
  );
}

export default defineClientPlugin({
  name: "@simitless/view-map",
  views: [{ kind: "map", name: "Map", View: MapView, ConfigEditor: GeoFieldEditor }],
});
