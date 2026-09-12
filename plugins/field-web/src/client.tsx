import type { FieldConfig } from "@simitless/plugin-sdk";
import {
  defineClientPlugin,
  type FieldConfigEditorProps,
  useAutofocusRef,
} from "@simitless/plugin-sdk/client";
import { asNamedLink } from "./index";

function ButtonConfigEditor({ config, onChange }: FieldConfigEditorProps) {
  const text = (key: string) => (typeof config[key] === "string" ? (config[key] as string) : "");
  return (
    <span className="flex flex-wrap gap-2 text-sm">
      <label className="flex items-center gap-1">
        <span className="text-gray-500">Label</span>
        <input
          className="rounded border px-2 py-0.5"
          value={text("label")}
          onChange={(event) => onChange({ ...config, label: event.target.value })}
        />
      </label>
      <label className="flex items-center gap-1">
        <span className="text-gray-500">URL — {"{{value}}"} inserts the entry id</span>
        <input
          className="w-64 rounded border px-2 py-0.5"
          type="url"
          placeholder="https://example.com/{{value}}"
          value={text("url")}
          onChange={(event) => onChange({ ...config, url: event.target.value })}
        />
      </label>
    </span>
  );
}

function buttonHref(config: FieldConfig, value: unknown): string | null {
  const template = typeof config.url === "string" ? config.url : "";
  if (!template) return null;
  return template.replaceAll("{{value}}", typeof value === "string" ? value : "");
}

export default defineClientPlugin({
  name: "@simitless/field-web",
  fieldTypes: [
    {
      kind: "webcontent",
      Input: ({ value, onChange, autoFocus }) => (
        <input
          className="w-full rounded border px-2 py-1"
          type="url"
          placeholder="https://"
          ref={useAutofocusRef<HTMLInputElement>(autoFocus)}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)}
        />
      ),
      Cell: ({ value }) =>
        typeof value === "string" && value ? (
          <a href={value} target="_blank" rel="noreferrer noopener" className="block" title={value}>
            <iframe
              className="pointer-events-none h-24 w-48 rounded border"
              loading="lazy"
              sandbox=""
              src={value}
              title="web content"
            />
          </a>
        ) : (
          <span />
        ),
    },
    {
      kind: "button",
      ConfigEditor: ButtonConfigEditor,
      Input: ({ config }) => (
        <span className="text-sm text-gray-500 dark:text-gray-400">
          (button “{typeof config.label === "string" ? config.label : "…"}” — nothing to enter)
        </span>
      ),
      Cell: ({ value, config }) => {
        const href = buttonHref(config, value);
        const label = typeof config.label === "string" && config.label ? config.label : "Open";
        return href ? (
          <a
            className="rounded bg-gray-800 px-3 py-1 text-sm text-white hover:bg-gray-700"
            href={href}
            target="_blank"
            rel="noreferrer noopener"
          >
            {label}
          </a>
        ) : (
          <span className="text-gray-500 dark:text-gray-400">{label}</span>
        );
      },
    },
    {
      kind: "namedlink",
      Input: ({ value, onChange, autoFocus }) => {
        const link = asNamedLink((value ?? null) as never);
        const set = (part: "name" | "url") => (event: React.ChangeEvent<HTMLInputElement>) => {
          const next = { name: link?.name ?? "", url: link?.url ?? "", [part]: event.target.value };
          onChange(next.name === "" && next.url === "" ? null : next);
        };
        const nameRef = useAutofocusRef<HTMLInputElement>(autoFocus);
        return (
          <span className="flex flex-wrap gap-1 text-sm">
            <input
              className="w-32 rounded border px-2 py-1"
              placeholder="Name"
              ref={nameRef}
              value={link?.name ?? ""}
              onChange={set("name")}
            />
            <input
              className="w-48 rounded border px-2 py-1"
              type="url"
              placeholder="https://"
              value={link?.url ?? ""}
              onChange={set("url")}
            />
          </span>
        );
      },
      Cell: ({ value }) => {
        const link = asNamedLink((value ?? null) as never);
        return link ? (
          <a
            className="text-blue-600 hover:underline"
            href={link.url}
            target="_blank"
            rel="noreferrer noopener"
          >
            {link.name}
          </a>
        ) : (
          <span />
        );
      },
    },
  ],
});
