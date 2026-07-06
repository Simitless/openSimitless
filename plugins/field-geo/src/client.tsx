import { defineClientPlugin } from "@simitless/plugin-sdk/client";
import { asLatLng } from "./index";

export default defineClientPlugin({
  name: "@simitless/field-geo",
  fieldTypes: [
    {
      kind: "latlng",
      Input: ({ value, onChange, autoFocus }) => {
        const coords = asLatLng(value ?? null);
        const set = (part: "lat" | "lng") => (event: React.ChangeEvent<HTMLInputElement>) => {
          const parsed = event.target.valueAsNumber;
          const next = {
            lat: coords?.lat ?? 0,
            lng: coords?.lng ?? 0,
            [part]: Number.isFinite(parsed) ? parsed : 0,
          };
          onChange(next);
        };
        return (
          <span className="flex items-center gap-1 text-sm">
            <input
              className="w-24 rounded border px-2 py-1 text-right"
              type="number"
              step="any"
              placeholder="lat"
              autoFocus={autoFocus}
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
          </span>
        );
      },
      Cell: ({ value }) => {
        const coords = asLatLng(value ?? null);
        return (
          <span className="tabular-nums text-sm">
            {coords ? `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}` : ""}
          </span>
        );
      },
    },
  ],
});
