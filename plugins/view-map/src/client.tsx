import "leaflet/dist/leaflet.css";
import "./map.css";
import {
  defineClientPlugin,
  type FieldLike,
  fieldValueColor,
  type MapPlace,
  type MapRoad,
  optionColorsOf,
  useMapTiles,
  type ViewConfigEditorProps,
  type ViewProps,
} from "@simitless/plugin-sdk/client";
import { divIcon, type Map as LeafletMap } from "leaflet";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import {
  Circle,
  CircleMarker,
  MapContainer,
  Marker,
  Polygon,
  Polyline,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import {
  groupPins,
  LAYER_COLOURS,
  type LatLng,
  type Layer,
  layersOf,
  type Pin,
  placesAround,
} from "./places";

/**
 * Interactive map view (legacy map, Leaflet): plots entries carrying a
 * geo field. CircleMarkers avoid Leaflet's bundler-hostile icon assets.
 * Drawing/editing shapes (leaflet-draw) is a later enhancement.
 *
 * B169 — every record of the table and not the page of them a view is handed,
 * coloured by a field, with other tables drawn over them, gathered where they
 * would overlap, and a circle that lists what is near a point.
 */

function geoFields(fields: FieldLike[]): FieldLike[] {
  return fields.filter((field) => ["latlng", "latlngmap"].includes(field.kind));
}

/** Fields whose values stand for a colour. */
function colourFields(fields: FieldLike[]): FieldLike[] {
  return fields.filter(
    (field) => field.kind === "color" || Object.keys(optionColorsOf(field.config)).length > 0,
  );
}

/** What each colour stands for; a named option ("value | label") by its label. */
function legendOf(field: FieldLike | undefined): [string, string][] {
  if (!field) return [];
  const options = Array.isArray(field.config?.options) ? (field.config.options as unknown[]) : [];
  const named = new Map(
    options.map((option, index) => {
      const [value = "", label] = String(option)
        .split("|")
        .map((part) => part.trim());
      // An index select stores the option's place in the list.
      return field.kind === "indexselect" ? [String(index), value] : [value, label || value];
    }),
  );
  return Object.entries(optionColorsOf(field.config)).map(([value, colour]) => [
    named.get(value) ?? value,
    colour,
  ]);
}

function coordsOf(value: unknown): LatLng | null {
  const candidate = value as { lat?: unknown; lng?: unknown } | null;
  return candidate && typeof candidate.lat === "number" && typeof candidate.lng === "number"
    ? { lat: candidate.lat, lng: candidate.lng }
    : null;
}

function FieldPicker({
  label,
  none = "—",
  fields,
  value,
  onChange,
}: {
  label: string;
  none?: string;
  fields: FieldLike[];
  value: unknown;
  onChange: (id: string | undefined) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-gray-500 dark:text-gray-400">{label}</span>
      <select
        className="rounded border px-2 py-1"
        value={typeof value === "string" ? value : ""}
        onChange={(event) => onChange(event.target.value || undefined)}
      >
        <option value="">{none}</option>
        {fields.map((field) => (
          <option key={field.id} value={field.id}>
            {field.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function MapConfigEditor({ config, onChange, fields, tables = [] }: ViewConfigEditorProps) {
  const layers = layersOf(config);
  const setLayers = (next: Layer[]) =>
    onChange({ ...config, layers: next.length > 0 ? next : undefined });
  const placed = tables.filter((table) => geoFields(table.fields).length > 0);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <FieldPicker
        label="Location field"
        fields={geoFields(fields)}
        value={config.geoFieldId}
        onChange={(geoFieldId) => onChange({ ...config, geoFieldId })}
      />
      {colourFields(fields).length > 0 && (
        <FieldPicker
          label="Colour by"
          none="one colour"
          fields={colourFields(fields)}
          value={config.colorFieldId}
          onChange={(colorFieldId) => onChange({ ...config, colorFieldId })}
        />
      )}
      {layers.map((layer, index) => {
        const table = tables.find((candidate) => candidate.id === layer.typeId);
        const patch = (change: Partial<Layer>) =>
          setLayers(layers.map((other, at) => (at === index ? { ...other, ...change } : other)));
        return (
          <fieldset
            // A layer has no id of its own, and the same table can be drawn twice.
            key={index}
            className="flex flex-wrap items-center gap-2 rounded border px-2 py-1"
          >
            <legend className="px-1 text-xs">{table?.name ?? "A table you cannot see"}</legend>
            {table && (
              <>
                <FieldPicker
                  label="Location"
                  fields={geoFields(table.fields)}
                  value={layer.fieldId}
                  onChange={(fieldId) => fieldId && patch({ fieldId })}
                />
                {colourFields(table.fields).length > 0 && (
                  <FieldPicker
                    label="Colour by"
                    none="one colour"
                    fields={colourFields(table.fields)}
                    value={layer.colorFieldId}
                    onChange={(colorFieldId) => patch({ colorFieldId })}
                  />
                )}
              </>
            )}
            <button
              type="button"
              className="text-red-600 text-xs hover:underline"
              onClick={() => setLayers(layers.filter((_, at) => at !== index))}
            >
              Remove
            </button>
          </fieldset>
        );
      })}
      {placed.length > 0 && layers.length < LAYER_COLOURS.length - 1 && (
        <select
          className="rounded border px-2 py-1 text-sm"
          aria-label="Add another table to the map"
          value=""
          onChange={(event) => {
            const table = placed.find((candidate) => candidate.id === event.target.value);
            const field = table && geoFields(table.fields)[0];
            if (table && field) setLayers([...layers, { typeId: table.id, fieldId: field.id }]);
          }}
        >
          <option value="">+ Another table…</option>
          {placed.map((table) => (
            <option key={table.id} value={table.id}>
              {table.name}
            </option>
          ))}
        </select>
      )}
    </div>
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

interface DrawnLayer {
  key: string;
  name: string;
  colour: string;
  /** What each colour stands for, when a field gives them. */
  legend: [string, string][];
  pins: Pin[];
  truncated: boolean;
  failed: boolean;
}

/** One table's dots, asked for when what decides them changes. */
function usePlaces(
  asked: { layer: Layer; name: string; fields: FieldLike[] }[],
  places: NonNullable<ViewProps["context"]>["places"],
  /** The view's own records: new ones mean something was saved. */
  entries: ViewProps["entries"],
): DrawnLayer[] | null {
  const [answers, setAnswers] = useState<
    ({ places: MapPlace[]; truncated: boolean } | null)[] | null
  >(null);
  const question = JSON.stringify(asked.map(({ layer }) => layer));
  // biome-ignore lint/correctness/useExhaustiveDependencies: `entries` is the signal to ask again
  useEffect(() => {
    if (!places) return;
    let current = true;
    void Promise.all(
      // One table failing is not a reason to draw none of the others.
      (JSON.parse(question) as Layer[]).map((layer) => places(layer).catch(() => null)),
    ).then((found) => {
      if (current) setAnswers(found);
    });
    return () => {
      current = false;
    };
  }, [question, places, entries]);
  return useMemo(() => {
    if (!answers || answers.length !== asked.length) return null;
    return asked.map(({ layer, name, fields }, index) => {
      const answer = answers[index];
      const colour = LAYER_COLOURS[index % LAYER_COLOURS.length]!;
      const by = fields.find((field) => field.id === layer.colorFieldId);
      return {
        key: `${index}:${layer.typeId}`,
        name,
        colour,
        legend: legendOf(by),
        pins: (answer?.places ?? []).map((place) => ({
          ...place,
          typeId: layer.typeId,
          colour: (by && fieldValueColor(by, place.color)) || colour,
        })),
        truncated: answer?.truncated ?? false,
        failed: answer === null,
      };
    });
  }, [answers, asked]);
}

function MapView({ entries, fields, config, renderCell, onEdit, context }: ViewProps) {
  const geoField = fields.find((field) => field.id === config.geoFieldId) ?? geoFields(fields)[0];
  const shapeFields = fields.filter((field) => field.kind === "geoshape");
  const titleField = fields.find((field) => field.id !== geoField?.id);
  const tiles = useMapTiles();
  const [hidden, setHidden] = useState<string[]>([]);
  const [picking, setPicking] = useState(false);
  const [centre, setCentre] = useState<(LatLng & { label?: string }) | null>(null);
  const [km, setKm] = useState(50);
  const [road, setRoad] = useState<{ to: string; found: MapRoad | "asking" | "none" } | null>(null);

  const ownId = context?.typeId;
  const colorFieldId = typeof config.colorFieldId === "string" ? config.colorFieldId : undefined;
  const asked = useMemo(
    () => [
      ...(ownId && geoField
        ? [
            {
              layer: { typeId: ownId, fieldId: geoField.id, colorFieldId },
              name: context?.typeName ?? "This table",
              fields,
            },
          ]
        : []),
      ...layersOf(config).flatMap((layer) => {
        const table = context?.tables?.find((candidate) => candidate.id === layer.typeId);
        return table ? [{ layer, name: table.name, fields: table.fields }] : [];
      }),
    ],
    [ownId, geoField, colorFieldId, context?.typeName, context?.tables, fields, config],
  );
  // Not before the layers' tables are known, or the map would settle on the
  // first table alone and leave the others off its edges.
  const known = layersOf(config).length === 0 || (context?.tables ?? []).length > 0;
  const drawn = usePlaces(asked, known ? context?.places : undefined, entries);

  // A shared page has no session to ask with: what the view was handed is
  // everything it may draw.
  const handed = useMemo<DrawnLayer[]>(() => {
    if (!geoField || context?.places) return [];
    const by = fields.find((field) => field.id === colorFieldId);
    return [
      {
        key: "own",
        name: "",
        colour: LAYER_COLOURS[0]!,
        legend: legendOf(by),
        pins: entries.flatMap((entry) => {
          const at = coordsOf(entry.data[geoField.id]);
          if (!at) return [];
          return [
            {
              ...at,
              id: entry.id,
              typeId: "",
              label: "",
              color: null,
              colour: (by && fieldValueColor(by, entry.data[by.id])) || LAYER_COLOURS[0]!,
            },
          ];
        }),
        truncated: false,
        failed: false,
      },
    ];
  }, [geoField, context?.places, fields, colorFieldId, entries]);

  if (!geoField && shapeFields.length === 0) {
    return (
      <p className="text-sm text-gray-500 dark:text-gray-400">
        Add a coordinates field to use the map view.
      </p>
    );
  }

  const layers = drawn ?? handed;
  const pins = layers.filter((layer) => !hidden.includes(layer.key)).flatMap((layer) => layer.pins);
  const near = centre ? placesAround(pins, centre, km) : [];
  const shaped = entries.flatMap((entry) =>
    shapeFields.flatMap((field) => {
      const shape = shapeOf(entry.data[field.id]);
      return shape && shape.points.length > 1 ? [{ entry, field, shape }] : [];
    }),
  );
  const anchors: LatLng[] = [
    ...layers.flatMap((layer) => layer.pins),
    ...shaped.flatMap((item) => item.shape.points.map(([lat, lng]) => ({ lat, lng }))),
  ];

  const nameOf = (pin: Pin) => {
    if (pin.label) return pin.label;
    const entry = entries.find((candidate) => candidate.id === pin.id);
    return titleField && entry
      ? renderCell(titleField, entry.data[titleField.id])
      : pin.id.slice(0, 8);
  };
  /** This table's records open in its form; another table's, on their page. */
  const openOf = (pin: Pin) =>
    pin.typeId === (ownId ?? "") && entries.some((entry) => entry.id === pin.id) ? (
      <button type="button" className="text-blue-600 underline" onClick={() => onEdit(pin.id)}>
        Open
      </button>
    ) : context?.entryLink ? (
      <a className="text-blue-600 underline" href={context.entryLink(pin.typeId, pin.id)}>
        Open
      </a>
    ) : null;

  const goTo = context?.road;
  const showRoad = async (pin: Pin) => {
    if (!goTo || !centre) return;
    setRoad({ to: pin.id, found: "asking" });
    const found = await goTo(centre, pin).catch(() => null);
    setRoad({ to: pin.id, found: found ?? "none" });
  };
  const startFrom = (at: (LatLng & { label?: string }) | null) => {
    setCentre(at);
    setRoad(null);
    setPicking(false);
  };

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        {layers.map((layer) => (
          <span key={layer.key} className="flex flex-wrap items-center gap-2">
            {layers.length > 1 && (
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={!hidden.includes(layer.key)}
                  onChange={(event) =>
                    setHidden(
                      event.target.checked
                        ? hidden.filter((key) => key !== layer.key)
                        : [...hidden, layer.key],
                    )
                  }
                />
                {layer.legend.length === 0 && <Dot colour={layer.colour} />}
                {layer.name}
              </label>
            )}
            {layer.legend.map(([value, colour]) => (
              <span key={value} className="flex items-center gap-1 text-xs">
                <Dot colour={colour} />
                {value}
              </span>
            ))}
            {layer.truncated && (
              <span className="text-amber-700 text-xs dark:text-amber-400">
                first {layer.pins.length.toLocaleString()} only
              </span>
            )}
            {layer.failed && <span className="text-red-600 text-xs">could not be loaded</span>}
          </span>
        ))}
        <span className="ml-auto flex items-center gap-2">
          <button
            type="button"
            aria-pressed={picking}
            className={`rounded border px-2 py-0.5 ${picking ? "border-indigo-400 bg-indigo-50 text-indigo-800" : ""}`}
            onClick={() => setPicking(!picking)}
          >
            {picking ? "Click a point on the map" : "What is near…"}
          </button>
          {centre && (
            <>
              <label className="flex items-center gap-1">
                within
                <input
                  type="number"
                  min={1}
                  max={20000}
                  className="w-20 rounded border px-1 py-0.5"
                  value={km}
                  onChange={(event) => setKm(Math.max(1, Number(event.target.value) || 1))}
                />
                km
              </label>
              <button
                type="button"
                className="text-blue-600 hover:underline"
                onClick={() => startFrom(null)}
              >
                Clear
              </button>
            </>
          )}
        </span>
      </div>
      <div className="flex flex-col gap-2 lg:flex-row">
        <div
          className="relative z-0 min-w-0 flex-1 overflow-hidden rounded-lg border"
          style={{ height: 520 }}
        >
          <MapContainer
            center={[48.8566, 2.3522]}
            zoom={4}
            maxZoom={19}
            style={{ height: "100%", width: "100%" }}
          >
            {/* B73 — no tiles until the deployment has said which server, so a
                map never draws one frame from a host the operator turned off. */}
            {tiles && <TileLayer attribution={tiles.attribution} url={tiles.url} />}
            {picking && <PickPoint onPick={startFrom} />}
            {centre && (
              <>
                <Circle
                  center={[centre.lat, centre.lng]}
                  radius={km * 1000}
                  interactive={false}
                  pathOptions={{ color: "#475569", weight: 1, fillOpacity: 0.08 }}
                />
                <CircleMarker
                  center={[centre.lat, centre.lng]}
                  radius={4}
                  interactive={false}
                  pathOptions={{ color: "#0f172a", fillOpacity: 1 }}
                />
              </>
            )}
            {road && typeof road.found === "object" && (
              <Polyline
                positions={road.found.line}
                interactive={false}
                pathOptions={{ color: "#0f172a", weight: 4, opacity: 0.7 }}
              />
            )}
            {shaped.map(({ entry, field, shape }) => {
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
                </Shape>
              );
            })}
            <Pins
              pins={pins}
              details={(pin) => (
                <>
                  <span className="font-medium">{nameOf(pin)}</span>
                  <br />
                  {openOf(pin)}{" "}
                  <button
                    type="button"
                    className="text-blue-600 underline"
                    onClick={() => startFrom({ lat: pin.lat, lng: pin.lng, label: pin.label })}
                  >
                    What is near
                  </button>
                </>
              )}
            />
            <FitOnce points={anchors} />
          </MapContainer>
        </div>
        {centre && (
          <div
            className="max-h-[520px] overflow-y-auto rounded-lg border p-2 text-sm lg:w-72"
            data-testid="map-near"
          >
            <p className="mb-1 text-gray-500 text-xs dark:text-gray-400">
              {near.length.toLocaleString()} within {km} km
              {centre.label && ` of ${centre.label}`}, in a straight line
            </p>
            <ul className="flex flex-col gap-1">
              {near.slice(0, 100).map(({ pin, km: away }) => (
                <li key={`${pin.typeId}:${pin.id}`}>
                  <Dot colour={pin.colour} /> {nameOf(pin)}{" "}
                  <span className="text-gray-500 text-xs dark:text-gray-400">{distance(away)}</span>{" "}
                  {openOf(pin)}
                  {goTo && away > 0 && (
                    <>
                      {" "}
                      <button
                        type="button"
                        className="text-blue-600 underline"
                        onClick={() => void showRoad(pin)}
                      >
                        By road
                      </button>
                    </>
                  )}
                  {road?.to === pin.id && (
                    <span className="block text-xs" data-testid="map-road">
                      {road.found === "asking"
                        ? "Asking…"
                        : road.found === "none"
                          ? "No road was found."
                          : `${distance(road.found.km)} by road, ${duration(road.found.minutes)}`}
                    </span>
                  )}
                </li>
              ))}
            </ul>
            {near.length > 100 && (
              <p className="text-gray-500 text-xs dark:text-gray-400">
                The nearest 100 are listed.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

const distance = (km: number) => (km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`);

function duration(minutes: number): string {
  const whole = Math.round(minutes);
  return whole < 60
    ? `${whole} min`
    : `${Math.floor(whole / 60)} h ${String(whole % 60).padStart(2, "0")}`;
}

function Dot({ colour }: { colour: string }) {
  return (
    <span
      aria-hidden
      className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
      style={{ backgroundColor: colour }}
    />
  );
}

/**
 * Show everything, once. The dots arrive after the map does, and refitting on
 * every later change would take the map away from whoever is reading it.
 */
function FitOnce({ points }: { points: LatLng[] }) {
  const map = useMap();
  const [fitted, setFitted] = useState(false);
  useEffect(() => {
    if (fitted || points.length === 0) return;
    setFitted(true);
    fit(map, points);
  }, [map, points, fitted]);
  return null;
}

function fit(map: LeafletMap, points: LatLng[], maxZoom = 13) {
  map.fitBounds(
    points.map((point) => [point.lat, point.lng] as [number, number]),
    { padding: [40, 40], maxZoom, animate: false },
  );
}

function PickPoint({ onPick }: { onPick: (at: LatLng) => void }) {
  useMapEvents({ click: ({ latlng }) => onPick({ lat: latlng.lat, lng: latlng.lng }) });
  return null;
}

/** How wide a square of the map one bubble speaks for, in pixels. */
const SQUARE = 56;

function Pins({ pins, details }: { pins: Pin[]; details: (pin: Pin) => ReactNode }) {
  const map = useMap();
  // What is drawn depends on the zoom and on the edges. Read as a store and not
  // counted from its events: the first fit happens between this drawing and its
  // listening, and a missed event left the dots grouped for the zoom before.
  const where = useSyncExternalStore(
    useCallback(
      (changed) => {
        map.on("moveend", changed);
        return () => {
          map.off("moveend", changed);
        };
      },
      [map],
    ),
    () => `${map.getZoom()}/${map.getCenter().lat}/${map.getCenter().lng}`,
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: `where` stands for the map's own state
  const groups = useMemo(() => {
    const zoom = map.getZoom();
    const view = map.getBounds().pad(0.2);
    return groupPins(
      pins.filter((pin) => view.contains([pin.lat, pin.lng])),
      (point) => map.project([point.lat, point.lng], zoom),
      SQUARE,
    );
  }, [pins, map, where]);

  return groups.map((group) => {
    const [only] = group.pins;
    if (group.pins.length === 1 && only)
      return (
        <CircleMarker
          key={`${only.typeId}:${only.id}`}
          center={[only.lat, only.lng]}
          radius={8}
          pathOptions={{ color: only.colour, fillColor: only.colour, fillOpacity: 0.7 }}
        >
          <Popup>{details(only)}</Popup>
        </CircleMarker>
      );
    const colours = new Set(group.pins.map((pin) => pin.colour));
    // Records in one building never come apart, however close the map gets.
    const together = group.pins.every((pin) => pin.lat === only?.lat && pin.lng === only.lng);
    const size = Math.round(Math.min(52, 26 + 6 * Math.log10(group.pins.length) ** 2));
    // One colour when they all have it: a bubble of lost deals is red.
    const colour = colours.size === 1 ? only?.colour : "#475569";
    return (
      // One element holding its own number. A dot with a permanent tooltip on
      // it says the same, and leaves the tooltip behind when it regroups.
      <Marker
        key={group.key}
        position={[group.lat, group.lng]}
        icon={divIcon({
          className: "simitless-map-bubble",
          // A count, so there is nothing in it to escape.
          html: String(group.pins.length),
          iconSize: [size, size],
        })}
        ref={(marker) => {
          const element = marker?.getElement();
          if (element && colour) element.style.backgroundColor = colour;
        }}
        eventHandlers={
          together || map.getZoom() >= map.getMaxZoom()
            ? {}
            : { click: () => fit(map, group.pins, 18) }
        }
      >
        {(together || map.getZoom() >= map.getMaxZoom()) && (
          <Popup maxHeight={240}>
            {group.pins.slice(0, 50).map((pin) => (
              <div key={`${pin.typeId}:${pin.id}`} className="mb-2">
                {details(pin)}
              </div>
            ))}
          </Popup>
        )}
      </Marker>
    );
  });
}

export default defineClientPlugin({
  name: "@simitless/view-map",
  views: [
    {
      kind: "map",
      name: "Map",
      View: MapView,
      ConfigEditor: MapConfigEditor,
      // M43 item 8: no position field, no pins (legacy autofields.req).
      requires: [{ kinds: ["latlng", "latlngmap"] }],
    },
  ],
});
