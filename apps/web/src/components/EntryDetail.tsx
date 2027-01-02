import { invalidateSoon } from "../invalidateSoon";
import { shownFields } from "../shownFields";
import { HelpTip } from "@simitless/plugin-sdk/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Fragment, useId, useState } from "react";
import { api, OBJECT_KIND } from "../api";
import { authClient } from "../auth-client";
import { buildCellContext, buildInputContext } from "../fieldContext";
import { useT } from "../i18n";
import { fillable, issuedAs, issuingOf } from "../issuing";
import { effectiveLicenceId } from "../licences";
import {
  fieldsOfBlock,
  type RecordBlock,
  type RecordLayout,
  readLayout,
  suggestLayout,
} from "../recordLayout";
import { useAppBuilding } from "../appBuilding";
import { clientRegistry } from "../plugins";
import { presenceActivity } from "../presenceActivity";
import { trackingCentrale, useBackgroundTracking } from "../tracking";
import { useEntryFieldLocks } from "../useEntryFieldLocks";
import { useEntryLock } from "../useEntryLock";
import { usePlacePresence } from "../usePlacePresence";
import CommentsPanel from "./CommentsPanel";
import EntriesTable from "./EntriesTable";
import {
  fieldLayout,
  formTabs,
  SECTION_CLASS,
  SPAN_CLASS,
  tabNamed,
  tabSlugs,
  TABLE_KINDS,
} from "../fieldLayout";
import { fieldText } from "../fieldText";
import EntryFormPanel from "./EntryFormPanel";
import IssuePanel from "./IssuePanel";
import { LicenceBadge } from "./LicenceControls";
import LinkedFrom from "./LinkedFrom";
import RecordLayoutEditor from "./RecordLayoutEditor";
import RecordPage from "./RecordPage";
import RelatedRecords from "./RelatedRecords";
import { authorOf } from "./authorOf";
import Timeline from "./Timeline";
import PresenceStack from "./PresenceStack";
import TabStrip, { panelId, tabId } from "./TabStrip";

const VOTE_KINDS = new Set(["voting", "cumulvote"]);

/**
 * B21 P2 — start/stop the background centrale for this record's geo field:
 * the position keeps updating at the chosen interval across navigation.
 */
function BackgroundTrackButton({
  workspaceId,
  appId,
  typeId,
  entryId,
  field,
  recordTitle,
}: {
  workspaceId: string;
  appId: string;
  typeId: string;
  entryId: string;
  field: { id: string; name: string };
  recordTitle: string;
}) {
  const tracking = useBackgroundTracking();
  const [intervalSeconds, setIntervalSeconds] = useState(60);
  const active = tracking?.entryId === entryId && tracking.fieldId === field.id;
  if (active)
    return (
      <button
        className="ml-2 rounded border border-red-400 bg-red-50 px-2 py-0.5 text-xs text-red-700"
        type="button"
        onClick={() => trackingCentrale.stop()}
      >
        ⏺ stop background tracking
      </button>
    );
  return (
    <span className="ml-2 inline-flex flex-wrap items-center gap-1 text-xs">
      <button
        className="rounded border px-2 py-0.5 text-gray-600 hover:bg-gray-50"
        type="button"
        onClick={() =>
          trackingCentrale.start({
            workspaceId,
            appId,
            typeId,
            entryId,
            fieldId: field.id,
            label: `${recordTitle} · ${field.name}`,
            path: `/w/${workspaceId}/a/${appId}/t/${typeId}/e/${entryId}`,
            intervalSeconds,
          })
        }
      >
        🛰 track in background
      </button>
      <HelpTip label="Help about background tracking">
        Keeps this record's position updated from the device's position, and carries on doing it
        while you navigate elsewhere in the app.
      </HelpTip>
      <select
        className="rounded border px-1 py-0.5"
        value={intervalSeconds}
        onChange={(event) => setIntervalSeconds(Number(event.target.value))}
      >
        <option value={30}>30s</option>
        <option value={60}>1min</option>
        <option value={300}>5min</option>
        <option value={900}>15min</option>
      </select>
    </span>
  );
}

/** Audit trail with one-click restore of any snapshot. */
function HistorySection({
  workspaceId,
  appId,
  entryId,
  placed = false,
}: {
  workspaceId: string;
  appId: string;
  entryId: string;
  /** In a block of a laid-out page (B178), which has the heading and does the folding. */
  placed?: boolean;
}) {
  const queryClient = useQueryClient();
  const t = useT();
  const [unfolded, setOpen] = useState(false);
  const open = placed || unfolded;
  const history = useQuery({
    queryKey: ["entries", workspaceId, appId, "history", entryId],
    queryFn: () => api.entryHistory(workspaceId, appId, entryId),
    enabled: open,
  });
  const restore = useMutation({
    mutationFn: (historyId: string) => api.restoreEntry(workspaceId, appId, entryId, historyId),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["entries", workspaceId, appId] }),
  });

  return (
    <section className={placed ? "" : "mb-6"}>
      {!placed && (
        <button
          className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-500 hover:text-gray-700"
          type="button"
          onClick={() => setOpen((previous) => !previous)}
        >
          {open ? "▾" : "▸"} {t("entry.history")}
        </button>
      )}
      {open && (
        <ul className="divide-y rounded-lg border text-sm">
          {(history.data ?? []).map((event) => (
            <li key={event.id} className="flex items-center justify-between px-3 py-2">
              <span>
                <span className="font-medium">{event.action}</span>
                <span className="ml-2 text-gray-500 dark:text-gray-400">
                  {new Date(event.changedAt).toLocaleString()} ·{" "}
                  {/* B153, B154 — an automation, a connector, a webhook or a
                      public form is not a person, and its row says which;
                      a deleted one still says what it was. */}
                  {event.changedByKind === "person" || event.changedByKind === "system" ? (
                    event.changedByLabel
                  ) : (
                    <span data-testid="history-source">{authorOf(event, t)}</span>
                  )}
                  {/* B142 — which of the workspace's own domains it came
                      through, when it did not come through the platform. */}
                  {event.viaDomain && (
                    <span data-testid="history-via">
                      {" "}
                      · {t("audit.via", { domain: event.viaDomain })}
                    </span>
                  )}
                </span>
              </span>
              {["updated", "restored"].includes(event.action) && (
                <button
                  className="text-blue-600 hover:underline"
                  type="button"
                  onClick={() => restore.mutate(event.id)}
                >
                  {t("entry.restore")}
                </button>
              )}
            </li>
          ))}
          {history.data?.length === 0 && (
            <li className="px-3 py-2 text-gray-500 dark:text-gray-400">{t("entry.noHistory")}</li>
          )}
        </ul>
      )}
    </section>
  );
}

/** The read view's grid: the form's six columns, with a reader's wider gutters. */
const READ_GRID = "grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-6";

/**
 * M58 translations editor (legacy translationSwitch): one tab per declared
 * content language, editing translations of translatable fields. The tab
 * shows completeness (legacy validationColors: green all / amber some /
 * grey none). Blank translations fall back to the default at display time.
 */
function TranslationsSection({
  workspaceId,
  appId,
  typeId,
  entryId,
  entry,
  fields,
  contentLangs,
}: {
  workspaceId: string;
  appId: string;
  typeId: string;
  entryId: string;
  entry: { data: Record<string, unknown>; i18n?: Record<string, Record<string, unknown>> };
  fields: { id: string; name: string; kind: string; config: Record<string, unknown> }[];
  contentLangs: string[];
}) {
  const queryClient = useQueryClient();
  const translatable = fields.filter((field) => field.config.i18n === true);
  const [lang, setLang] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, unknown> | null>(null);
  const save = useMutation({
    mutationFn: (patch: Record<string, unknown>) =>
      api.updateEntry(workspaceId, appId, typeId, entryId, {}, { [lang!]: patch }),
    onSuccess: () => {
      setDraft(null);
      void queryClient.invalidateQueries({ queryKey: ["entries", workspaceId, appId] });
    },
  });
  if (contentLangs.length === 0 || translatable.length === 0) return null;

  const stored = lang ? (entry.i18n?.[lang] ?? {}) : {};
  const values = draft ?? stored;

  return (
    <section className="mb-6">
      <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-500">
        Translations
      </h3>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {contentLangs.map((code) => {
          const filled = translatable.filter((field) => {
            const value = entry.i18n?.[code]?.[field.id];
            return value !== undefined && value !== null && value !== "";
          }).length;
          const tone =
            filled === translatable.length
              ? "border-green-400 bg-green-50 text-green-800"
              : filled > 0
                ? "border-amber-400 bg-amber-50 text-amber-800"
                : "text-gray-500";
          return (
            <button
              key={code}
              type="button"
              className={`rounded-full border px-2.5 py-0.5 text-xs ${
                lang === code ? "ring-2 ring-indigo-300" : ""
              } ${tone}`}
              title={`${filled}/${translatable.length} fields translated`}
              onClick={() => {
                setLang(lang === code ? null : code);
                setDraft(null);
                save.reset();
              }}
            >
              {code} {filled}/{translatable.length}
            </button>
          );
        })}
      </div>
      {lang && (
        <div className="rounded-lg border bg-indigo-50/30 p-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {translatable.map((field) => {
              const fieldType = clientRegistry.getFieldType(field.kind);
              const Input = fieldType?.Input;
              const fallback = entry.data[field.id];
              // See EntryFormPanel.tsx's identical `<label>` for why this
              // stays a wrapping label rather than <fieldset>/<legend>.
              return (
                // biome-ignore lint/a11y/noLabelWithoutControl: see EntryFormPanel.tsx
                <label key={field.id} className="block text-sm">
                  <span className="text-gray-500">
                    {field.name} <span className="text-gray-500 dark:text-gray-400">({lang})</span>
                  </span>
                  <div className="mt-1">
                    {Input ? (
                      <Input
                        value={values[field.id]}
                        config={field.config}
                        onChange={(value) =>
                          setDraft((previous) => {
                            const next = { ...(previous ?? stored) };
                            if (value === null || value === undefined) delete next[field.id];
                            else next[field.id] = value;
                            return next;
                          })
                        }
                      />
                    ) : (
                      <span className="text-gray-500 dark:text-gray-400">
                        unsupported: {field.kind}
                      </span>
                    )}
                  </div>
                  {(values[field.id] === undefined ||
                    values[field.id] === null ||
                    values[field.id] === "") && (
                    <p className="mt-0.5 truncate text-xs text-gray-500 dark:text-gray-400">
                      shows default: {String(fallback ?? "—")}
                    </p>
                  )}
                </label>
              );
            })}
          </div>
          <div className="mt-3 flex items-center gap-3">
            <button
              className="rounded bg-indigo-600 px-4 py-1.5 text-sm text-white disabled:opacity-50"
              type="button"
              disabled={save.isPending || draft === null}
              onClick={() => {
                // Cleared fields must be explicit nulls so the server deletes them.
                const patch: Record<string, unknown> = {};
                for (const field of translatable) {
                  patch[field.id] = (draft ?? stored)[field.id] ?? null;
                }
                save.mutate(patch);
              }}
            >
              Save translations
            </button>
            {draft !== null && (
              <button
                className="text-sm text-gray-500 hover:underline"
                type="button"
                onClick={() => setDraft(null)}
              >
                Discard
              </button>
            )}
            {save.isError && <span className="text-sm text-red-600">{save.error.message}</span>}
          </div>
        </div>
      )}
    </section>
  );
}

/**
 * Entry detail view (legacy panel/fullcontent, and legacy `data` template —
 * shared between the full-page route and the popup, exactly like legacy
 * shared one template between the two). Fields, sub-records, translations,
 * history, backlinks, plus the B15 popup-cascade chrome: a title/menu row
 * (togglable in its entirety via `noTitleMenu`, or piece by piece) and a
 * record footer (nav back / create / duplicate / a copyright line).
 *
 * `EntryPage.tsx` (full-page route) and `EntryPopup.tsx` (the popup) are
 * both thin shells around this component — see B15's popup-editor followup.
 */
export default function EntryDetail({
  workspaceId,
  appId,
  typeId,
  entryId,
  embedded = false,
  onClose,
  forceEdit = false,
  initialEditing = false,
  onNavigate,
}: {
  workspaceId: string;
  appId: string;
  typeId: string;
  entryId: string;
  /** Rendered inside EntryPopup rather than the full-page route. */
  embedded?: boolean;
  /** Popup only: closes the popup (also used by the footer's "back" link). */
  onClose?: () => void;
  /** legacy popMode="edit": always open in edit, no view/edit toggle at all. */
  forceEdit?: boolean;
  /** legacy popMode="view" vs the split "view"/"edit" row buttons. */
  initialEditing?: boolean;
  /** Switch to a different entry of the SAME type without navigating away
   *  (new/duplicate, from inside a popup). Full-page falls back to routing. */
  onNavigate?: (newEntryId: string) => void;
}) {
  const queryClient = useQueryClient();
  const t = useT();
  const session = authClient.useSession();
  const [editing, setEditing] = useState(forceEdit || initialEditing);
  const { access, building } = useAppBuilding(workspaceId, appId);
  /** The page as it is being arranged, before it is saved. */
  const [arranging, setArranging] = useState<RecordLayout | null>(null);

  const detail = useQuery({
    queryKey: ["entries", workspaceId, appId, "detail", entryId],
    queryFn: () => api.entry(workspaceId, appId, typeId, entryId),
  });
  const types = useQuery({
    queryKey: ["types", workspaceId, appId],
    queryFn: () => api.types(workspaceId, appId),
  });
  const backlinks = useQuery({
    queryKey: ["entries", workspaceId, appId, "backlinks", entryId],
    queryFn: () => api.backlinks(workspaceId, appId, typeId, entryId),
  });
  const applications = useQuery({
    queryKey: ["applications", workspaceId],
    queryFn: () => api.applications(workspaceId),
  });

  const lock = useEntryLock(workspaceId, appId, typeId, editing ? entryId : null);

  /**
   * #12 P2 — who else has THIS record open.
   *
   * The record is its own place, not the table's: the store keys a record as
   * `<typeId>:<entryId>` precisely so that being on one does not count as
   * being on the other. Reading a record while ten colleagues browse the
   * table is a different fact from two people opening the same record, and
   * it is the second one that is worth interrupting for.
   *
   * Joined whether reading or editing. B44's chip only speaks once two people
   * are in the same field, and B49 removed the accidental claim that made a
   * mere reader look like an editor — so this is now the only thing that says
   * "somebody else is looking at this" before anybody types.
   */
  const presence = usePlacePresence(workspaceId, appId, typeId, entryId);

  /**
   * #12's last piece — not just who is here, but where.
   *
   * The stack answered "who" and B44's 🔒 chips answered "where", and on a
   * form with twenty fields the reader had to hunt between the two.
   *
   * Held here rather than inside the form panel deliberately, and it costs
   * one GET plus the hook's 25s poll while the form is shut — the panel
   * shares this exact `["locks", …]` cache the moment it opens. Paying it for
   * a reader is the point: the person who most needs to know somebody else is
   * mid-edit is the one who has not started typing yet. The members lookup
   * inside comes free, since the stack below is already running it.
   */
  const fieldLocks = useEntryFieldLocks(workspaceId, appId, typeId, entryId);

  const docTemplates = useQuery({
    queryKey: ["doc-templates", workspaceId, appId, detail.data?.entry.typeId],
    queryFn: () => api.docTemplates(workspaceId, appId, detail.data!.entry.typeId),
    enabled: Boolean(detail.data?.entry.typeId),
  });

  // B105 — which way I voted on this record, so the control can say so and so
  // that pressing the same thumb again takes the vote back. Mine only: the
  // server has no way to say what anybody else voted. Asked for only when the
  // record has something to vote on.
  const votable = (types.data ?? []).some(
    (node) => node.parentId === typeId && VOTE_KINDS.has(node.kind),
  );
  const myVotesKey = ["my-votes", workspaceId, appId, typeId, entryId];
  const myVotes = useQuery({
    queryKey: myVotesKey,
    queryFn: () => api.myVotes(workspaceId, appId, typeId, entryId),
    enabled: votable,
  });
  const vote = useMutation({
    mutationFn: ({ fieldId, value }: { fieldId: string; value: number }) =>
      api.castVote(workspaceId, appId, typeId, entryId, fieldId, value),
    onSuccess: (result, { fieldId }) => {
      queryClient.setQueryData<Record<string, number>>(myVotesKey, (held) => ({
        ...held,
        [fieldId]: result.myVote,
      }));
      void queryClient.invalidateQueries({ queryKey: ["entries", workspaceId, appId] });
    },
  });

  const update = useMutation({
    mutationFn: (data: Record<string, unknown>) =>
      api.updateEntry(workspaceId, appId, typeId, entryId, data),
    onSuccess: () => {
      if (!forceEdit) setEditing(false);
      void queryClient.invalidateQueries({ queryKey: ["entries", workspaceId, appId] });
    },
  });
  const remove = useMutation({
    mutationFn: () => api.deleteEntry(workspaceId, appId, typeId, entryId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["entries", workspaceId, appId] });
      if (onClose) onClose();
    },
  });

  const entry = detail.data?.entry;
  const table = types.data?.find((node) => node.id === entry?.typeId);
  const fields = (types.data ?? []).filter(
    (node) => node.parentId === entry?.typeId && node.kind !== OBJECT_KIND,
  );
  const subTables = (types.data ?? []).filter(
    (node) => node.parentId === entry?.typeId && node.kind === OBJECT_KIND,
  );
  // "Who is here" joined to "where", from the two queries this screen already
  // runs. Sub-tables are excluded above and should be: their locks belong to
  // their own rows, which are different records in the same sense B50 meant.
  const activity = presenceActivity(fieldLocks.locks, fields);
  const cellContext = {
    ...buildCellContext(detail.data?.refs, detail.data?.users),
    roomy: true,
  };
  // B179 — what is no longer possible is not offered. The server refuses it
  // either way.
  const issuing = issuingOf(table?.config);
  const number = issuedAs(issuing, entry?.data);
  const editable = fillable(issuing, number, fields);
  const settled = number !== null && editable.length === 0;

  /**
   * B106 — the record's own tabs (`formTabs`), read as well as edited, and
   * the open one in the address as `?tab=<its name>`.
   *
   * Held here, above both the read view and the form, so that Edit and Done
   * do not move the reader: they were on Payment, they are on Payment. Held
   * as the tab's *name* because that is what the address carries and because
   * the fields may not have arrived yet when the address is first read — a
   * place worked out then would be the first tab every time.
   *
   * `replaceState`, as `?ppv=` is written: a tab is where in the record you
   * are, not somewhere you went, so Back leaves the record instead of
   * walking back through its tabs. The first tab is not written at all — it
   * is where a record opens, and an address that says so is only longer.
   *
   * Never from a popup. The address there belongs to the table underneath
   * (the same rule as the sub-table tabs below, and as a view's `embedded`).
   */
  // Helper fields are left out before the tabs are counted, as the form does
  // (B108): read and edited, a record has the same fields in the same tabs.
  const shown = shownFields(fields);
  const recordTabs = formTabs(shown);
  const tabNames = tabSlugs(recordTabs.tabs);
  const [tabName, setTabName] = useState<string | null>(() =>
    embedded || typeof window === "undefined"
      ? null
      : new URLSearchParams(window.location.search).get("tab"),
  );
  const openTab = tabNamed(tabNames, tabName);
  const showTab = (name: string) => {
    setTabName(name);
    if (embedded) return;
    const url = new URL(window.location.href);
    if (name === tabNames[0]) url.searchParams.delete("tab");
    else url.searchParams.set("tab", name);
    window.history.replaceState(window.history.state, "", url);
  };
  const tabsId = useId();

  // B15 sub-table-as-tab (legacy `tab`): flagged sub-tables move out of the
  // stacked flow into a shared tab bar. On the full page the active one is a
  // `?sub=` deep link; embedded (popup) it stays local state — the popup
  // already owns the query string. It was `?tab=`, as legacy had it, until
  // B106 gave that word to the record's own tabs: both can be open at once,
  // so they cannot share a parameter, and of the two it is the record's tabs
  // a reader would call "the tab".
  const stackedSubTables = subTables.filter((node) => node.config.tab !== true);
  const tabbedSubTables = subTables.filter((node) => node.config.tab === true);
  const [subTab, setSubTab] = useState<string | null>(() =>
    embedded || typeof window === "undefined"
      ? null
      : new URLSearchParams(window.location.search).get("sub"),
  );
  const activeSubTab = tabbedSubTables.find((node) => node.id === subTab) ?? tabbedSubTables[0];
  const selectSubTab = (id: string) => {
    setSubTab(id);
    if (!embedded) {
      const url = new URL(window.location.href);
      url.searchParams.set("sub", id);
      window.history.replaceState(window.history.state, "", url);
    }
  };

  // B15 popup-cascade chrome. `noTitleMenu` hides the whole title+button
  // row at once; the finer flags below only matter when it's still shown.
  // legacy's own tooltip on this family: cosmetic, no server enforcement.
  const chrome = (table?.config ?? {}) as Record<string, unknown>;
  const noTitleMenu = Boolean(chrome.noTitleMenu);
  const noTitleForm = Boolean(chrome.noTitleForm);
  const noSaveBtn = Boolean(chrome.noSaveBtn);
  const noPrintBtn = Boolean(chrome.noPrintBtn);
  const noBtnLabel = Boolean(chrome.noBtnLabel);
  const mvDelBtn = Boolean(chrome.mvDelBtn);
  const noNavFoot = Boolean(chrome.noNavFoot);
  const noCreateFoot = Boolean(chrome.noCreateFoot);
  const noCopyFoot = Boolean(chrome.noCopyFoot);
  const noFootCopyright = Boolean(chrome.noFootCopyright);
  const noBacklinkDisplay = Boolean(chrome.noBacklinkDisplay);
  const showTitle = !noTitleMenu && !(editing && noTitleForm);

  const create = useMutation({
    mutationFn: (data: Record<string, unknown>) =>
      api.createEntry(workspaceId, appId, { typeId, parentId: entry?.parentId ?? undefined, data }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ["entries", workspaceId, appId] });
      if (onNavigate) onNavigate(created.id);
    },
  });
  /** legacy noCopyFoot: shallow copy of the current field values (not
   *  sub-tables/backlinks/attachments — matches legacy's own `bulkEditable`
   *  scope), opened in edit mode. Calculated fields recompute, so they're
   *  never copied. */
  const duplicate = () => {
    if (!entry) return;
    const copyable = Object.fromEntries(
      fields
        // Nor the number and the date of an issued one: a copy is a draft.
        .filter(
          (field) =>
            field.kind !== "calculation" &&
            field.id !== issuing?.numberFieldId &&
            field.id !== issuing?.dateFieldId,
        )
        .map((field) => [field.id, entry.data[field.id]])
        .filter(([, value]) => value !== undefined),
    );
    create.mutate(copyable);
  };

  if (detail.isLoading || types.isLoading)
    return <p className="text-gray-500 dark:text-gray-400">{t("shell.loading")}</p>;
  if (!entry || !table)
    return <p className="text-red-600">{detail.error?.message ?? t("entry.notFound")}</p>;

  // The first that says something: an invoice has no number until it is issued.
  const titleField = fields.find((field) => field.kind === "text" && entry.data[field.id]);
  const title =
    (titleField && typeof entry.data[titleField.id] === "string"
      ? (entry.data[titleField.id] as string)
      : null) ?? `#${entry.id.slice(0, 8)}`;

  const appConfig = applications.data?.find((candidate) => candidate.id === appId)?.config;
  const licenceId = effectiveLicenceId(
    appConfig?.licence,
    table.config.licence as string | undefined,
  );

  const iconBtn = (icon: string, label: string) => (noBtnLabel ? icon : `${icon} ${label}`);
  const deleteButton = number === null && (
    <button
      className={
        mvDelBtn
          ? "text-xs text-gray-500 dark:text-gray-400 hover:text-red-600 dark:text-red-400"
          : "text-red-600 dark:text-red-400 hover:underline"
      }
      type="button"
      onClick={() => remove.mutate()}
    >
      {noBtnLabel ? "🗑" : t("entry.delete")}
    </button>
  );

  // One field of the record as it is read: the same width, section and unit
  // as on the form (fieldLayout.ts). A function rather than a component so it
  // closes over the record — and is called from both the lead and the open
  // tab, which is why it is not inline in either.
  const readValue = (field: (typeof fields)[number]) => {
    const fieldType = clientRegistry.getFieldType(field.kind);
    const Cell = fieldType?.Cell;
    return (
      <>
        {Cell ? (
          <Cell value={entry.data[field.id]} config={field.config} context={cellContext} />
        ) : (
          <span className="text-gray-500 dark:text-gray-400">({field.kind})</span>
        )}
        {(field.kind === "latlng" || field.kind === "latlngmap") && (
          <BackgroundTrackButton
            workspaceId={workspaceId}
            appId={appId}
            typeId={typeId}
            entryId={entryId}
            field={field}
            recordTitle={title}
          />
        )}
        {VOTE_KINDS.has(field.kind) && (
          // The tally is drawn by the field's own cell, above.
          // These are this person's vote: pressed when it is
          // theirs, and pressed again to take it back.
          <span className="ml-2 inline-flex gap-1">
            {([1, -1] as const).map((way) => {
              const mine = myVotes.data?.[field.id] === way;
              return (
                <button
                  key={way}
                  type="button"
                  className={`rounded-full border px-2 text-sm ${
                    mine
                      ? way === 1
                        ? "border-green-600 bg-green-50 dark:bg-green-950"
                        : "border-red-600 bg-red-50 dark:bg-red-950"
                      : way === 1
                        ? "hover:bg-green-50 dark:hover:bg-green-950"
                        : "hover:bg-red-50 dark:hover:bg-red-950"
                  }`}
                  aria-label={way === 1 ? "Vote up" : "Vote down"}
                  title={way === 1 ? "Vote up" : "Vote down"}
                  aria-pressed={mine}
                  disabled={vote.isPending}
                  onClick={() => vote.mutate({ fieldId: field.id, value: mine ? 0 : way })}
                >
                  {way === 1 ? "👍" : "👎"}
                </button>
              );
            })}
          </span>
        )}
      </>
    );
  };
  const readField = (field: (typeof fields)[number]) => {
    const layout = fieldLayout(field);
    const unit = fieldText(field.config).unit;
    return (
      <Fragment key={field.id}>
        {layout.section && <h3 className={SECTION_CLASS}>{layout.section}</h3>}
        <div className={SPAN_CLASS[layout.width]}>
          <dt className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
            {field.name}
            {unit && <span className="ml-1 normal-case">({unit})</span>}
          </dt>
          <dd className="mt-0.5">{readValue(field)}</dd>
        </div>
      </Fragment>
    );
  };

  // B178 — the page as its maker arranged it, if somebody did.
  const nodes = types.data ?? [];
  const layout = arranging ?? readLayout(table.config.recordLayout, typeId, nodes);
  const mayArrange = !embedded && building && access.can("schema.edit", { appId, typeId });
  const childFields = (id: string) =>
    nodes.filter((node) => node.parentId === id && node.kind !== OBJECT_KIND);
  const nestedTable = (subTable: (typeof nodes)[number]) => (
    <EntriesTable
      key={subTable.id}
      workspaceId={workspaceId}
      appId={appId}
      table={subTable}
      fields={childFields(subTable.id)}
      parentId={entry.id}
    />
  );
  const comments = (
    <CommentsPanel
      workspaceId={workspaceId}
      appId={appId}
      entryId={entryId}
      typeId={typeId}
      currentUserId={session.data?.user?.id ?? null}
      placed={layout !== null}
    />
  );
  const linkedFrom = (
    <LinkedFrom workspaceId={workspaceId} appId={appId} entryId={entryId} typeId={typeId} />
  );
  const backlinkGroups = backlinks.data ?? [];
  const backlinkList = backlinkGroups.map((group) => (
    <div key={group.fieldId} className="mb-2">
      <p className="text-xs text-gray-500 dark:text-gray-400">
        {group.tableName} · {group.fieldName}
      </p>
      <ul className="flex flex-wrap gap-2">
        {group.entries.map((reference) => (
          <li key={reference.id}>
            <Link
              className="rounded-full bg-indigo-50 px-3 py-1 text-sm text-indigo-800 hover:bg-indigo-100"
              to="/w/$workspaceId/a/$appId/t/$typeId/e/$entryId"
              params={{ workspaceId, appId, typeId: group.tableId, entryId: reference.id }}
            >
              {reference.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  ));
  const blockTitle = (block: RecordBlock): string => {
    if (block.title) return block.title;
    if (block.kind === "related" || block.kind === "nested")
      return nodes.find((node) => node.id === block.typeId)?.name ?? "";
    return t(`recordPage.${block.kind}`);
  };
  const renderBlock = (block: RecordBlock) => {
    if (!layout) return null;
    switch (block.kind) {
      case "fields": {
        const own = editing ? [] : fieldsOfBlock(block, layout, shown);
        if (own.length === 0) return null;
        return (
          <dl className="grid grid-cols-1 gap-x-6 gap-y-1">
            {own.map((field) => {
              const { section } = fieldLayout(field);
              const { unit } = fieldText(field.config);
              return (
                <Fragment key={field.id}>
                  {section && <h4 className="mt-2 border-b font-semibold">{section}</h4>}
                  <div
                    className={
                      TABLE_KINDS.has(field.kind)
                        ? ""
                        : "grid grid-cols-[minmax(5rem,2fr)_3fr] gap-2"
                    }
                  >
                    <dt
                      className={
                        TABLE_KINDS.has(field.kind) && own.length === 1
                          ? "sr-only" // alone in its block, whose title says it
                          : "text-gray-500 dark:text-gray-400"
                      }
                    >
                      {field.name}
                      {unit && ` (${unit})`}
                    </dt>
                    <dd className="min-w-0 break-words">{readValue(field)}</dd>
                  </div>
                </Fragment>
              );
            })}
          </dl>
        );
      }
      case "numbers": {
        const own = editing ? [] : fieldsOfBlock(block, layout, shown);
        if (own.length === 0) return null;
        return (
          <dl className="grid grid-cols-2 gap-3 @2xl:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]">
            {own.map((field) => (
              <div key={field.id} className="rounded-lg border px-3 py-1.5">
                <dt className="text-gray-500 text-xs dark:text-gray-400">{field.name}</dt>
                <dd className="font-semibold text-lg">{readValue(field)}</dd>
              </div>
            ))}
          </dl>
        );
      }
      case "related": {
        const other = nodes.find((node) => node.id === block.typeId);
        return other ? (
          <RelatedRecords
            workspaceId={workspaceId}
            appId={appId}
            entryId={entryId}
            title={title}
            record={entry.data}
            refs={detail.data?.refs}
            block={block}
            table={other}
            fields={childFields(other.id)}
          />
        ) : null;
      }
      case "nested": {
        const subTable = subTables.find((node) => node.id === block.typeId);
        return subTable ? nestedTable(subTable) : null;
      }
      case "timeline":
        return (
          <Timeline
            workspaceId={workspaceId}
            appId={appId}
            entryId={entryId}
            typeId={typeId}
            placed
          />
        );
      case "history":
        return <HistorySection workspaceId={workspaceId} appId={appId} entryId={entryId} placed />;
      case "comments":
        // As on the page nobody arranged: not from a popup.
        return embedded ? null : comments;
      case "links":
        return backlinkGroups.length > 0 || !embedded ? (
          <>
            {backlinkList}
            {!embedded && linkedFrom}
          </>
        ) : null;
    }
  };
  // A table inside this one that the layout does not mention is still shown:
  // it may have been added since, and rows nobody can find are rows lost.
  const placedTables = new Set(layout?.blocks.map((block) => block.typeId));

  return (
    <div className={embedded || layout ? "" : "mx-auto max-w-4xl"}>
      {!noTitleMenu && (
        <div className="mb-4 flex items-baseline justify-between">
          <div>
            {!embedded && (
              // To the table it names. It used to go to the app's front
              // page under the table's name, there being no address for a
              // table to go to.
              <Link
                className="text-sm text-blue-600 hover:underline"
                to="/w/$workspaceId/a/$appId/t/$typeId"
                params={{ workspaceId, appId, typeId }}
              >
                ← {table.name}
              </Link>
            )}
            {showTitle && (
              <h2
                className="text-xl font-semibold"
                style={
                  typeof table.config.color === "string" ? { color: table.config.color } : undefined
                }
              >
                {title}
              </h2>
            )}
          </div>
          <div className="flex items-center gap-3 text-sm">
            {/* People first, then the things to do to the record — the same
              order the table toolbar uses. */}
            <PresenceStack
              workspaceId={workspaceId}
              userIds={presence.others}
              activity={activity}
            />
            {!noPrintBtn &&
              (docTemplates.data ?? []).map((template) => (
                <a
                  key={template.id}
                  className="text-blue-600 hover:underline"
                  href={api.documentUrl(workspaceId, appId, entryId, template.id)}
                  target="_blank"
                  rel="noreferrer"
                  title="open as printable document"
                >
                  {iconBtn("📄", template.name)}
                </a>
              ))}
            {!noPrintBtn && (
              <a
                className="text-blue-600 hover:underline"
                href={`/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}/export.pdf?typeId=${typeId}`}
              >
                {noBtnLabel ? "📄" : "PDF ↓"}
              </a>
            )}
            {!noSaveBtn && !forceEdit && !settled && (
              <button
                className="text-blue-600 hover:underline"
                type="button"
                onClick={() => setEditing((previous) => !previous)}
              >
                {editing
                  ? noBtnLabel
                    ? "✕"
                    : t("autosave.done")
                  : noBtnLabel
                    ? "✏️"
                    : t("entry.edit")}
              </button>
            )}
            {mayArrange && !arranging && (
              <button
                className="text-blue-600 hover:underline"
                type="button"
                onClick={() => setArranging(layout ?? suggestLayout(typeId, nodes))}
              >
                {t("recordPage.arrange")}
              </button>
            )}
            {!mvDelBtn && deleteButton}
          </div>
        </div>
      )}
      {/* `noTitleMenu` takes the whole title row away, and with it the stack
        above. Presence still shows — but only once somebody is actually
        there, so a maker who asked for a chromeless record still gets one
        when they are alone, which is nearly always. Who else has the record
        open is a fact about people rather than chrome about the record, and
        it is the one thing here that is worth a row appearing for. */}
      {noTitleMenu && presence.others.length > 0 && (
        <div className="mb-4 flex justify-end">
          <PresenceStack workspaceId={workspaceId} userIds={presence.others} activity={activity} />
        </div>
      )}

      {arranging && (
        <RecordLayoutEditor
          workspaceId={workspaceId}
          appId={appId}
          table={table}
          nodes={nodes}
          layout={arranging}
          titleOf={blockTitle}
          onChange={setArranging}
          onClose={() => setArranging(null)}
        />
      )}

      {issuing && !editing && (
        <IssuePanel
          workspaceId={workspaceId}
          appId={appId}
          typeId={typeId}
          entryId={entryId}
          number={number}
          canIssue={access.can("data.edit", { appId, typeId })}
        />
      )}
      {editing && lock.lockedByOther && (
        <p className="mb-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {t("entry.lockWarning")}
        </p>
      )}
      {editing ? (
        <div className={layout && !embedded ? "max-w-4xl" : ""}>
          <EntryFormPanel
            fields={editable}
            initial={entry.data}
            pending={update.isPending}
            paused={update.isPaused}
            error={update.error}
            onSave={(data) => update.mutate(data)}
            // B82 — an existing record saves as it is edited. Not through
            // `update` above: that mutation closes the form when it succeeds,
            // which is right for a Save button and wrong for a save the reader
            // did not ask for. The form stays open until they press Done.
            onAutosave={async (data) => {
              await api.updateEntry(workspaceId, appId, typeId, entryId, data);
              // Gathered with the server's own announcement of this save, which
              // arrives a few milliseconds later and would otherwise read the
              // record back a second time (invalidateSoon.ts).
              invalidateSoon(queryClient, ["entries", workspaceId, appId]);
            }}
            // A table set to open its records straight into edit has no view
            // mode for Done to go back to.
            alwaysOpen={forceEdit}
            onCancel={() => (forceEdit ? undefined : setEditing(false))}
            context={buildInputContext(workspaceId, appId, typeId, detail.data?.refs)}
            lockScope={{ workspaceId, appId, typeId, entryId }}
            tab={tabName}
            onTab={showTab}
          />
        </div>
      ) : layout ? null : (
        // Read in the arrangement it is filled in: the same widths, the same
        // sections and the same tabs as the form (fieldLayout.ts), and the
        // same unit beside the name. A record that changed shape between Edit
        // and Done was two screens to learn.
        //
        // B106 — the tabs used to be laid end to end here, on the grounds
        // that somebody looking a record over wants all of it. What they got
        // on a record long enough to have tabs was the forty-field page the
        // tabs were made to spare them, and a different page from the one
        // they had just edited. Only the open tab is drawn: unlike the form,
        // a closed tab here holds no draft and no lock to keep alive.
        <div className="mb-6 rounded-lg border p-4">
          {recordTabs.lead.length > 0 && (
            <dl className={READ_GRID}>{recordTabs.lead.map(readField)}</dl>
          )}
          {recordTabs.tabs.length > 0 && (
            <>
              <TabStrip
                titles={recordTabs.tabs.map((tab) => tab.title)}
                open={openTab}
                onOpen={(index) => showTab(tabNames[index] ?? "")}
                idPrefix={tabsId}
                className={recordTabs.lead.length > 0 ? "mt-4" : ""}
              />
              <div
                role="tabpanel"
                id={panelId(tabsId, openTab)}
                aria-labelledby={tabId(tabsId, openTab)}
                className="mt-3"
              >
                <dl className={READ_GRID}>{recordTabs.tabs[openTab]?.fields.map(readField)}</dl>
              </div>
            </>
          )}
          {shown.length === 0 && (
            <p className="text-gray-500 dark:text-gray-400">{t("entry.noFields")}</p>
          )}
        </div>
      )}

      {layout && <RecordPage layout={layout} titleOf={blockTitle} render={renderBlock} />}

      {mvDelBtn && !noTitleMenu && <div className="mb-4 text-right">{deleteButton}</div>}

      {(layout ? subTables.filter((node) => !placedTables.has(node.id)) : stackedSubTables).map(
        (subTable) => (
          <section key={subTable.id} className="mb-6">
            <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-500">
              {subTable.name}
            </h3>
            {nestedTable(subTable)}
          </section>
        ),
      )}

      {/* B15 sub-table-as-tab (legacy `tab`, deep-linked as `?sub=`): sub-tables
          flagged `tab` share one tab bar; only the active one renders. */}
      {!layout && tabbedSubTables.length > 0 && activeSubTab && (
        <section className="mb-6">
          <div className="mb-2 flex flex-wrap gap-1 border-b" role="tablist">
            {tabbedSubTables.map((subTable) => (
              <button
                key={subTable.id}
                type="button"
                role="tab"
                aria-selected={activeSubTab.id === subTable.id}
                className={`-mb-px rounded-t-lg border-x border-t px-3 py-1.5 text-sm ${
                  activeSubTab.id === subTable.id
                    ? "border-gray-300 bg-white font-medium dark:bg-gray-900"
                    : "border-transparent text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-800"
                }`}
                onClick={() => selectSubTab(subTable.id)}
              >
                {subTable.name}
              </button>
            ))}
          </div>
          {nestedTable(activeSubTab)}
        </section>
      )}

      <TranslationsSection
        workspaceId={workspaceId}
        appId={appId}
        typeId={typeId}
        entryId={entryId}
        entry={entry}
        fields={fields}
        contentLangs={
          Array.isArray(appConfig?.contentLangs) ? (appConfig.contentLangs as string[]) : []
        }
      />

      {licenceId && (
        <p className="mb-4 text-right">
          <LicenceBadge id={licenceId} />
        </p>
      )}

      {!layout && (
        <>
          <Timeline workspaceId={workspaceId} appId={appId} entryId={entryId} typeId={typeId} />
          <HistorySection workspaceId={workspaceId} appId={appId} entryId={entryId} />
        </>
      )}

      {!layout && !noBacklinkDisplay && backlinkGroups.length > 0 && (
        <section className="mb-6">
          <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-500">
            {t("entry.referencedBy")}
          </h3>
          {backlinkList}
        </section>
      )}

      {/* M60 P2 — the same thread a page gets, because a page is a record.
          Not shown in the popup: a comment is a conversation, and a panel you
          opened to change one cell is the wrong place to start one. */}
      {/* M60 P2 — pages and comments that point at this record. Above the
          thread, because it is context for reading it rather than part of it. */}
      {!layout && !embedded && linkedFrom}

      {!layout && !embedded && comments}

      {/* B15 record footer (legacy data.html footer row): nav back / create /
          duplicate / a copyright line, each independently togglable. The
          nav-back link only shows embedded (in the popup) — full-page mode
          already has one in the header, and a page shouldn't carry two
          identically-labelled links to the same place. */}
      {((embedded && !noNavFoot) || !noCreateFoot || !noCopyFoot || !noFootCopyright) && (
        <div className="mt-2 flex items-center justify-between border-t pt-3 text-xs text-gray-500 dark:text-gray-400">
          <span className="flex items-center gap-3">
            {embedded && !noNavFoot && (
              <button className="hover:underline" type="button" onClick={onClose}>
                ← {table.name}
              </button>
            )}
            {!noCreateFoot && (
              <button
                className="hover:underline disabled:opacity-50"
                type="button"
                disabled={create.isPending}
                onClick={() => create.mutate({})}
              >
                + New {table.name}
              </button>
            )}
            {!noCopyFoot && (
              <button
                className="hover:underline disabled:opacity-50"
                type="button"
                disabled={create.isPending}
                onClick={duplicate}
                title="legacy data_duplicate_record"
              >
                ⎘ {t("entry.duplicate")}
              </button>
            )}
          </span>
          {!noFootCopyright && <span>Powered by Simitless</span>}
        </div>
      )}
    </div>
  );
}
