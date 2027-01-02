import { useAppsOrigin } from "../appsOrigin";
import { FIELD_WIDTHS, fieldLayout } from "../fieldLayout";
import type { Condition } from "@simitless/plugin-sdk";
import { HelpTip, isViewEligible, optionColorsOf } from "@simitless/plugin-sdk/client";
import FieldDefaultEditor from "./FieldDefaultEditor";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  api,
  type ConnectorConfigField,
  type ChildAggregate,
  type DataConstraint,
  externalWidgetKind,
  type FieldIndexState,
  type TypeNode,
} from "../api";
import { relicenseWarning } from "../licences";
import { clientRegistry } from "../plugins";
import AiSchemaTools from "./AiSchemaTools";
import EmbedSnippet from "./EmbedSnippet";
import GroupRulesEditor from "./GroupRulesEditor";
import IssuingEditor from "./IssuingEditor";
import { issuingOf } from "../issuing";
import RecordRulesEditor from "./RecordRulesEditor";
import ScheduleZoneNote from "./ScheduleZoneNote";
import TwoWaySync, { describeSync } from "./TwoWaySync";
import { LicencePicker } from "./LicenceControls";
import { useT } from "../i18n";

const CONDITION_OPS: { value: Condition["op"]; label: string; needsValue: boolean }[] = [
  { value: "notEmpty", label: "is not empty", needsValue: false },
  { value: "empty", label: "is empty", needsValue: false },
  { value: "eq", label: "equals", needsValue: true },
  { value: "neq", label: "does not equal", needsValue: true },
  { value: "gt", label: "is greater than", needsValue: true },
  { value: "lt", label: "is less than", needsValue: true },
  { value: "contains", label: "contains", needsValue: true },
];

/**
 * `requiredIf` (M53b): required only when every listed sibling-field
 * condition holds (AND). Same-record only — the server's `conditionHolds`
 * (apps/server/src/modules/entries/validate.ts) reads `data[fieldId]` of the
 * entry being written, nothing cross-entry, so the picker only offers this
 * table's own fields.
 */
function RequiredIfEditor({
  fieldId,
  siblingFields,
  value,
  onChange,
}: {
  /** Excluded from the picker — a field can't condition on itself. Null while creating (nothing to exclude yet). */
  fieldId: string | null;
  siblingFields: TypeNode[];
  value: Condition[];
  onChange: (next: Condition[]) => void;
}) {
  const t = useT();
  const candidates = siblingFields.filter((field) => field.id !== fieldId);
  const update = (index: number, patch: Partial<Condition>) =>
    onChange(value.map((condition, i) => (i === index ? { ...condition, ...patch } : condition)));
  const remove = (index: number) => onChange(value.filter((_, i) => i !== index));

  return (
    <div className="mt-1 flex flex-wrap items-center gap-1 text-xs text-gray-500">
      <span>required if</span>
      {value.map((condition, index) => {
        const opMeta = CONDITION_OPS.find((candidate) => candidate.value === condition.op);
        return (
          <span key={index} className="flex items-center gap-1 rounded border bg-white px-1 py-0.5">
            <select
              className="rounded border px-1 py-0.5"
              value={condition.fieldId}
              onChange={(event) => update(index, { fieldId: event.target.value })}
            >
              {candidates.map((field) => (
                <option key={field.id} value={field.id}>
                  {field.name}
                </option>
              ))}
            </select>
            <select
              className="rounded border px-1 py-0.5"
              value={condition.op}
              onChange={(event) =>
                update(index, { op: event.target.value as Condition["op"], value: undefined })
              }
            >
              {CONDITION_OPS.map((op) => (
                <option key={op.value} value={op.value}>
                  {op.label}
                </option>
              ))}
            </select>
            {opMeta?.needsValue && (
              <input
                className="w-20 rounded border px-1 py-0.5"
                placeholder={t("schema.valuePlaceholder")}
                value={String(condition.value ?? "")}
                onChange={(event) => {
                  const raw = event.target.value;
                  const asNumber = condition.op === "gt" || condition.op === "lt";
                  update(index, { value: asNumber ? Number(raw) || 0 : raw });
                }}
              />
            )}
            <button
              type="button"
              className="text-red-600 hover:underline"
              onClick={() => remove(index)}
            >
              ×
            </button>
          </span>
        );
      })}
      <button
        type="button"
        className="text-gray-600 hover:underline disabled:opacity-40"
        disabled={candidates.length === 0}
        onClick={() => {
          const first = candidates[0];
          if (first) onChange([...value, { fieldId: first.id, op: "notEmpty" }]);
        }}
      >
        + condition
      </button>
    </div>
  );
}

/**
 * Per-connector schedule editor (M39 P2): a cron expression, same shape as a
 * workflow's `schedule` trigger. Inline rather than a separate form, since
 * changing it is a PATCH now (not a delete-and-recreate that would reset
 * `lastSyncAt` and make the very next scan think the connector had never run).
 */
function ScheduleEditor({
  workspaceId,
  appId,
  connector,
  onChanged,
}: {
  workspaceId: string;
  appId: string;
  connector: { id: string; config: Record<string, unknown> };
  onChanged: () => void;
}) {
  const t = useT();
  const stored = typeof connector.config.schedule === "string" ? connector.config.schedule : "";
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? stored;
  const save = useMutation({
    mutationFn: () =>
      api.updateConnector(workspaceId, appId, connector.id, { schedule: value.trim() || null }),
    onSuccess: () => {
      setDraft(null);
      onChanged();
    },
  });
  return (
    <span className="flex items-center gap-1">
      <input
        className="w-32 rounded border px-1.5 py-0.5 text-xs"
        placeholder={t("schema.syncSchedulePlaceholder")}
        aria-label={t("schema.syncSchedule")}
        value={value}
        onChange={(event) => setDraft(event.target.value)}
      />
      <HelpTip label={t("schema.helpSyncSchedule")}>
        {t("schema.proseSyncSchedule", { example: "0 * * * *" })}
      </HelpTip>
      {value.trim() !== "" && <ScheduleZoneNote workspaceId={workspaceId} />}
      {draft !== null && draft !== stored && (
        <button
          className="text-xs text-blue-600 hover:underline disabled:opacity-50"
          type="button"
          disabled={save.isPending}
          onClick={() => save.mutate()}
        >
          {t("schema.saveLower")}
        </button>
      )}
      {save.isError && <span className="text-xs text-red-600">{save.error.message}</span>}
    </span>
  );
}

/** Connector kinds registered before M39 P3 gave every one its own `configFields`. */
const FALLBACK_CONNECTOR_FIELDS: ConnectorConfigField[] = [
  { key: "url", label: "URL", kind: "url", required: true },
];

/** M39: external data connectors that pull rows into this table, on demand or on a schedule. */
function ConnectorsSection({
  workspaceId,
  appId,
  table,
  fields,
}: {
  workspaceId: string;
  appId: string;
  table: TypeNode;
  fields: TypeNode[];
}) {
  const t = useT();
  const queryClient = useQueryClient();
  const [kind, setKind] = useState("http-json");
  const [configValues, setConfigValues] = useState<Record<string, string>>({});
  const [matchFieldId, setMatchFieldId] = useState("");
  const [syncResult, setSyncResult] = useState<string | null>(null);

  const kinds = useQuery({ queryKey: ["connector-kinds"], queryFn: api.connectorKinds });
  const activeFields =
    kinds.data?.find((option) => option.kind === kind)?.configFields ?? FALLBACK_CONNECTOR_FIELDS;
  const list = useQuery({
    queryKey: ["connectors", workspaceId, appId, table.id],
    queryFn: () => api.connectors(workspaceId, appId, table.id),
  });
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["connectors", workspaceId, appId, table.id] });
  const fieldName = (id: string) => fields.find((field) => field.id === id)?.name ?? id;

  const canSubmit = activeFields
    .filter((field) => field.required)
    .every((field) => (configValues[field.key] ?? "").trim() !== "");

  const add = useMutation({
    mutationFn: () =>
      api.createConnector(workspaceId, appId, {
        typeId: table.id,
        kind,
        config: {
          ...Object.fromEntries(
            activeFields
              .map((field) => [field.key, (configValues[field.key] ?? "").trim()] as const)
              .filter(([, value]) => value !== ""),
          ),
          ...(matchFieldId ? { matchFieldId } : {}),
        },
      }),
    onSuccess: () => {
      setConfigValues({});
      setMatchFieldId("");
      void invalidate();
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.deleteConnector(workspaceId, appId, id),
    onSuccess: () => void invalidate(),
  });
  const sync = useMutation({
    mutationFn: (id: string) => api.syncConnector(workspaceId, appId, id),
    onSuccess: (result) => {
      setSyncResult(
        result.sentNew === undefined
          ? `Fetched ${result.fetched}, added ${result.inserted}` +
              (result.updated ? `, updated ${result.updated}` : "") +
              (result.failed ? `, ${result.failed} skipped` : "") +
              "."
          : describeSync(result, t),
      );
      void invalidate();
      void queryClient.invalidateQueries({ queryKey: ["entries", workspaceId, appId, table.id] });
    },
    onError: (error) => setSyncResult(error.message),
  });

  return (
    <div className="mt-4 border-t pt-3">
      <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
        {t("schema.dataConnectors")}
      </h4>
      <p className="mb-2 text-xs text-gray-500 dark:text-gray-400">{t("schema.connectorsHint")}</p>
      <ul className="mb-2 flex flex-col gap-1 text-sm">
        {(list.data ?? []).map((connector) => (
          <li
            key={connector.id}
            className="flex flex-wrap items-center gap-2 rounded-lg border px-2 py-1"
          >
            <span className="font-medium">{connector.kind}</span>
            <span className="truncate text-gray-500">
              {Object.entries(connector.config)
                .filter(([key]) => !["matchFieldId", "schedule", "twoWay"].includes(key))
                .map(([key, value]) => `${key}: ${String(value)}`)
                .join(", ")}
            </span>
            {typeof connector.config.matchFieldId === "string" && (
              <span className="flex items-center gap-1">
                <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-xs text-indigo-800">
                  match: {fieldName(connector.config.matchFieldId)}
                </span>
                <HelpTip label={t("schema.helpConnectorMatch")}>
                  {t("schema.proseConnectorMatch")}
                </HelpTip>
              </span>
            )}
            <ScheduleEditor
              workspaceId={workspaceId}
              appId={appId}
              connector={connector}
              onChanged={invalidate}
            />
            {connector.lastSyncAt && (
              <span className="text-xs text-gray-500 dark:text-gray-400">
                synced {new Date(connector.lastSyncAt).toLocaleString()}
              </span>
            )}
            <button
              className="rounded border px-2 py-0.5 text-xs text-blue-600 hover:bg-blue-50 disabled:opacity-50"
              type="button"
              disabled={sync.isPending}
              onClick={() => sync.mutate(connector.id)}
            >
              {t("schema.syncNow")}
            </button>
            <button
              className="text-xs text-red-600 dark:text-red-400 hover:underline"
              type="button"
              onClick={() => remove.mutate(connector.id)}
            >
              {t("schema.delete")}
            </button>
            {kinds.data?.find((option) => option.kind === connector.kind)?.twoWay && (
              <TwoWaySync
                workspaceId={workspaceId}
                appId={appId}
                connector={connector}
                fields={fields}
                onChanged={invalidate}
              />
            )}
          </li>
        ))}
      </ul>
      {syncResult && <p className="mb-2 text-xs text-gray-600">{syncResult}</p>}
      <form
        className="flex flex-wrap items-center gap-2 text-sm"
        onSubmit={(event) => {
          event.preventDefault();
          if (canSubmit) add.mutate();
        }}
      >
        <select
          className="rounded-lg border px-2 py-1.5"
          aria-label={t("schema.connectorKindLabel")}
          value={kind}
          onChange={(event) => {
            setKind(event.target.value);
            setConfigValues({});
          }}
        >
          {(kinds.data ?? [{ kind: "http-json", label: "HTTP JSON API", configFields: [] }]).map(
            (option) => (
              <option key={option.kind} value={option.kind}>
                {option.label}
              </option>
            ),
          )}
        </select>
        {activeFields.map((field) => (
          <ConnectorConfigInput
            key={field.key}
            field={field}
            value={configValues[field.key] ?? ""}
            onChange={(value) =>
              setConfigValues((previous) => ({ ...previous, [field.key]: value }))
            }
          />
        ))}
        <select
          className="rounded-lg border px-2 py-1.5"
          aria-label={t("schema.matchField")}
          value={matchFieldId}
          onChange={(event) => setMatchFieldId(event.target.value)}
        >
          <option value="">— always insert —</option>
          {fields
            .filter((field) => field.kind !== "object")
            .map((field) => (
              <option key={field.id} value={field.id}>
                {t("schema.matchOnField", { name: field.name })}
              </option>
            ))}
        </select>
        <HelpTip label={t("schema.helpConnectorMatch")}>{t("schema.proseConnectorMatch")}</HelpTip>
        <button
          className="rounded-lg border px-3 py-1.5 disabled:opacity-50"
          type="submit"
          disabled={add.isPending || !canSubmit}
        >
          {t("schema.addConnector")}
        </button>
      </form>
      {add.isError && <p className="mt-1 text-xs text-red-600">{add.error.message}</p>}
    </div>
  );
}

/**
 * One control in a connector's "add connector" form, rendered from the
 * plugin's own declared `configFields` (M39 P3) instead of a hard-coded
 * url/arrayPath pair — the same split `WorkflowConfigField` made for
 * actions/triggers. `secret` hints a `{secret:NAME}` credential reference
 * rather than a raw value, since connector config is stored as plain,
 * unencrypted JSON.
 */
function ConnectorConfigInput({
  field,
  value,
  onChange,
}: {
  field: ConnectorConfigField;
  value: string;
  onChange: (value: string) => void;
}) {
  // No `t` here on purpose: every label this renders comes from the connector
  // plugin's own config schema, which is the plugin author's text, not ours.
  if (field.kind === "secret") {
    return (
      <input
        className="min-w-40 flex-1 rounded-lg border px-3 py-1.5 font-mono text-xs"
        placeholder="{secret:NAME}"
        title={field.help ?? "use a stored workspace credential, never the key itself"}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  }
  return (
    <input
      className="min-w-40 flex-1 rounded-lg border px-3 py-1.5"
      type={field.kind === "url" ? "url" : "text"}
      placeholder={field.help ?? field.label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

/** What `table.config.inboundHook` looks like once minted — see modules/inboundHooks. */
interface InboundHookValue {
  secret: string;
  map: Record<string, string>;
  matchFieldId?: string;
}

/**
 * M45 n8n bridge: the inverse of the public create link below — a URL an
 * external system (n8n, Zapier, Stripe…) POSTs JSON to instead of a person
 * filling a form. The maker maps incoming JSON keys (dot-paths allowed) to
 * fields, optionally naming a match field so repeated deliveries update one
 * record instead of piling up duplicates. Minting always resends the whole
 * mapping — there is no partial update, same as `ConnectorsSection`'s config.
 */
function InboundHookSection({
  workspaceId,
  appId,
  table,
  fields,
  onChanged,
}: {
  workspaceId: string;
  appId: string;
  table: TypeNode;
  fields: TypeNode[];
  onChanged: () => void;
}) {
  const t = useT();
  const hook = (table.config.inboundHook as InboundHookValue | undefined) ?? null;
  const [copied, setCopied] = useState(false);
  const [draftMap, setDraftMap] = useState<Record<string, string> | null>(null);
  const [matchOverride, setMatchOverride] = useState<string | null>(null);
  const [newKey, setNewKey] = useState("");
  const [newFieldId, setNewFieldId] = useState(fields[0]?.id ?? "");

  const map = draftMap ?? hook?.map ?? {};
  const matchFieldId = matchOverride ?? hook?.matchFieldId ?? "";
  const fieldName = (id: string) => fields.find((field) => field.id === id)?.name ?? id;

  const mint = useMutation({
    mutationFn: () =>
      api.mintInboundHook(workspaceId, appId, table.id, {
        map,
        // A match field only does anything if it is also mapped — otherwise
        // no payload ever fills it, so the "existing record" lookup never
        // fires. Dropping a stale selection here rather than in the <select>
        // keeps that constraint enforced without fighting the user's clicks.
        ...(matchFieldId && Object.values(map).includes(matchFieldId) ? { matchFieldId } : {}),
      }),
    onSuccess: () => {
      setDraftMap(null);
      setMatchOverride(null);
      onChanged();
    },
  });
  const revoke = useMutation({
    mutationFn: () => api.revokeInboundHook(workspaceId, appId, table.id),
    onSuccess: () => {
      setDraftMap(null);
      setMatchOverride(null);
      onChanged();
    },
  });

  const url = hook ? `${window.location.origin}/api/hooks/${workspaceId}/${hook.secret}` : null;
  const mappedFieldIds = [...new Set(Object.values(map))];

  return (
    <div className="mt-4 border-t pt-3">
      <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
        {t("schema.inboundWebhook")}
      </h4>
      <p className="mb-2 text-xs text-gray-500 dark:text-gray-400">{t("schema.webhookHint")}</p>
      {url && (
        <p className="mb-2 flex flex-wrap items-center gap-2 text-sm text-gray-500">
          <code className="max-w-72 truncate rounded bg-gray-100 px-2 py-0.5 text-xs">{url}</code>
          <button
            className="text-xs hover:underline"
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(url);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? "copied ✓" : "copy"}
          </button>
        </p>
      )}
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        {Object.entries(map).map(([key, fieldId]) => (
          <span
            key={key}
            className="flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs"
          >
            <code>{key}</code> → {fieldName(fieldId)}
            <button
              type="button"
              className="text-gray-500 dark:text-gray-400 hover:text-red-600 dark:text-red-400"
              title={`stop mapping "${key}"`}
              onClick={() =>
                setDraftMap(Object.fromEntries(Object.entries(map).filter(([k]) => k !== key)))
              }
            >
              ×
            </button>
          </span>
        ))}
        {Object.keys(map).length === 0 && (
          <span className="text-xs text-gray-500 dark:text-gray-400">No mapped keys yet.</span>
        )}
      </div>
      <form
        className="mb-2 flex flex-wrap items-center gap-2 text-sm"
        onSubmit={(event) => {
          event.preventDefault();
          if (!newKey.trim() || !newFieldId) return;
          setDraftMap({ ...map, [newKey.trim()]: newFieldId });
          setNewKey("");
        }}
      >
        <input
          className="w-48 rounded-lg border px-2 py-1 text-xs"
          placeholder={t("schema.incomingKeyPlaceholder")}
          value={newKey}
          onChange={(event) => setNewKey(event.target.value)}
        />
        <span className="text-gray-500 dark:text-gray-400">→</span>
        <select
          className="rounded-lg border px-2 py-1 text-xs"
          aria-label={t("schema.mapToFieldLabel")}
          data-testid="inbound-hook-map-field"
          value={newFieldId}
          onChange={(event) => setNewFieldId(event.target.value)}
        >
          {fields.map((field) => (
            <option key={field.id} value={field.id}>
              {field.name}
            </option>
          ))}
        </select>
        <button className="rounded border px-2 py-0.5 text-xs" type="submit">
          + map key
        </button>
      </form>
      <div className="flex flex-wrap items-center gap-2 text-sm text-gray-500">
        <label className="flex items-center gap-1">
          {t("schema.matchOn")}
          <select
            className="rounded-lg border px-2 py-1"
            aria-label={t("schema.deliveryMatchField")}
            value={mappedFieldIds.includes(matchFieldId) ? matchFieldId : ""}
            onChange={(event) => setMatchOverride(event.target.value)}
          >
            <option value="">— always create —</option>
            {mappedFieldIds.map((fieldId) => (
              <option key={fieldId} value={fieldId}>
                {fieldName(fieldId)}
              </option>
            ))}
          </select>
        </label>
        <HelpTip label={t("schema.helpDeliveryMatch")}>{t("schema.proseDeliveryMatch")}</HelpTip>
        <button
          className="rounded-lg border px-3 py-1.5 text-xs disabled:opacity-50"
          type="button"
          disabled={Object.keys(map).length === 0 || mint.isPending}
          onClick={() => mint.mutate()}
        >
          {hook ? "Rotate (new URL)" : "Create webhook"}
        </button>
        {hook && (
          <button
            className="text-xs text-red-600 hover:underline"
            type="button"
            onClick={() => revoke.mutate()}
          >
            {t("schema.revoke")}
          </button>
        )}
      </div>
      {(mint.isError || revoke.isError) && (
        <p className="mt-1 text-xs text-red-600">{(mint.error ?? revoke.error)?.message}</p>
      )}
    </div>
  );
}

/** Kinds whose values are human language, i.e. worth translating (M58). */
const TRANSLATABLE_KINDS = new Set(["text", "textblock", "richtext", "webcontent"]);

/**
 * What a field's indexes look like to a maker (M61 §5).
 *
 * Two facts, deliberately kept apart. **Requested** is `config.indexed` — what
 * the maker asked for, which is a statement about the field. **State** is what
 * Postgres reports about the actual indexes, which is the only thing that says
 * whether filtering that field is fast right now. They disagree in both
 * directions and each disagreement is worth seeing:
 *
 * - requested but still `building` — the tick took effect, the build is running
 * - requested and `absent` — scheduled, not started (or the process restarted)
 * - **not** requested and `ready` — §10 Q1's on-demand build: somebody filtered
 *   or sorted on this field and the index was created for them. Showing it
 *   stops a maker ticking a box for something they already have.
 *
 * There is no error state, on purpose. An index Postgres has marked invalid is
 * indistinguishable from one being dropped concurrently, and neither is
 * something a maker can act on — see `indexStatesOf`.
 */
const INDEX_LABELS: Record<
  FieldIndexState,
  { chip: string; label: string; hint: string; tone: string }
> = {
  ready: {
    chip: "⚡",
    label: "indexed",
    hint: "Filtering and sorting on this field use an index.",
    tone: "text-green-700",
  },
  building: {
    chip: "◷",
    label: "indexing…",
    hint: "Postgres is building the index now. Filters work meanwhile; they are just not fast yet.",
    tone: "text-amber-600",
  },
  absent: {
    chip: "",
    label: "not built yet",
    hint: "No index exists yet. One is built on the first filter or sort, or when you tick “indexed”.",
    tone: "text-gray-500",
  },
};

/**
 * The one-glyph marker on a field chip, next to `*` for required and `⭑` for
 * unique. Absent draws nothing: a field nobody has filtered on is the normal
 * case and does not need a badge saying so.
 */
function IndexChip({ state }: { state: FieldIndexState | undefined }) {
  if (!state || state === "absent") return null;
  const { chip, label, hint, tone } = INDEX_LABELS[state];
  return (
    <span className={`ml-1 ${tone}`} title={`${label} — ${hint}`}>
      {chip}
    </span>
  );
}

/** Select-family kinds whose option labels can carry translations (M58 P2). */
const OPTION_LABELLED_KINDS = new Set([
  "dropdownselect",
  "valueselect",
  "buttonselect",
  "carouselselect",
  "namedselect",
  "indexselect",
  "multinamedselect",
  "categoriestags",
  "valuesuggest",
]);

/**
 * M58 P2 — translated display labels for select options: stored values stay
 * the default-language options; public pages viewed in a content language
 * show these labels instead. One tab per declared language.
 */
function OptionLabelsEditor({
  workspaceId,
  appId,
  field,
  contentLangs,
}: {
  workspaceId: string;
  appId: string;
  field: TypeNode;
  contentLangs: string[];
}) {
  const t = useT();
  const queryClient = useQueryClient();
  const [lang, setLang] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, string> | null>(null);
  const options = Array.isArray(field.config.options)
    ? (field.config.options as unknown[]).filter(
        (option): option is string => typeof option === "string",
      )
    : [];
  const stored =
    (field.config.optionLabels as Record<string, Record<string, string>> | undefined) ?? {};
  const save = useMutation({
    mutationFn: () => {
      const cleaned = Object.fromEntries(
        Object.entries(draft ?? {}).filter(([, label]) => label.trim() !== ""),
      );
      const nextAll: Record<string, Record<string, string>> = { ...stored };
      if (Object.keys(cleaned).length > 0) nextAll[lang!] = cleaned;
      else delete nextAll[lang!];
      return api.updateType(workspaceId, appId, field.id, {
        config: {
          ...field.config,
          optionLabels: Object.keys(nextAll).length > 0 ? nextAll : undefined,
        },
      });
    },
    onSuccess: () => {
      setDraft(null);
      void queryClient.invalidateQueries({ queryKey: ["types", workspaceId, appId] });
    },
  });
  if (contentLangs.length === 0 || !OPTION_LABELLED_KINDS.has(field.kind) || options.length === 0)
    return null;
  const values = draft ?? stored[lang ?? ""] ?? {};
  return (
    <div className="mt-3 border-t pt-2 text-sm">
      <div className="flex flex-wrap items-center gap-2 text-gray-500">
        {t("schema.optionLabelsIn")}
        {contentLangs.map((code) => (
          <button
            key={code}
            type="button"
            className={`rounded-full border px-2 py-0.5 text-xs ${
              lang === code ? "border-indigo-400 bg-indigo-50 text-indigo-800" : ""
            }`}
            onClick={() => {
              setLang(lang === code ? null : code);
              setDraft(null);
            }}
          >
            {code} {Object.keys(stored[code] ?? {}).length}/{options.length}
          </button>
        ))}
      </div>
      {lang && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {options.map((option) => (
            <label key={option} className="flex items-center gap-1 text-xs text-gray-500">
              {option} →
              <input
                className="w-28 rounded border px-2 py-1"
                placeholder={option}
                value={values[option] ?? ""}
                onChange={(event) =>
                  setDraft({ ...(draft ?? stored[lang] ?? {}), [option]: event.target.value })
                }
              />
            </label>
          ))}
          <button
            className="rounded border px-3 py-1 disabled:opacity-50"
            type="button"
            disabled={draft === null || save.isPending}
            onClick={() => save.mutate()}
          >
            {t("schema.saveLabels")}
          </button>
          {save.isError && <span className="text-xs text-red-600">{save.error.message}</span>}
        </div>
      )}
    </div>
  );
}

/** Kinds the server refuses to convert (computed/file/reference values). */
const UNCONVERTIBLE = new Set([
  "calculation",
  "enrichment",
  "file",
  "image",
  "audio",
  "video",
  "objectselect",
  "objectsuggest",
  "multiselect",
  "userselect",
  "userstags",
]);

/**
 * M59 field-kind conversion (legacy data migration): preview first — the
 * dry run reports how many values survive and shows before/after samples —
 * then convert for real. Values that can't survive are dropped, which the
 * preview says out loud before anything is written.
 */
function KindConverter({
  workspaceId,
  appId,
  field,
  kinds,
  onConverted,
}: {
  workspaceId: string;
  appId: string;
  field: TypeNode;
  kinds: string[];
  onConverted: () => void;
}) {
  const t = useT();
  const [target, setTarget] = useState("");
  // M59 P2 args (legacy format/joint/radix), sent with preview AND convert.
  const [decimalComma, setDecimalComma] = useState(false);
  const [separator, setSeparator] = useState("");
  const [radix, setRadix] = useState("");
  const args = (() => {
    const built = {
      ...(decimalComma ? { decimalComma: true } : {}),
      ...(separator.trim() ? { separator: separator.trim() } : {}),
      ...(radix && Number(radix) >= 2 ? { radix: Number(radix) } : {}),
    };
    return Object.keys(built).length > 0 ? built : undefined;
  })();
  const preview = useMutation({
    mutationFn: () =>
      api.convertFieldKind(workspaceId, appId, field.id, { kind: target, dryRun: true, args }),
  });
  const convert = useMutation({
    mutationFn: () => api.convertFieldKind(workspaceId, appId, field.id, { kind: target, args }),
    onSuccess: onConverted,
  });
  if (UNCONVERTIBLE.has(field.kind)) return null;
  const result = preview.data;
  const NUMERIC_TARGETS = new Set(["number", "money", "slider", "duration", "rating"]);
  const LIST_TARGETS = new Set(["tags", "categoriestags", "multinamedselect"]);
  return (
    <div className="mt-3 border-t pt-2 text-sm">
      <div className="flex flex-wrap items-center gap-2 text-gray-500">
        {t("schema.changeKindTo")}
        <select
          className="rounded-lg border px-2 py-1"
          value={target}
          onChange={(event) => {
            setTarget(event.target.value);
            preview.reset();
            convert.reset();
          }}
        >
          <option value="">…</option>
          {kinds
            .filter((kind) => kind !== field.kind && !UNCONVERTIBLE.has(kind))
            .map((kind) => (
              <option key={kind} value={kind}>
                {kind}
              </option>
            ))}
        </select>
        {target && NUMERIC_TARGETS.has(target) && (
          <span className="flex items-center gap-1">
            <label className="flex items-center gap-1 text-xs">
              <input
                type="checkbox"
                checked={decimalComma}
                onChange={(event) => {
                  setDecimalComma(event.target.checked);
                  preview.reset();
                }}
              />
              {t("schema.commaDecimals")}
            </label>
            <HelpTip label={t("schema.helpCommaDecimals")}>
              {t("schema.proseCommaDecimals")}
            </HelpTip>
          </span>
        )}
        {target && NUMERIC_TARGETS.has(target) && (
          <span className="flex items-center gap-1">
            <input
              className="w-16 rounded border px-2 py-1 text-xs"
              placeholder={t("schema.radixPlaceholder")}
              aria-label={t("schema.numberBase")}
              value={radix}
              onChange={(event) => {
                setRadix(event.target.value.replaceAll(/\D/g, ""));
                preview.reset();
              }}
            />
            <HelpTip label={t("schema.helpNumberBase")}>{t("schema.proseNumberBase")}</HelpTip>
          </span>
        )}
        {target && LIST_TARGETS.has(target) && (
          <span className="flex items-center gap-1">
            <input
              className="w-20 rounded border px-2 py-1 text-xs"
              placeholder={t("schema.separatorPlaceholder")}
              aria-label={t("schema.listSeparator")}
              value={separator}
              onChange={(event) => {
                setSeparator(event.target.value);
                preview.reset();
              }}
            />
            <HelpTip label={t("schema.helpListSeparator")}>
              {t("schema.proseListSeparator")}
            </HelpTip>
          </span>
        )}
        <button
          className="rounded-lg border px-3 py-1 disabled:opacity-50"
          type="button"
          disabled={!target || preview.isPending}
          onClick={() => preview.mutate()}
        >
          {t("schema.previewConversion")}
        </button>
        {result && (
          <button
            className="rounded-lg bg-amber-600 px-3 py-1 text-white disabled:opacity-50"
            type="button"
            disabled={convert.isPending}
            onClick={() => {
              if (
                result.dropped === 0 ||
                window.confirm(
                  `${result.dropped} of ${result.withValue} value(s) cannot be converted and will be DROPPED. Convert anyway?`,
                )
              )
                convert.mutate();
            }}
          >
            Convert {result.withValue} value(s)
          </button>
        )}
      </div>
      {result && (
        <div className="mt-1 text-xs text-gray-500">
          <p>
            {result.converted} of {result.withValue} value(s) convert cleanly
            {result.dropped > 0 && (
              <span className="text-amber-700"> · {result.dropped} would be dropped (lossy)</span>
            )}
          </p>
          {result.options && (
            <p className="truncate">
              options seeded from the data: {result.options.join(", ") || "(none)"}
            </p>
          )}
          {result.samples.map((sample, index) => (
            <p key={index} className="truncate font-mono">
              {JSON.stringify(sample.before)} → {JSON.stringify(sample.after)}
            </p>
          ))}
        </div>
      )}
      {(preview.isError || convert.isError) && (
        <p className="mt-1 text-xs text-red-600">{(preview.error ?? convert.error)?.message}</p>
      )}
    </div>
  );
}

/**
 * B15 — per-type public create link (legacy `linkcreate` /
 * `?createRecord=<secret>`): mint a secret URL anyone can use to submit one
 * kind of record. Rotating mints a new secret (the old link dies); revoking
 * kills it outright.
 */
/** M48 P2: what external portal users may see/do in a portal-visible table. */
interface PortalAccessValue {
  mode?: "own" | "filter" | "all";
  filters?: { fieldId: string; op: string; value?: unknown }[];
  submit?: boolean;
}

const PORTAL_FILTER_OPS = [
  { op: "eq", label: "equals" },
  { op: "neq", label: "is not" },
  { op: "contains", label: "contains" },
  { op: "notEmpty", label: "is not empty" },
  { op: "empty", label: "is empty" },
];

function PortalAccessEditor({
  fields,
  value,
  onChange,
}: {
  fields: { id: string; name: string }[];
  value: PortalAccessValue;
  onChange: (next: PortalAccessValue) => void;
}) {
  const t = useT();
  const mode = value.mode ?? "own";
  const filters = value.filters ?? [];
  const patch = (next: Partial<PortalAccessValue>) => onChange({ ...value, ...next });
  const setFilter = (
    index: number,
    next: Partial<{ fieldId: string; op: string; value?: unknown }>,
  ) =>
    patch({
      filters: filters.map((filter, i) => (i === index ? { ...filter, ...next } : filter)),
    });

  return (
    <div className="mt-2 rounded-lg border border-indigo-100 bg-indigo-50/40 p-3 text-sm">
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-1 text-gray-600">
          {t("schema.portalUsersSee")}
          <select
            className="rounded-lg border px-2 py-1.5"
            value={mode}
            onChange={(event) => patch({ mode: event.target.value as PortalAccessValue["mode"] })}
          >
            <option value="own">only their own records</option>
            {/* M48 — the middle ground between one person and everybody: a
              supplier's staff share their company's records. An end-user
              in no organisation falls back to their own rows. */}
            <option value="org">their organisation's records</option>
            <option value="filter">records matching rules…</option>
            <option value="all">all records</option>
          </select>
        </label>
        <label className="flex items-center gap-1 text-gray-600">
          <input
            type="checkbox"
            checked={value.submit !== false}
            onChange={(event) => patch({ submit: event.target.checked ? undefined : false })}
          />
          {t("schema.acceptSubmissions")}
        </label>
      </div>
      {mode === "filter" && (
        <div className="mt-2 flex flex-col gap-1.5">
          {filters.map((filter, index) => (
            <div key={index} className="flex flex-wrap items-center gap-1.5">
              <select
                className="rounded-lg border px-2 py-1"
                value={filter.fieldId}
                onChange={(event) => setFilter(index, { fieldId: event.target.value })}
              >
                {fields.map((field) => (
                  <option key={field.id} value={field.id}>
                    {field.name}
                  </option>
                ))}
              </select>
              <select
                className="rounded-lg border px-2 py-1"
                value={filter.op}
                onChange={(event) => setFilter(index, { op: event.target.value })}
              >
                {PORTAL_FILTER_OPS.map((candidate) => (
                  <option key={candidate.op} value={candidate.op}>
                    {candidate.label}
                  </option>
                ))}
              </select>
              {filter.op !== "empty" && filter.op !== "notEmpty" && (
                <input
                  className="rounded-lg border px-2 py-1"
                  placeholder={t("schema.valueOrMePlaceholder")}
                  value={
                    typeof filter.value === "string" ? filter.value : String(filter.value ?? "")
                  }
                  onChange={(event) => setFilter(index, { value: event.target.value })}
                />
              )}
              <button
                type="button"
                className="text-xs text-red-600 dark:text-red-400 hover:underline"
                onClick={() => patch({ filters: filters.filter((_, i) => i !== index) })}
              >
                {t("schema.remove")}
              </button>
            </div>
          ))}
          <div>
            <button
              type="button"
              className="text-xs text-indigo-600 hover:underline"
              disabled={fields.length === 0}
              onClick={() =>
                patch({
                  filters: [
                    ...filters,
                    { fieldId: fields[0]?.id ?? "", op: "eq", value: "{{me.email}}" },
                  ],
                })
              }
            >
              {t("schema.addRule")}
            </button>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {t("schema.portalRulesA")} <code>{"{{me.email}}"}</code>, <code>{"{{me.name}}"}</code>,{" "}
            <code>{"{{me.id}}"}</code>. {t("schema.portalRulesB")}{" "}
            <em>{t("schema.portalRulesEquals")}</em> <code>{"{{me.email}}"}</code>{" "}
            {t("schema.portalRulesC")}
          </p>
        </div>
      )}
    </div>
  );
}

function CreateLinkControl({
  workspaceId,
  appId,
  table,
  onChanged,
}: {
  workspaceId: string;
  appId: string;
  table: TypeNode;
  onChanged: () => void;
}) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const mint = useMutation({
    mutationFn: () => api.mintCreateLink(workspaceId, appId, table.id),
    onSuccess: onChanged,
  });
  const revoke = useMutation({
    mutationFn: () => api.revokeCreateLink(workspaceId, appId, table.id),
    onSuccess: onChanged,
  });
  const secret = typeof table.config.createLink === "string" ? table.config.createLink : null;
  // B156 — on the workspace's host on the apps domain, where there is one.
  const appsOrigin = useAppsOrigin(workspaceId);
  const url = secret
    ? `${appsOrigin ?? window.location.origin}/create/${workspaceId}/${secret}`
    : null;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-gray-500">
      <span className="flex items-center gap-1">
        {t("schema.publicCreateLink")}
        <HelpTip label={t("schema.helpCreateLink")}>{t("schema.proseCreateLink")}</HelpTip>
      </span>
      {url ? (
        <>
          <code className="max-w-72 truncate rounded bg-gray-100 px-2 py-0.5 text-xs">{url}</code>
          <button
            className="text-xs hover:underline"
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(url);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? "copied ✓" : "copy"}
          </button>
          <EmbedSnippet url={url} title={`${table.name} submission form`} />
          <button
            className="text-xs hover:underline"
            type="button"
            title={t("schema.mintNewSecret")}
            onClick={() => mint.mutate()}
          >
            {t("schema.rotate")}
          </button>
          <button
            className="text-xs text-red-600 hover:underline"
            type="button"
            onClick={() => revoke.mutate()}
          >
            {t("schema.revoke")}
          </button>
        </>
      ) : (
        <button
          className="rounded-lg border px-2.5 py-1 text-xs"
          type="button"
          disabled={mint.isPending}
          onClick={() => mint.mutate()}
        >
          {t("schema.createLink")}
        </button>
      )}
      {(mint.isError || revoke.isError) && (
        <span className="text-xs text-red-600">{(mint.error ?? revoke.error)?.message}</span>
      )}
    </div>
  );
}

/**
 * Schema designer for one table: its fields and its nested sub-tables.
 * Relation ConfigEditors receive the available tables through a transient
 * `_tables` config key (stripped before saving).
 */
const WIDTH_LABELS = {
  half: "schema.widthHalf",
  full: "schema.widthFull",
  third: "schema.widthThird",
} as const;

export default function SchemaPanel({
  workspaceId,
  appId,
  table,
  fields,
  subTables = [],
  allTables = [],
  parentFields = [],
}: {
  workspaceId: string;
  appId: string;
  table: TypeNode;
  fields: TypeNode[];
  /** Nested object nodes under this table. */
  subTables?: TypeNode[];
  /** Every table in the app (relation targets). */
  allTables?: { id: string; name: string }[];
  /** The enclosing table's fields, when this is a sub-table (group rules). */
  parentFields?: TypeNode[];
}) {
  const t = useT();
  const queryClient = useQueryClient();
  const fieldTypes = useQuery({ queryKey: ["field-types"], queryFn: api.fieldTypes });
  /** "Link to record", not `objectselect`: a kind's name is ours, its label is the maker's. */
  const kindLabel = (kind: string) =>
    fieldTypes.data?.find((candidate) => candidate.kind === kind)?.name ?? kind;
  /**
   * The live index state of every field in the app, read from the catalog.
   *
   * Polled while a build is running, so "indexing…" resolves on its own — a
   * maker who ticks the box should not have to reload to learn it finished.
   *
   * And polled for a short window after any schema change, because a **drop**
   * cannot be watched the same way: `pg_stat_progress_create_index` reports
   * builds only, so turning the toggle off has no in-progress state to observe.
   * Without the window the readout kept showing "indexed" for a field whose
   * index was already gone — the one refetch fired on save landing before the
   * concurrent drop had finished. Both conditions expire, so an idle schema
   * editor makes no requests.
   */
  const [watchIndexesUntil, setWatchIndexesUntil] = useState(0);
  const indexStates = useQuery({
    queryKey: ["field-indexes", workspaceId, appId],
    queryFn: () => api.fieldIndexes(workspaceId, appId),
    refetchInterval: (query) =>
      Object.values(query.state.data ?? {}).some((state) => state === "building") ||
      Date.now() < watchIndexesUntil
        ? 1500
        : false,
  });
  const indexStateOf = (fieldId: string): FieldIndexState | undefined =>
    indexStates.data?.[fieldId];

  /**
   * B42 P2 — the third-party editors installed in this workspace, grouped by
   * the built-in kind each stands in for. A field only offers the picker when
   * something can actually replace its input, so the common case (no plugins
   * installed) adds no control at all.
   */
  const installedPlugins = useQuery({
    queryKey: ["workspace-plugins", workspaceId],
    queryFn: () => api.workspacePlugins(workspaceId),
    staleTime: 60_000,
  });
  const widgetsFor = (kind: string): { value: string; label: string }[] =>
    (installedPlugins.data?.plugins ?? []).flatMap((plugin) =>
      (plugin.manifest.widgets ?? [])
        .filter((widget) => widget.for.includes(kind))
        .map((widget) => ({
          value: externalWidgetKind(plugin.manifest.name, widget.kind),
          label: `${widget.name} — ${plugin.manifest.displayName}`,
        })),
    );
  const invalidateIndexes = () => {
    // Long enough for a concurrent drop to clear, which waits on open readers
    // rather than on anything this code controls; short enough to stop.
    setWatchIndexesUntil(Date.now() + 30_000);
    return queryClient.invalidateQueries({ queryKey: ["field-indexes", workspaceId, appId] });
  };

  /**
   * B15 `displc` — the fields that can stand for a record's colour.
   *
   * A dedicated colour field, or any field carrying a per-option palette (a
   * status select where "blocked" is red). Detected by the config it holds,
   * not by a list of kinds: the SDK resolves the colour the same way, so a
   * field type that gains option colours later appears here without this
   * picker learning its name.
   */
  const colorSources = fields.filter(
    (field) => field.kind === "color" || Object.keys(optionColorsOf(field.config)).length > 0,
  );

  const [name, setName] = useState("");
  const [kind, setKind] = useState("text");
  const [required, setRequired] = useState(false);
  const [unique, setUnique] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [indexed, setIndexed] = useState(false);
  const [pattern, setPattern] = useState("");
  const [defaultValue, setDefaultValue] = useState("");
  const [aclWrite, setAclWrite] = useState("");
  const [aclRead, setAclRead] = useState("");
  const [config, setConfig] = useState<Record<string, unknown>>({});
  const [subTableName, setSubTableName] = useState("");
  const [renameValue, setRenameValue] = useState<string | null>(null);
  // Editing an existing field: its id + a working copy of its editable settings.
  const [editingFieldId, setEditingFieldId] = useState<string | null>(null);
  const [ef, setEf] = useState({
    name: "",
    required: false,
    unique: false,
    readOnly: false,
    pattern: "",
    requiredIf: [] as Condition[],
    aclRead: "",
    aclWrite: "",
  });
  // Working copy of the edited field's plugin config (formula, options, …),
  // so kind-specific editors work on existing fields, not only new ones.
  const [efConfig, setEfConfig] = useState<Record<string, unknown>>({});

  // Per-field permissions (legacy fieldLocker): minimum role, empty = everyone.
  const acl = {
    ...(aclWrite ? { write: aclWrite } : {}),
    ...(aclRead ? { read: aclRead } : {}),
  };

  const ConfigEditor = clientRegistry.getFieldType(kind)?.ConfigEditor;
  /**
   * Transient context handed to kind-specific ConfigEditors and stripped
   * before saving: `_tables` (relation targets) and `_fields` (siblings, for
   * the formula builder's field picker).
   */
  const editorContext = {
    _tables: allTables,
    _fields: fields.map((field) => ({ id: field.id, name: field.name, kind: field.kind })),
    // Server-side formula trace ("test this formula"), bound to this table.
    _trace: (body: { formula?: string; tree?: unknown; entryId?: string }) =>
      api.formulaTrace(workspaceId, appId, table.id, body),
  };
  const stripEditorContext = (next: Record<string, unknown>) => {
    const { _tables, _fields, _trace, ...rest } = next;
    void _tables;
    void _fields;
    void _trace;
    return rest;
  };

  const addField = useMutation({
    mutationFn: () =>
      api.createType(workspaceId, appId, {
        parentId: table.id,
        kind,
        name: name.trim(),
        config: {
          ...config,
          ...(required ? { required: true } : {}),
          ...(unique ? { unique: true } : {}),
          ...(readOnly ? { readOnly: true } : {}),
          ...(indexed ? { indexed: true } : {}),
          ...(pattern.trim() ? { pattern: pattern.trim() } : {}),
          ...(defaultValue.trim() ? { defaultValue: defaultValue.trim() } : {}),
          ...(Object.keys(acl).length > 0 ? { acl } : {}),
        },
      }),
    onSuccess: () => {
      setName("");
      setRequired(false);
      setUnique(false);
      setIndexed(false);
      setPattern("");
      setDefaultValue("");
      setAclWrite("");
      setAclRead("");
      setConfig({});
      void queryClient.invalidateQueries({ queryKey: ["types", workspaceId, appId] });
      void invalidateIndexes();
    },
  });

  // M53: per-type config patches (licence, ACL override, display colour).
  const patchTypeConfig = useMutation({
    mutationFn: (patch: Record<string, unknown>) =>
      api.updateType(workspaceId, appId, table.id, {
        config: { ...table.config, ...patch },
      }),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["types", workspaceId, appId] }),
  });
  const setLicence = {
    mutate: (licence: string | null) => patchTypeConfig.mutate({ licence: licence ?? undefined }),
    isError: patchTypeConfig.isError,
    error: patchTypeConfig.error,
  };
  // B25 P2: warn when the override would relicense app-licensed data.
  const applicationsForLicence = useQuery({
    queryKey: ["applications", workspaceId],
    queryFn: () => api.applications(workspaceId),
  });
  const appLicence =
    applicationsForLicence.data?.find((candidate) => candidate.id === appId)?.config?.licence ??
    null;
  const licenceWarning = relicenseWarning(
    appLicence,
    (table.config.licence as string | undefined) ?? null,
  );
  const typeAcl = (table.config.acl ?? {}) as { read?: string; write?: string };
  const setTypeAcl = (key: "read" | "write", role: string) => {
    const next = { ...typeAcl, ...(role ? { [key]: role } : {}) };
    if (!role) delete next[key];
    patchTypeConfig.mutate({ acl: Object.keys(next).length > 0 ? next : undefined });
  };
  const childCount = { ...((table.config.childCount ?? {}) as { min?: number; max?: number }) };
  const periodLock = (table.config.periodLock ?? null) as {
    fieldId: string;
    until: string;
  } | null;
  const periodFields = fields.filter((field) => field.kind === "date" || field.kind === "datetime");
  const rowLevel = (table.config.rowLevel ?? {}) as { read?: boolean; write?: boolean };
  const setRowLevel = (key: "read" | "write", on: boolean) => {
    const next = { ...rowLevel, [key]: on };
    if (!on) delete next[key];
    patchTypeConfig.mutate({ rowLevel: Object.keys(next).length > 0 ? next : undefined });
  };

  const invalidateTypes = () =>
    queryClient.invalidateQueries({ queryKey: ["types", workspaceId, appId] });

  // Rename the table itself (legacy type_edit_name).
  const renameType = useMutation({
    mutationFn: () =>
      api.updateType(workspaceId, appId, table.id, {
        name: (renameValue ?? table.name).trim() || table.name,
      }),
    onSuccess: () => void invalidateTypes(),
  });

  // Edit an existing field's settings/rights (legacy editAppTypeItem).
  const startEditField = (field: TypeNode) => {
    const acl = (field.config.acl ?? {}) as { read?: string; write?: string };
    setEf({
      name: field.name,
      required: field.config.required === true,
      unique: field.config.unique === true,
      readOnly: field.config.readOnly === true,
      pattern: typeof field.config.pattern === "string" ? field.config.pattern : "",
      requiredIf: Array.isArray(field.config.requiredIf)
        ? (field.config.requiredIf as Condition[])
        : [],
      aclRead: acl.read ?? "",
      aclWrite: acl.write ?? "",
    });
    setEfConfig({ ...field.config });
    setEditingFieldId(field.id);
  };
  /**
   * The config this editor would save.
   *
   * Extracted from the save mutation so the "what would this strand" preview
   * asks about exactly what Save would write. Two definitions of the same
   * object would eventually disagree, and the one that disagreed would be the
   * warning — which is worse than no warning.
   */
  const editedConfig = (): Record<string, unknown> => {
    const nextConfig = { ...efConfig } as Record<string, unknown>;
    if (ef.required) nextConfig.required = true;
    else delete nextConfig.required;
    if (ef.unique) nextConfig.unique = true;
    else delete nextConfig.unique;
    if (ef.readOnly) nextConfig.readOnly = true;
    else delete nextConfig.readOnly;
    if (ef.pattern.trim()) nextConfig.pattern = ef.pattern.trim();
    else delete nextConfig.pattern;
    if (ef.requiredIf.length > 0) nextConfig.requiredIf = ef.requiredIf;
    else delete nextConfig.requiredIf;
    const acl = {
      ...(ef.aclWrite ? { write: ef.aclWrite } : {}),
      ...(ef.aclRead ? { read: ef.aclRead } : {}),
    };
    if (Object.keys(acl).length > 0) nextConfig.acl = acl;
    else delete nextConfig.acl;
    return nextConfig;
  };

  /**
   * What Save would strand, asked while the maker can still reconsider.
   *
   * Debounced rather than fired per keystroke: the check is a bounded scan on
   * the server (10,000 records), which is cheap for one question and rude as
   * one-per-character. Only asked when the edit actually differs from what is
   * stored, so opening a field and closing it costs nothing.
   */
  const [debouncedConfig, setDebouncedConfig] = useState<string>("");
  const pendingConfig = editingFieldId ? JSON.stringify(editedConfig()) : "";
  const savedConfig = editingFieldId
    ? JSON.stringify((fields.find((f) => f.id === editingFieldId)?.config ?? {}) as object)
    : "";
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedConfig(pendingConfig), 400);
    return () => clearTimeout(timer);
  }, [pendingConfig]);
  const impact = useQuery({
    queryKey: ["config-impact", workspaceId, appId, editingFieldId, debouncedConfig],
    queryFn: () =>
      api.configImpact(
        workspaceId,
        appId,
        editingFieldId!,
        JSON.parse(debouncedConfig) as Record<string, unknown>,
      ),
    enabled: Boolean(editingFieldId) && debouncedConfig !== "" && debouncedConfig !== savedConfig,
  });

  const saveField = useMutation({
    mutationFn: (field: TypeNode) =>
      api.updateType(workspaceId, appId, field.id, {
        name: ef.name.trim() || field.name,
        config: editedConfig(),
      }),
    onSuccess: () => {
      setEditingFieldId(null);
      void invalidateTypes();
      // Ticking "indexed" schedules a build; the state that reports it is a
      // separate query, so it has to be told to look again. It is also what
      // starts the poll — the first refetch returns "building".
      void invalidateIndexes();
    },
  });
  /**
   * Move a field one place earlier or later.
   *
   * The API has always accepted a `sortOrder`; nothing sent one, so a field's
   * place was the moment it was created, for ever. The whole list is
   * renumbered rather than two neighbours swapped, because fields made
   * through the designer all carry the default order 0 and are told apart
   * only by creation time — swapping two zeroes moves nothing. Only the rows
   * whose number actually changes are written, so after the first move it is
   * two requests.
   */
  const moveField = useMutation({
    mutationFn: async ({ fieldId, by }: { fieldId: string; by: -1 | 1 }) => {
      const order = fields.map((field) => field.id);
      const from = order.indexOf(fieldId);
      const to = from + by;
      if (from < 0 || to < 0 || to >= order.length) return;
      order.splice(to, 0, ...order.splice(from, 1));
      await Promise.all(
        order.map((id, index) =>
          fields.find((field) => field.id === id)?.sortOrder === index
            ? null
            : api.updateType(workspaceId, appId, id, { sortOrder: index }),
        ),
      );
    },
    // Returned, so the mutation stays pending until the new order has been
    // read back. The buttons are disabled while it is, and a second press
    // computed from the order before the first one landed moves nothing.
    onSuccess: () => invalidateTypes(),
  });
  const deleteField = useMutation({
    mutationFn: (fieldId: string) => api.deleteType(workspaceId, appId, fieldId),
    onSuccess: () => {
      setEditingFieldId(null);
      void invalidateTypes();
      void invalidateIndexes();
    },
  });

  const addSubTable = useMutation({
    mutationFn: () =>
      api.createType(workspaceId, appId, {
        parentId: table.id,
        kind: "object",
        name: subTableName.trim(),
      }),
    onSuccess: () => {
      setSubTableName("");
      void queryClient.invalidateQueries({ queryKey: ["types", workspaceId, appId] });
    },
  });

  return (
    <div className="rounded-lg border p-4">
      <form
        className="mb-3 flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if ((renameValue ?? table.name).trim()) renameType.mutate();
        }}
      >
        <span className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          {t("schema.dataType")}
        </span>
        <input
          className="rounded-lg border px-3 py-1.5 text-sm font-medium"
          aria-label={t("schema.tableNameLabel")}
          value={renameValue ?? table.name}
          onChange={(event) => setRenameValue(event.target.value)}
        />
        <button className="rounded-lg border px-2 py-1 text-sm" type="submit">
          {t("schema.rename")}
        </button>
        {renameType.isSuccess && <span className="text-xs text-green-700">Saved.</span>}
      </form>

      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
        Fields
      </h3>
      <ul className="mb-3 flex flex-wrap gap-2">
        {fields.map((field) => (
          <li key={field.id}>
            <button
              type="button"
              title={t("schema.editFieldTitle")}
              className={`rounded-full px-3 py-1 text-sm hover:ring-2 hover:ring-blue-300 ${
                editingFieldId === field.id ? "bg-blue-100 ring-2 ring-blue-400" : "bg-gray-100"
              }`}
              onClick={() => startEditField(field)}
            >
              {field.name}
              <span className="ml-1 text-gray-600 dark:text-gray-400">
                ({kindLabel(field.kind)})
              </span>
              {field.config.required === true && (
                <span className="ml-1 text-red-600 dark:text-red-400">*</span>
              )}
              {field.config.unique === true && (
                <span className="ml-1 text-blue-500" title={t("schema.uniqueValues")}>
                  ⭑
                </span>
              )}
              {typeof field.config.pattern === "string" && field.config.pattern !== "" && (
                <span
                  className="ml-1 text-gray-600 dark:text-gray-400"
                  title={`pattern: ${String(field.config.pattern)}`}
                >
                  ⁓
                </span>
              )}
              {Array.isArray(field.config.requiredIf) && field.config.requiredIf.length > 0 && (
                <span className="ml-1 text-red-400" title={t("schema.requiredConditionally")}>
                  *?
                </span>
              )}
              {Boolean(field.config.acl) && (
                <span className="ml-1" title={t("schema.roleRestricted")}>
                  🔒
                </span>
              )}
              <IndexChip state={indexStateOf(field.id)} />
            </button>
          </li>
        ))}
        {fields.length === 0 && (
          <li className="text-sm text-gray-500 dark:text-gray-400">No fields yet.</li>
        )}
      </ul>

      {editingFieldId &&
        (() => {
          const field = fields.find((candidate) => candidate.id === editingFieldId);
          if (!field) return null;
          return (
            <div
              className="mb-4 rounded-lg border border-blue-200 bg-blue-50/40 p-3"
              data-testid="field-editor"
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-gray-600">
                  Edit field <span className="font-semibold">{field.name}</span>{" "}
                  <span className="text-gray-500 dark:text-gray-400">
                    ({kindLabel(field.kind)})
                  </span>
                </p>
                {/* The order here is the order of the form and of the table's
                    columns. Two buttons rather than drag-and-drop: they work
                    from a keyboard and on a phone, and a list of chips that
                    wraps over several lines is a poor thing to drag across. */}
                <span className="flex items-center gap-1 text-sm">
                  <button
                    type="button"
                    className="rounded border px-2 py-0.5 disabled:opacity-40"
                    data-testid="field-move-earlier"
                    disabled={moveField.isPending || fields[0]?.id === field.id}
                    onClick={() => moveField.mutate({ fieldId: field.id, by: -1 })}
                  >
                    ← {t("schema.moveEarlier")}
                  </button>
                  <button
                    type="button"
                    className="rounded border px-2 py-0.5 disabled:opacity-40"
                    data-testid="field-move-later"
                    disabled={moveField.isPending || fields[fields.length - 1]?.id === field.id}
                    onClick={() => moveField.mutate({ fieldId: field.id, by: 1 })}
                  >
                    {t("schema.moveLater")} →
                  </button>
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <input
                  className="rounded-lg border px-3 py-1.5"
                  placeholder={t("schema.fieldName")}
                  value={ef.name}
                  onChange={(event) =>
                    setEf((previous) => ({ ...previous, name: event.target.value }))
                  }
                />
                <label className="flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={ef.required}
                    onChange={(event) =>
                      setEf((previous) => ({ ...previous, required: event.target.checked }))
                    }
                  />
                  {t("schema.required")}
                </label>
                <label className="flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={ef.unique}
                    onChange={(event) =>
                      setEf((previous) => ({ ...previous, unique: event.target.checked }))
                    }
                  />
                  {t("schema.unique")}
                </label>
                <span className="flex items-center gap-1">
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={ef.readOnly}
                      onChange={(event) =>
                        setEf((previous) => ({ ...previous, readOnly: event.target.checked }))
                      }
                    />
                    {t("schema.readOnly")}
                  </label>
                  <HelpTip label={t("schema.helpReadOnly")}>{t("schema.proseReadOnly")}</HelpTip>
                </span>
                <span className="flex items-center gap-1">
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      data-testid="field-hidden"
                      checked={efConfig.hidden === true}
                      onChange={(event) =>
                        setEfConfig((previous) => ({
                          ...previous,
                          hidden: event.target.checked || undefined,
                        }))
                      }
                    />
                    {t("schema.helperField")}
                  </label>
                  <HelpTip label={t("schema.helpHelperField")}>
                    {t("schema.proseHelperFieldA")}{" "}
                    <strong>{t("schema.proseHelperFieldStrong")}</strong>
                    {t("schema.proseHelperFieldB")}
                  </HelpTip>
                </span>
                <span className="flex items-center gap-1">
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      data-testid="field-indexed"
                      checked={efConfig.indexed === true}
                      onChange={(event) =>
                        setEfConfig((previous) => ({
                          ...previous,
                          indexed: event.target.checked || undefined,
                        }))
                      }
                    />
                    {t("schema.indexed")}
                  </label>
                  <HelpTip label={t("schema.helpIndexing")}>{t("schema.proseIndexing")}</HelpTip>
                </span>
                {(() => {
                  // The state, next to the tick that asks for it — they are not
                  // the same fact, and the gap between them is what a maker
                  // watches after ticking the box.
                  const state = indexStateOf(field.id);
                  if (!state) return null;
                  if (state === "absent" && efConfig.indexed !== true) return null;
                  const { label, hint, tone } = INDEX_LABELS[state];
                  return (
                    <span
                      className={`text-xs ${tone}`}
                      data-testid="field-index-state"
                      title={hint}
                    >
                      {label}
                    </span>
                  );
                })()}
                <span className="flex items-center gap-1">
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      data-testid="field-inlineedit"
                      checked={efConfig.inlineedit === true}
                      onChange={(event) =>
                        setEfConfig((previous) => ({
                          ...previous,
                          inlineedit: event.target.checked || undefined,
                        }))
                      }
                    />
                    {t("schema.inlineEdit")}
                  </label>
                  <HelpTip label={t("schema.helpInlineEdit")}>
                    {t("schema.proseInlineEdit")}
                  </HelpTip>
                </span>
                {/* B42 P2 — a runtime-installed plugin may offer an editor
                    for this field's kind. It replaces the input only: the
                    value stays the base kind's, so choosing one is reversible
                    and an uninstall silently restores the built-in control. */}
                {widgetsFor(field.kind).length > 0 && (
                  <span className="flex items-center gap-1">
                    <select
                      className="rounded-lg border px-2 py-1.5"
                      data-testid="field-widget"
                      value={typeof efConfig.widget === "string" ? efConfig.widget : ""}
                      onChange={(event) =>
                        setEfConfig((previous) => ({
                          ...previous,
                          widget: event.target.value || undefined,
                        }))
                      }
                    >
                      <option value="">{t("schema.builtInEditor")}</option>
                      {widgetsFor(field.kind).map((widget) => (
                        <option key={widget.value} value={widget.value}>
                          {widget.label}
                        </option>
                      ))}
                    </select>
                    <HelpTip label={t("schema.helpFieldEditor")}>
                      {t("schema.proseFieldEditor")}
                    </HelpTip>
                  </span>
                )}
                {TRANSLATABLE_KINDS.has(field.kind) && (
                  <span className="flex items-center gap-1">
                    <label className="flex items-center gap-1">
                      <input
                        type="checkbox"
                        checked={efConfig.i18n === true}
                        onChange={(event) =>
                          setEfConfig((previous) => ({
                            ...previous,
                            i18n: event.target.checked || undefined,
                          }))
                        }
                      />
                      {t("schema.translatable")}
                    </label>
                    <HelpTip label={t("schema.helpTranslatable")}>
                      {t("schema.proseTranslatable")}
                    </HelpTip>
                  </span>
                )}
                <input
                  className="w-32 rounded-lg border px-2 py-1.5"
                  placeholder={t("schema.valuePatternPlaceholder")}
                  value={ef.pattern}
                  onChange={(event) =>
                    setEf((previous) => ({ ...previous, pattern: event.target.value }))
                  }
                />
                <div className="basis-full">
                  <RequiredIfEditor
                    fieldId={field.id}
                    siblingFields={fields}
                    value={ef.requiredIf}
                    onChange={(requiredIf) => setEf((previous) => ({ ...previous, requiredIf }))}
                  />
                </div>
                <label className="flex items-center gap-1 text-gray-500">
                  {t("schema.editableBy")}
                  <select
                    className="rounded-lg border px-2 py-1.5"
                    value={ef.aclWrite}
                    onChange={(event) =>
                      setEf((previous) => ({ ...previous, aclWrite: event.target.value }))
                    }
                  >
                    <option value="">everyone</option>
                    <option value="admin">admins</option>
                    <option value="owner">owners</option>
                  </select>
                </label>
                <label className="flex items-center gap-1 text-gray-500">
                  {t("schema.visibleTo")}
                  <select
                    className="rounded-lg border px-2 py-1.5"
                    value={ef.aclRead}
                    onChange={(event) =>
                      setEf((previous) => ({ ...previous, aclRead: event.target.value }))
                    }
                  >
                    <option value="">everyone</option>
                    <option value="admin">admins</option>
                    <option value="owner">owners</option>
                  </select>
                </label>
                {(impact.data?.stranded ?? 0) > 0 && (
                  <p
                    className="basis-full rounded-lg bg-amber-50 px-2 py-1 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                    data-testid="config-impact"
                  >
                    {t("schema.strandedWarning", {
                      count: String(impact.data?.stranded ?? 0),
                      more: impact.data?.exact === false ? "+" : "",
                      sample: String(impact.data?.samples[0]?.value ?? ""),
                    })}
                  </p>
                )}
                <button
                  className="rounded-lg bg-blue-600 px-3 py-1.5 text-white disabled:opacity-50"
                  type="button"
                  disabled={saveField.isPending}
                  onClick={() => saveField.mutate(field)}
                >
                  {t("schema.save")}
                </button>
                <button
                  className="text-gray-500 hover:underline"
                  type="button"
                  onClick={() => setEditingFieldId(null)}
                >
                  {t("schema.cancel")}
                </button>
                <button
                  className="text-red-600 dark:text-red-400 hover:underline"
                  type="button"
                  onClick={() => {
                    if (
                      window.confirm(
                        `Delete the field "${field.name}"? Existing values are kept but hidden.`,
                      )
                    )
                      deleteField.mutate(field.id);
                  }}
                >
                  {t("schema.delete")}
                </button>
              </div>
              {/* What the people filling the field in are told (fieldText.ts),
                  and what it starts as. Plain keys on the same working copy as
                  everything else here, so Save and the impact preview see them. */}
              <div className="mt-3 grid max-w-xl grid-cols-1 gap-2 text-sm sm:grid-cols-[1fr_8rem]">
                <label className="block">
                  <span className="text-gray-500">{t("schema.fieldDescription")}</span>
                  <input
                    className="mt-0.5 w-full rounded-lg border px-3 py-1.5"
                    data-testid="field-description"
                    value={typeof efConfig.description === "string" ? efConfig.description : ""}
                    onChange={(event) =>
                      setEfConfig((previous) => ({
                        ...previous,
                        description: event.target.value || undefined,
                      }))
                    }
                  />
                </label>
                <label className="block">
                  <span className="text-gray-500">{t("schema.fieldUnit")}</span>
                  <input
                    className="mt-0.5 w-full rounded-lg border px-3 py-1.5"
                    data-testid="field-unit"
                    value={typeof efConfig.unit === "string" ? efConfig.unit : ""}
                    onChange={(event) =>
                      setEfConfig((previous) => ({
                        ...previous,
                        unit: event.target.value || undefined,
                      }))
                    }
                  />
                </label>
                <label className="block sm:col-span-2">
                  <span className="text-gray-500">{t("schema.fieldHelp")}</span>
                  <input
                    className="mt-0.5 w-full rounded-lg border px-3 py-1.5"
                    data-testid="field-help"
                    value={typeof efConfig.help === "string" ? efConfig.help : ""}
                    onChange={(event) =>
                      setEfConfig((previous) => ({
                        ...previous,
                        help: event.target.value || undefined,
                      }))
                    }
                  />
                </label>
                {/* A default could be set when a field was created and never
                    again: changing your mind meant deleting the field. */}
                <FieldDefaultEditor
                  kind={field.kind}
                  value={efConfig.defaultValue}
                  onChange={(defaultValue) =>
                    setEfConfig((previous) => ({ ...previous, defaultValue }))
                  }
                />
                {/* Where it sits on the form (fieldLayout.ts): how much of the
                    row it takes, and whether a section starts at it. */}
                <label className="block">
                  <span className="text-gray-500">{t("schema.fieldSection")}</span>
                  <input
                    className="mt-0.5 w-full rounded-lg border px-3 py-1.5"
                    data-testid="field-section"
                    value={typeof efConfig.section === "string" ? efConfig.section : ""}
                    onChange={(event) =>
                      setEfConfig((previous) => ({
                        ...previous,
                        section: event.target.value || undefined,
                      }))
                    }
                  />
                </label>
                <label className="block">
                  <span className="text-gray-500">{t("schema.fieldTab")}</span>
                  <input
                    className="mt-0.5 w-full rounded-lg border px-3 py-1.5"
                    data-testid="field-tab"
                    value={typeof efConfig.tab === "string" ? efConfig.tab : ""}
                    onChange={(event) =>
                      setEfConfig((previous) => ({
                        ...previous,
                        tab: event.target.value || undefined,
                      }))
                    }
                  />
                </label>
                <label className="flex items-center gap-1 self-end pb-1.5">
                  <input
                    type="checkbox"
                    data-testid="field-hide-label"
                    checked={efConfig.hideLabel === true}
                    onChange={(event) =>
                      setEfConfig((previous) => ({
                        ...previous,
                        hideLabel: event.target.checked || undefined,
                      }))
                    }
                  />
                  {t("schema.hideLabel")}
                </label>
                <label className="block">
                  <span className="text-gray-500">{t("schema.fieldWidth")}</span>
                  <select
                    className="mt-0.5 w-full rounded-lg border px-2 py-1.5"
                    data-testid="field-width"
                    // What the form would do with nothing set — so the box
                    // shows the truth for a notes field that is wide by default.
                    value={fieldLayout({ kind: field.kind, config: efConfig }).width}
                    onChange={(event) =>
                      setEfConfig((previous) => ({ ...previous, width: event.target.value }))
                    }
                  >
                    {FIELD_WIDTHS.map((width) => (
                      <option key={width} value={width}>
                        {t(WIDTH_LABELS[width])}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {moveField.isError && (
                <p className="mt-1 text-xs text-red-600">{moveField.error.message}</p>
              )}
              {(() => {
                const EditEditor = clientRegistry.getFieldType(field.kind)?.ConfigEditor;
                if (!EditEditor) return null;
                return (
                  <div className="mt-2 max-w-xl">
                    <EditEditor
                      config={{ ...efConfig, ...editorContext }}
                      onChange={(next) => setEfConfig(stripEditorContext(next))}
                    />
                  </div>
                );
              })()}
              {saveField.isError && (
                <p className="mt-1 text-xs text-red-600">{saveField.error.message}</p>
              )}
              <KindConverter
                workspaceId={workspaceId}
                appId={appId}
                field={field}
                kinds={(fieldTypes.data ?? []).map((fieldType) => fieldType.kind)}
                onConverted={() => {
                  setEditingFieldId(null);
                  void invalidateTypes();
                  // A conversion drops the field's indexes and rebuilds them
                  // (a numeric kind indexes a different expression than a text
                  // one), so the state a moment ago is no longer the state now.
                  void invalidateIndexes();
                }}
              />
              <OptionLabelsEditor
                workspaceId={workspaceId}
                appId={appId}
                field={field}
                contentLangs={
                  applicationsForLicence.data?.find((candidate) => candidate.id === appId)?.config
                    ?.contentLangs ?? []
                }
              />
            </div>
          );
        })()}

      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim()) addField.mutate();
        }}
      >
        <input
          className="rounded-lg border px-3 py-1.5"
          placeholder={t("schema.fieldName")}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <select
          className="rounded-lg border px-2 py-1.5"
          aria-label={t("schema.fieldKindLabel")}
          value={kind}
          onChange={(event) => {
            setKind(event.target.value);
            setConfig({});
          }}
        >
          {(fieldTypes.data ?? []).map((fieldType) => (
            <option key={fieldType.kind} value={fieldType.kind}>
              {fieldType.name}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-1 text-sm">
          <input
            type="checkbox"
            checked={required}
            onChange={(event) => setRequired(event.target.checked)}
          />
          {t("schema.required")}
        </label>
        <label className="flex items-center gap-1 text-sm">
          <input
            type="checkbox"
            checked={unique}
            onChange={(event) => setUnique(event.target.checked)}
          />
          {t("schema.unique")}
        </label>
        <span className="flex items-center gap-1">
          <label className="flex items-center gap-1 text-sm">
            <input
              type="checkbox"
              checked={readOnly}
              onChange={(event) => setReadOnly(event.target.checked)}
            />
            {t("schema.readOnly")}
          </label>
          <HelpTip label={t("schema.helpReadOnly")}>{t("schema.proseReadOnly")}</HelpTip>
        </span>
        <span className="flex items-center gap-1">
          <label className="flex items-center gap-1 text-sm">
            <input
              type="checkbox"
              data-testid="new-field-indexed"
              checked={indexed}
              onChange={(event) => setIndexed(event.target.checked)}
            />
            {t("schema.indexed")}
          </label>
          <HelpTip label={t("schema.helpIndexing")}>{t("schema.proseIndexing")}</HelpTip>
        </span>
        <span className="flex items-center gap-1">
          <input
            className="w-32 rounded-lg border px-2 py-1.5 text-sm"
            placeholder={t("schema.valuePatternPlaceholder")}
            aria-label={t("schema.valuePatternLabel")}
            value={pattern}
            onChange={(event) => setPattern(event.target.value)}
          />
          <HelpTip label={t("schema.helpValuePattern")}>{t("schema.proseValuePattern")}</HelpTip>
        </span>
        <input
          className="w-28 rounded-lg border px-2 py-1.5 text-sm"
          placeholder={t("schema.defaultPlaceholder")}
          title={t("schema.prefillsNewRecords")}
          value={defaultValue}
          onChange={(event) => setDefaultValue(event.target.value)}
        />
        <label className="flex items-center gap-1 text-sm text-gray-500">
          {t("schema.editableBy")}
          <select
            className="rounded-lg border px-2 py-1.5"
            value={aclWrite}
            onChange={(event) => setAclWrite(event.target.value)}
          >
            <option value="">everyone</option>
            <option value="admin">admins</option>
            <option value="owner">owners</option>
          </select>
        </label>
        <label className="flex items-center gap-1 text-sm text-gray-500">
          {t("schema.visibleTo")}
          <select
            className="rounded-lg border px-2 py-1.5"
            value={aclRead}
            onChange={(event) => setAclRead(event.target.value)}
          >
            <option value="">everyone</option>
            <option value="admin">admins</option>
            <option value="owner">owners</option>
          </select>
        </label>
        <button
          className="rounded-lg bg-gray-800 px-3 py-1.5 text-sm text-white disabled:opacity-50"
          disabled={addField.isPending}
          type="submit"
        >
          {t("schema.addField")}
        </button>
      </form>
      {ConfigEditor && (
        <div className="mt-2 max-w-sm">
          <ConfigEditor
            config={{ ...config, ...editorContext }}
            onChange={(next) => setConfig(stripEditorContext(next))}
          />
        </div>
      )}
      {addField.isError && <p className="mt-2 text-sm text-red-600">{addField.error.message}</p>}

      <div className="mt-4 border-t pt-3">
        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          {t("schema.subTypes")}
        </h4>
        <ul className="mb-2 flex flex-wrap gap-2">
          {subTables.map((subTable) => (
            <li
              key={subTable.id}
              className="rounded-full bg-indigo-50 px-3 py-1 text-sm text-indigo-800"
            >
              {subTable.name}
            </li>
          ))}
          {subTables.length === 0 && (
            <li className="text-sm text-gray-500 dark:text-gray-400">{t("schema.noSubTypes")}</li>
          )}
        </ul>
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (subTableName.trim()) addSubTable.mutate();
          }}
        >
          <input
            className="rounded-lg border px-3 py-1.5 text-sm"
            placeholder={t("schema.newSubTypeName")}
            value={subTableName}
            onChange={(event) => setSubTableName(event.target.value)}
          />
          <button className="rounded-lg border px-3 py-1.5 text-sm" type="submit">
            {t("schema.addSubType")}
          </button>
        </form>
      </div>

      <div className="mt-4 border-t pt-3">
        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          Type permissions &amp; display
        </h4>
        <div className="flex flex-wrap items-center gap-3 text-sm text-gray-500">
          <label className="flex items-center gap-1">
            {t("schema.viewableBy")}
            <select
              className="rounded-lg border px-2 py-1.5"
              value={typeAcl.read ?? ""}
              onChange={(event) => setTypeAcl("read", event.target.value)}
            >
              <option value="">everyone</option>
              <option value="admin">admins</option>
              <option value="owner">owners</option>
            </select>
          </label>
          <label className="flex items-center gap-1">
            {t("schema.editableBy")}
            <select
              className="rounded-lg border px-2 py-1.5"
              value={typeAcl.write ?? ""}
              onChange={(event) => setTypeAcl("write", event.target.value)}
            >
              <option value="">everyone</option>
              <option value="admin">admins</option>
              <option value="owner">owners</option>
            </select>
          </label>
          <label className="flex items-center gap-1">
            {t("schema.colour")}
            <input
              type="color"
              className="h-7 w-10 rounded border"
              value={(table.config.color as string | undefined) ?? "#6b7280"}
              onChange={(event) => patchTypeConfig.mutate({ color: event.target.value })}
            />
            {table.config.color != null && (
              <button
                type="button"
                className="text-xs hover:underline"
                onClick={() => patchTypeConfig.mutate({ color: undefined })}
              >
                {t("schema.reset")}
              </button>
            )}
          </label>
          <label className="flex items-center gap-1">
            {t("schema.pageSize")}
            <input
              type="number"
              min={1}
              max={200}
              className="w-20 rounded-lg border px-2 py-1.5"
              placeholder="50"
              defaultValue={(table.config.pageSize as number | undefined) ?? ""}
              onBlur={(event) => {
                const n = Number(event.target.value);
                patchTypeConfig.mutate({ pageSize: n >= 1 && n <= 200 ? n : undefined });
              }}
            />
          </label>
          {/* M43 item 8 (legacy per-type `as`) — how this table opens for
              everyone, with the toolbar switcher a transient override on
              top. Only views this table's fields can feed are offered —
              the same eligibility rule the switcher itself applies. */}
          <label className="flex items-center gap-1">
            {t("schema.defaultView")}
            <select
              className="rounded-lg border px-2 py-1.5"
              data-testid="schema-default-view"
              value={(table.config.defaultView as string | undefined) ?? ""}
              onChange={(event) =>
                patchTypeConfig.mutate({ defaultView: event.target.value || undefined })
              }
            >
              <option value="">{t("data.viewTable")}</option>
              {clientRegistry
                .listViews()
                .filter((view) => isViewEligible(view, [...fields, ...subTables]))
                .map((view) => (
                  <option key={view.kind} value={view.kind}>
                    {view.name}
                  </option>
                ))}
            </select>
          </label>
        </div>
        <div className="mt-2 flex flex-wrap gap-3 text-sm text-gray-500">
          <span className="w-full text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            {t("schema.hideDisplayOnly")}
          </span>
          {(
            [
              ["noTitleMain", "table title"],
              ["noSearch", "search box"],
              ["noBulk", "bulk actions"],
              ["noViewSwitch", "display-type picker"],
              ["noColSelect", "column picker"],
              ["noRsltCount", "record count"],
              ["noPageSize", "page-size picker"],
              ["noImportBtn", "import button"],
              ["noExportBtn", "export button"],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={table.config[key] === true}
                onChange={(event) =>
                  patchTypeConfig.mutate({ [key]: event.target.checked ? true : undefined })
                }
              />
              {label}
            </label>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-end gap-4 text-sm text-gray-500">
          <span className="w-full text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            {t("schema.recordOpening")}
          </span>
          <label className="flex items-center gap-1">
            {t("schema.opensAs")}
            <select
              className="rounded-lg border px-2 py-1.5"
              value={(table.config.openScreen as string | undefined) ?? ""}
              onChange={(event) =>
                patchTypeConfig.mutate({ openScreen: event.target.value || undefined })
              }
            >
              <option value="">extensible popup (default)</option>
              <option value="popup">popup only</option>
              <option value="full">full screen only</option>
            </select>
          </label>
          <label className="flex items-center gap-1">
            {t("schema.popupMode")}
            <select
              className="rounded-lg border px-2 py-1.5"
              value={(table.config.popMode as string | undefined) ?? ""}
              onChange={(event) =>
                patchTypeConfig.mutate({ popMode: event.target.value || undefined })
              }
            >
              <option value="">combined view/edit button (default)</option>
              <option value="view">read first</option>
              <option value="edit">edit only</option>
            </select>
          </label>
          <label className="flex items-center gap-1">
            {t("schema.popupWidth")}
            <select
              className="rounded-lg border px-2 py-1.5"
              value={(table.config.popupWidth as string | undefined) ?? ""}
              onChange={(event) =>
                patchTypeConfig.mutate({ popupWidth: event.target.value || undefined })
              }
            >
              <option value="">default</option>
              <option value="xsmall">extra small</option>
              <option value="small">small</option>
              <option value="large">large</option>
              <option value="xlarge">extra large</option>
            </select>
          </label>
        </div>
        <div className="mt-2 flex flex-wrap gap-3 text-sm text-gray-500">
          <span className="w-full text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            {t("schema.hideOnRecordView")}
          </span>
          {(
            [
              ["noTitleMenu", "the whole title/menu row"],
              ["noTitleForm", "title while editing"],
              ["noSaveBtn", "view/edit toggle button"],
              ["noPrintBtn", "print/PDF links"],
              ["noBtnLabel", "button text labels (icons only)"],
              ["mvDelBtn", "move delete out of the header"],
              ["noNavFoot", "footer back-to-list link"],
              ["noCreateFoot", "footer “new record” button"],
              ["noCopyFoot", "footer “duplicate” button"],
              ["noFootCopyright", "footer “powered by” line"],
              ["noBacklinkDisplay", "“referenced by” section"],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={table.config[key] === true}
                onChange={(event) =>
                  patchTypeConfig.mutate({ [key]: event.target.checked ? true : undefined })
                }
              />
              {label}
            </label>
          ))}
          {/* B15 sub-table-as-tab (legacy `tab`): only meaningful on a
              sub-table — it changes how the PARENT's record view shows it. */}
          {table.parentId !== null && (
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={table.config.tab === true}
                onChange={(event) =>
                  patchTypeConfig.mutate({ tab: event.target.checked ? true : undefined })
                }
              />
              {t("schema.showAsTab")}
            </label>
          )}
        </div>
        <div className="mt-2 flex flex-wrap gap-4 text-sm text-gray-500">
          <label className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={rowLevel.read === true}
              onChange={(event) => setRowLevel("read", event.target.checked)}
            />
            {t("schema.membersSeeOwn")}
          </label>
          <label className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={rowLevel.write === true}
              onChange={(event) => setRowLevel("write", event.target.checked)}
            />
            {t("schema.membersEditOwn")}
          </label>
          <span className="flex items-center gap-1">
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={table.config.portal === true}
                onChange={(event) =>
                  patchTypeConfig.mutate({ portal: event.target.checked || undefined })
                }
              />
              {t("schema.portalVisible")}
            </label>
            <HelpTip label={t("schema.helpPortalVisibility")}>
              {t("schema.prosePortalVisibility")}
            </HelpTip>
          </span>
        </div>
        {table.config.portal === true && (
          <PortalAccessEditor
            fields={fields
              .filter((field) => field.kind !== "object")
              .map((field) => ({ id: field.id, name: field.name }))}
            value={(table.config.portalAccess as PortalAccessValue | undefined) ?? {}}
            onChange={(portalAccess) => patchTypeConfig.mutate({ portalAccess })}
          />
        )}
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
          Overrides app-level access for this table's records; the colour tints its title.
          Own-records limits apply to members and viewers; admins always see everything.
        </p>
        {periodFields.length > 0 && (
          <div className="mt-3 text-sm text-gray-500" data-testid="period-lock">
            <span className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
              {t("schema.closedPeriod")}
              <HelpTip label={t("schema.helpClosedPeriods")}>
                {t("schema.proseClosedPeriods")}
              </HelpTip>
            </span>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <select
                className="rounded-lg border px-2 py-1"
                value={periodLock?.fieldId ?? ""}
                onChange={(event) => {
                  const fieldId = event.target.value;
                  if (!fieldId) return patchTypeConfig.mutate({ periodLock: undefined });
                  patchTypeConfig.mutate({
                    periodLock: { fieldId, until: periodLock?.until ?? "" },
                  });
                }}
              >
                <option value="">no closed period</option>
                {periodFields.map((field) => (
                  <option key={field.id} value={field.id}>
                    by {field.name}
                  </option>
                ))}
              </select>
              {periodLock?.fieldId && (
                <label className="flex items-center gap-1">
                  {t("schema.closedThrough")}
                  <input
                    type="date"
                    className="rounded-lg border px-2 py-1"
                    defaultValue={periodLock.until}
                    onBlur={(event) => {
                      const until = event.target.value;
                      patchTypeConfig.mutate({
                        periodLock: until ? { fieldId: periodLock.fieldId, until } : undefined,
                      });
                    }}
                  />
                </label>
              )}
            </div>
          </div>
        )}
        <IssuingEditor
          fields={fields.filter((field) => field.kind !== "object")}
          value={issuingOf(table.config)}
          onChange={(issuing) => patchTypeConfig.mutate({ issuing })}
        />
        <RecordRulesEditor
          fields={fields.filter((field) => field.kind !== "object")}
          fieldTypes={fieldTypes.data ?? []}
          value={(table.config.constraints as DataConstraint[] | undefined) ?? []}
          onChange={(constraints) =>
            patchTypeConfig.mutate({
              constraints: constraints.length > 0 ? constraints : undefined,
            })
          }
        />
        {table.parentId !== null && (
          <GroupRulesEditor
            childName={table.name}
            fields={fields.filter((field) => field.kind !== "object")}
            parentFields={parentFields.filter((field) => field.kind !== "object")}
            fieldTypes={fieldTypes.data ?? []}
            value={(table.config.childAggregates as ChildAggregate[] | undefined) ?? []}
            onChange={(childAggregates) =>
              patchTypeConfig.mutate({
                childAggregates: childAggregates.length > 0 ? childAggregates : undefined,
              })
            }
          />
        )}
        {table.parentId !== null && (
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-gray-500">
            <span className="w-full text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
              {t("schema.recordsPerParent")}
            </span>
            {(
              [
                ["min", "at least"],
                ["max", "at most"],
              ] as const
            ).map(([bound, label]) => (
              <label key={bound} className="flex items-center gap-1">
                {label}
                <input
                  type="number"
                  min={0}
                  className="w-20 rounded-lg border px-2 py-1.5"
                  placeholder="—"
                  defaultValue={childCount[bound] ?? ""}
                  onBlur={(event) => {
                    const raw = event.target.value.trim();
                    const parsed = Number(raw);
                    const next = {
                      ...childCount,
                      [bound]:
                        raw !== "" && Number.isInteger(parsed) && parsed >= 0 ? parsed : undefined,
                    };
                    if (next[bound] === undefined) delete next[bound];
                    patchTypeConfig.mutate({
                      childCount: Object.keys(next).length > 0 ? next : undefined,
                    });
                  }}
                />
              </label>
            ))}
            <span className="text-xs text-gray-500 dark:text-gray-400">
              {t("schema.childCountHint")}
            </span>
          </div>
        )}
        <div className="mt-3">
          <span className="flex items-center gap-1 text-sm text-gray-500">
            {t("schema.recordLabel")}
            <HelpTip label={t("schema.helpRecordLabel")}>{t("schema.proseRecordLabel")}</HelpTip>
          </span>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {fields
              .filter((field) => field.kind !== "object")
              .map((field) => {
                const selected = Array.isArray(table.config.displayFields)
                  ? (table.config.displayFields as string[])
                  : [];
                const position = selected.indexOf(field.id);
                return (
                  <button
                    key={field.id}
                    type="button"
                    className={`rounded-full border px-2.5 py-0.5 text-xs ${
                      position >= 0
                        ? "border-indigo-400 bg-indigo-50 text-indigo-800"
                        : "text-gray-500 hover:bg-gray-50"
                    }`}
                    onClick={() => {
                      const next =
                        position >= 0
                          ? selected.filter((id) => id !== field.id)
                          : [...selected, field.id];
                      patchTypeConfig.mutate({
                        displayFields: next.length > 0 ? next : undefined,
                      });
                    }}
                  >
                    {position >= 0 ? `${position + 1}. ` : ""}
                    {field.name}
                  </button>
                );
              })}
          </div>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            {t("schema.recordLabelHint")}
          </p>
        </div>
        {/* B15 `displc`: the label's sibling — which field gives each record its
            colour. Only colour fields can, so the picker offers only those and
            says so when the table has none, rather than listing fields that
            could never produce a colour. */}
        <div className="mt-3">
          <label className="flex items-center gap-2 text-sm">
            <span className="flex items-center gap-1 text-gray-500">
              {t("schema.recordColour")}
              <HelpTip label={t("schema.helpRecordColour")}>
                {t("schema.proseRecordColour")}
              </HelpTip>
            </span>
            <select
              className="rounded border px-2 py-1"
              value={
                typeof table.config.displayColorField === "string"
                  ? table.config.displayColorField
                  : ""
              }
              onChange={(event) =>
                patchTypeConfig.mutate({ displayColorField: event.target.value || undefined })
              }
            >
              <option value="">none</option>
              {colorSources.map((field) => (
                <option key={field.id} value={field.id}>
                  {field.name}
                </option>
              ))}
            </select>
          </label>
          {colorSources.length === 0 && (
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {t("schema.noColourSources")}
            </p>
          )}
        </div>
        {/* B168: when this table's records show on the timeline of the records
            they belong to. */}
        <div className="mt-3">
          <label className="flex items-center gap-2 text-sm">
            <span className="text-gray-500">{t("schema.timelineDate")}</span>
            <select
              className="rounded border px-2 py-1"
              value={typeof table.config.timelineDate === "string" ? table.config.timelineDate : ""}
              onChange={(event) =>
                patchTypeConfig.mutate({ timelineDate: event.target.value || undefined })
              }
            >
              <option value="">{t("schema.timelineAdded")}</option>
              {fields
                .filter((field) => ["date", "datetime", "startend"].includes(field.kind))
                .map((field) => (
                  <option key={field.id} value={field.id}>
                    {field.name}
                  </option>
                ))}
              <option value="never">{t("schema.timelineNever")}</option>
            </select>
          </label>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            {t("schema.timelineHint")}
          </p>
        </div>
        <CreateLinkControl
          workspaceId={workspaceId}
          appId={appId}
          table={table}
          onChanged={invalidateTypes}
        />
      </div>

      <div className="mt-4 border-t pt-3">
        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          {t("schema.dataLicence")}
        </h4>
        <label
          className="flex flex-wrap items-center gap-2 text-sm text-gray-500"
          htmlFor={`table-licence-${table.id}`}
        >
          {t("schema.overrideForTable")}
          <LicencePicker
            id={`table-licence-${table.id}`}
            value={(table.config.licence as string | undefined) ?? null}
            onChange={(id) => setLicence.mutate(id)}
            allowInherit
            inheritLabel="— inherit app default —"
          />
        </label>
        {licenceWarning && (
          <p className="mt-1 max-w-lg text-xs text-amber-700">⚠ {licenceWarning}</p>
        )}
        {setLicence.isError && (
          <p className="mt-1 text-sm text-red-600">{setLicence.error?.message}</p>
        )}
      </div>

      <ConnectorsSection workspaceId={workspaceId} appId={appId} table={table} fields={fields} />

      <InboundHookSection
        workspaceId={workspaceId}
        appId={appId}
        table={table}
        fields={fields.filter((field) => field.kind !== "object")}
        onChanged={invalidateTypes}
      />

      <AiSchemaTools workspaceId={workspaceId} appId={appId} table={table} />
    </div>
  );
}
