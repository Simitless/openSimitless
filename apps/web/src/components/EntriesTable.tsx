import { invalidateSoon } from "../invalidateSoon";
import {
  type FieldCellContext,
  type FieldInputContext,
  isCodeField,
  isHelperField,
  useDisplayZone,
  useFieldZone,
  useFormatDate,
} from "@simitless/plugin-sdk/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  type Dispatch,
  Fragment,
  type SetStateAction,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  inZone,
  ApiError,
  api,
  type Entry,
  type EntryFilter,
  type FilterTree,
  type TypeNode,
} from "../api";
import { useCaptureApi } from "../capture/context";
import { dayGroupOf } from "../groupDay";
import { buildCellContext, buildInputContext } from "../fieldContext";
import { singleValueError } from "../fieldValidation";
import { type TranslationKey, useT } from "../i18n";
import { clientRegistry } from "../plugins";
import { toggleSelected } from "../selection";
import { useEntryFieldLocks } from "../useEntryFieldLocks";
import { useOnlineStatus } from "../useOnlineStatus";
import { useSaveError } from "../saveError";
import BulkBar from "./BulkBar";
import Dropdown, { dropdownItem } from "./Dropdown";
import { fieldText } from "../fieldText";
import { readListAddress, writeListAddress } from "../listAddress";
import FloatingMenu from "./FloatingMenu";
import { useMediaQuery } from "../useMediaQuery";
import EntryFormPanel from "./EntryFormPanel";
import NewEntryForm from "./NewEntryForm";
import { useSession } from "../auth-client";
import EntryPopup from "./EntryPopup";
import { ExternalWidgetFrame, useExternalWidget } from "./ExternalFieldWidget";
import LockableField from "./LockableField";

/** The table's client-side view state, persisted into / restored from a perspective. */
/**
 * How many fields a card shows under its heading. Enough to tell two records
 * apart; the rest are one tap away, and a card that lists fifteen is a form.
 */
const CARD_FIELDS = 4;

export interface TableViewState {
  sort?: { fieldId: string; dir: 1 | -1 }[];
  hidden?: string[];
  metaCols?: string[];
  groupBy?: string;
  pageSize?: number;
  /** Smaller text and less room between rows (B178). */
  compact?: boolean;
}

function FieldCell({
  field,
  value,
  context,
}: {
  field: TypeNode;
  value: unknown;
  context?: FieldCellContext;
}) {
  const fieldType = clientRegistry.getFieldType(field.kind);
  if (!fieldType) return <span className="text-gray-500 dark:text-gray-400">({field.kind})</span>;
  const Cell = fieldType.Cell;
  return <Cell value={value} config={field.config} context={context} />;
}

function FieldInput({
  field,
  value,
  onChange,
  autoFocus,
  context,
}: {
  field: TypeNode;
  value: unknown;
  onChange: (value: unknown) => void;
  autoFocus?: boolean;
  context?: FieldInputContext;
}) {
  // B42 P2 — a field may name a third-party widget as its editor. The value
  // stays the base kind's, so everything else about the field is unchanged;
  // only the control the member touches is different.
  const widget = useExternalWidget(context?.workspaceId, field);
  const fieldType = clientRegistry.getFieldType(field.kind);
  if (!fieldType)
    return <span className="text-gray-500 dark:text-gray-400">unsupported: {field.kind}</span>;
  if (widget)
    return (
      <ExternalWidgetFrame
        url={widget.url}
        name={widget.name}
        value={value}
        config={field.config}
        kind={field.kind}
        fieldName={field.name}
        onChange={onChange}
      />
    );
  const Input = fieldType.Input;
  return (
    <Input
      value={value}
      onChange={onChange}
      config={field.config}
      autoFocus={autoFocus}
      context={context}
    />
  );
}

/**
 * B15 inline cell editing (legacy `inlineedit`, a per-field opt-in): the
 * display cell doubles as click-to-edit. Commit on Enter or focus leaving
 * the editor; Escape cancels; an unchanged draft never PATCHes.
 */
function InlineCell({
  field,
  value,
  cellContext,
  inputContext,
  onSave,
  lockScope,
}: {
  field: TypeNode;
  value: unknown;
  cellContext?: FieldCellContext;
  inputContext?: FieldInputContext;
  onSave: (value: unknown) => void;
  /** B44 (#12): when set, editing takes the (record × field) lock first. */
  lockScope?: { workspaceId: string; appId: string; typeId: string; entryId: string };
}) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<unknown>(value);
  // B44 — who refused us, shown as a transient chip. Inline cells take the
  // lock at the click (the moment that matters) rather than keeping a
  // standing per-row lock query alive for a table of rows nobody is editing.
  const [heldBy, setHeldBy] = useState<string | null>(null);
  // Same cache key as useEntryFieldLocks' members query, so every cell in the
  // table shares one fetch; it only exists to put a name on the refusal chip.
  const members = useQuery({
    queryKey: ["workspaces", lockScope?.workspaceId, "members"],
    queryFn: () => api.members(lockScope?.workspaceId ?? ""),
    enabled: Boolean(lockScope),
    staleTime: 60_000,
  });
  const nameOf = (userId: string): string => {
    const member = members.data?.find((candidate) => candidate.userId === userId);
    return member?.name || member?.email || t("data.someoneElse");
  };
  const startEdit = () => {
    if (!lockScope) {
      setDraft(value);
      setEditing(true);
      return;
    }
    void api
      .acquireFieldLock(
        lockScope.workspaceId,
        lockScope.appId,
        lockScope.typeId,
        lockScope.entryId,
        field.id,
      )
      .then((result) => {
        if (result.acquired) {
          setHeldBy(null);
          setDraft(value);
          setEditing(true);
        } else {
          setHeldBy(result.holderId);
          window.setTimeout(() => setHeldBy(null), 4000);
        }
      })
      // Locks are advisory: if the lock service itself fails, editing must
      // not become impossible — degrade to the pre-lock behaviour.
      .catch(() => {
        setDraft(value);
        setEditing(true);
      });
  };
  // Renew while the editor is open (TTL is 30s server-side), release when it
  // closes — commit and cancel alike end the claim on the cell.
  const scopeEntryId = lockScope?.entryId;
  // biome-ignore lint/correctness/useExhaustiveDependencies: lockScope is rebuilt per render; its primitive parts are the real deps
  useEffect(() => {
    if (!editing || !lockScope) return;
    const renew = window.setInterval(
      () =>
        void api
          .acquireFieldLock(
            lockScope.workspaceId,
            lockScope.appId,
            lockScope.typeId,
            lockScope.entryId,
            field.id,
          )
          .catch(() => {}),
      20_000,
    );
    return () => {
      window.clearInterval(renew);
      void api
        .releaseFieldLock(
          lockScope.workspaceId,
          lockScope.appId,
          lockScope.typeId,
          lockScope.entryId,
          field.id,
        )
        .catch(() => {});
    };
  }, [editing, scopeEntryId, field.id]);
  // Immediate validation (legacy checked locally before the server did): a
  // draft the save would refuse keeps the editor open and says why, instead
  // of firing a PATCH destined for a 422.
  const draftError = editing ? singleValueError(field, draft) : null;
  const commit = () => {
    if (draftError !== null) return; // stay open — the message says why
    setEditing(false);
    // Values can be objects (tags, files) — structural compare, not identity.
    if (JSON.stringify(draft) !== JSON.stringify(value)) onSave(draft);
  };
  if (!editing)
    return (
      <button
        type="button"
        className="block w-full cursor-text rounded px-0.5 text-left hover:bg-amber-50 dark:hover:bg-amber-950/30"
        title={t("data.clickToEdit")}
        onClick={startEdit}
      >
        {heldBy && (
          <span
            className="mr-1 inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800 dark:bg-amber-950 dark:text-amber-300"
            data-testid="inline-cell-locked"
          >
            🔒 {nameOf(heldBy)}
          </span>
        )}
        <FieldCell field={field} value={value} context={cellContext} />
      </button>
    );
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: commit/cancel plumbing around the field's own focusable Input, not an interactive element itself
    <div
      onKeyDown={(event) => {
        if (event.key === "Escape") setEditing(false);
        if (event.key === "Enter" && !event.shiftKey) commit();
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) commit();
      }}
    >
      <FieldInput
        field={field}
        value={draft}
        onChange={setDraft}
        autoFocus
        context={inputContext}
      />
      {draftError !== null && (
        <p className="mt-0.5 text-xs text-red-600" data-testid="inline-cell-error">
          {draftError}
        </p>
      )}
    </div>
  );
}

/**
 * B15 — scan or type a code, open the record.
 *
 * Legacy's direct access, and what an inventory or asset app is actually used
 * for. The list already has search; what this adds is the absence of steps —
 * no field to pick, no operator, no results to read. A code goes in, a record
 * opens.
 *
 * **A plain text box, and that is not a compromise.** The scanners people
 * actually use on a warehouse floor are keyboard wedges: they type the code
 * and press Enter, so a focused input is the whole integration. Camera
 * scanning lives in the barcode *field*, where the zxing dependency already
 * is — putting a viewfinder here would ship a camera stack to every table
 * toolbar in the product for the minority case.
 *
 * Shown only when the table has something to match on, so a table with no
 * codes does not grow a box that can never find anything.
 */
function CodeLookup({
  workspaceId,
  appId,
  typeId,
  fields,
}: {
  workspaceId: string;
  appId: string;
  typeId: string;
  fields: TypeNode[];
}) {
  const t = useT();
  const [code, setCode] = useState("");
  const [missing, setMissing] = useState(false);
  const navigate = useNavigate();
  const lookup = useMutation({
    mutationFn: (value: string) => api.lookupByCode(workspaceId, appId, typeId, value),
    onSuccess: (found) => {
      if (!found.entryId) {
        setMissing(true);
        return;
      }
      setCode("");
      void navigate({
        to: "/w/$workspaceId/a/$appId/t/$typeId/e/$entryId",
        params: { workspaceId, appId, typeId, entryId: found.entryId },
      });
    },
  });

  if (!fields.some((field) => isCodeField(field))) return null;

  return (
    <span className="flex items-center gap-1">
      <input
        className="w-32 rounded-lg border px-2 py-1.5 text-sm"
        placeholder={t("data.codePlaceholder")}
        aria-label={t("data.findByCode")}
        data-testid="code-lookup"
        value={code}
        onChange={(event) => {
          setCode(event.target.value);
          setMissing(false);
        }}
        onKeyDown={(event) => {
          // Enter here, not the surrounding form's submit: a scanner sends the
          // code and a newline, and that newline must find the record rather
          // than run the search this box sits next to.
          if (event.key !== "Enter") return;
          event.preventDefault();
          event.stopPropagation();
          if (code.trim() !== "") lookup.mutate(code.trim());
        }}
      />
      {missing && (
        <span className="text-red-600 text-xs" data-testid="code-lookup-missing">
          {t("data.noMatch")}
        </span>
      )}
    </span>
  );
}

/** Fields the maker opted into inline cell editing, where it can work. */
function inlineEditable(field: TypeNode): boolean {
  return (
    field.config.inlineedit === true &&
    field.config.readOnly !== true &&
    field.kind !== "calculation" &&
    Boolean(clientRegistry.getFieldType(field.kind)?.Input)
  );
}

function EntryEditorRow({
  fields,
  initial,
  pending,
  paused = false,
  error,
  onSave,
  onCancel,
  context,
  lockScope,
  trailingEmptyCols = 0,
  leadingCheckboxCol = true,
}: {
  fields: TypeNode[];
  initial: Record<string, unknown>;
  pending: boolean;
  /**
   * The write is held back because the browser reports itself offline.
   *
   * React Query's default `networkMode: "online"` **pauses** a mutation rather
   * than attempting it, so offline there is no request, no error and — until
   * this — nothing on screen at all: pressing Save did nothing observable and
   * the person could not tell whether their record had been written. Paused is
   * a third state beside pending and failed, and it needs its own sentence
   * because the outcome is different: this one is still going to happen.
   */
  paused?: boolean;
  error: Error | null;
  onSave: (data: Record<string, unknown>) => void;
  onCancel: () => void;
  context?: FieldInputContext;
  /** Editing an existing row → per-field locks (legacy fieldLocker). */
  lockScope?: { workspaceId: string; appId: string; typeId: string; entryId: string };
  /** Empty padding cells to keep the row aligned with shown metadata columns. */
  trailingEmptyCols?: number;
  /** Pad for the checkbox column (B15 `noBulk` hides it, and this row too). */
  leadingCheckboxCol?: boolean;
}) {
  const t = useT();
  const saveError = useSaveError();
  const [data, setData] = useState<Record<string, unknown>>(initial);
  // B44 (#12) — same dirty-field discipline as EntryFormPanel: save only what
  // this row's session touched (the server merges per field, so a colleague's
  // concurrent edit to another column survives), and fold their saved values
  // into untouched columns when the row's data refetches underneath.
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const initialRef = useRef(initial);
  useEffect(() => {
    if (initialRef.current === initial) return;
    initialRef.current = initial;
    setData((previous) => {
      const next = { ...previous };
      for (const field of fields) {
        if (touched.has(field.id) || field.kind === "richtext") continue;
        const incoming = initial[field.id];
        if (incoming === undefined) delete next[field.id];
        else next[field.id] = incoming;
      }
      return next;
    });
  }, [initial, fields, touched]);
  // B47 — same disarm as EntryFormPanel: a claim taken by an admin drops that
  // column's draft rather than letting a later Save clobber its new editor.
  const handleRevoked = useCallback((fieldId: string) => {
    setTouched((previous) => {
      const next = new Set(previous);
      next.delete(fieldId);
      return next;
    });
    setData((previous) => {
      const next = { ...previous };
      const stored = initialRef.current[fieldId];
      if (stored === undefined) delete next[fieldId];
      else next[fieldId] = stored;
      return next;
    });
  }, []);
  const savePayload = () =>
    lockScope
      ? Object.fromEntries(
          [...touched].map((fieldId) => [
            fieldId,
            data[fieldId] === undefined ? null : data[fieldId],
          ]),
        )
      : data;
  const fieldErrors = error instanceof ApiError ? error.fieldErrors : [];
  const fieldLocks = useEntryFieldLocks(
    lockScope?.workspaceId ?? "",
    lockScope?.appId ?? "",
    lockScope?.typeId ?? "",
    lockScope?.entryId ?? null,
  );

  return (
    <tr className="bg-blue-50/50">
      {leadingCheckboxCol && <td className="px-3 py-2" />}
      {fields.map((field, index) => {
        const fieldError = fieldErrors.find((candidate) => candidate.fieldId === field.id);
        const input = (
          <FieldInput
            field={field}
            value={data[field.id]}
            autoFocus={index === 0}
            context={context}
            onChange={(value) => {
              setTouched((previous) => new Set(previous).add(field.id));
              setData((previous) => {
                const next = { ...previous };
                if (value === null || value === undefined) delete next[field.id];
                else next[field.id] = value;
                return next;
              });
            }}
          />
        );
        return (
          <td key={field.id} className="px-3 py-2 align-top">
            {lockScope ? (
              <LockableField
                fieldId={field.id}
                holderId={fieldLocks.locks[field.id]}
                holderName={fieldLocks.nameOf(fieldLocks.locks[field.id] ?? "")}
                myId={fieldLocks.myId}
                confirmed={fieldLocks.confirmed.has(field.id)}
                acquire={fieldLocks.acquire}
                release={fieldLocks.release}
                holdOpen={touched.has(field.id)}
                onRevoked={handleRevoked}
              >
                {input}
              </LockableField>
            ) : (
              input
            )}
            {fieldError && <p className="mt-1 text-xs text-red-600">{fieldError.message}</p>}
          </td>
        );
      })}
      {Array.from({ length: trailingEmptyCols }, (_, index) => (
        <td key={`pad-${index}`} className="px-3 py-2" />
      ))}
      <td className="whitespace-nowrap px-3 py-2">
        <button
          className="mr-2 rounded bg-blue-600 px-3 py-1 text-sm text-white disabled:opacity-50"
          disabled={pending}
          type="button"
          onClick={() => onSave(savePayload())}
        >
          {t("data.save")}
        </button>
        <button className="text-sm text-gray-500 hover:underline" type="button" onClick={onCancel}>
          {t("data.cancel")}
        </button>
        {paused && <p className="mt-1 text-amber-700 text-xs">{t("save.queued")}</p>}
        {!paused && error && fieldErrors.length === 0 && (
          <p className="mt-1 text-red-600 text-xs">{saveError(error)}</p>
        )}
      </td>
    </tr>
  );
}

/** What `useFormatDate` hands back — B34's reader-preferred date formatter. */
type DateFormatter = (instant: Date, options?: { withTime?: boolean; timeZone?: string }) => string;

/**
 * System / metadata columns (legacy dataColumns "on / by / mod / id"): derived
 * from the entry envelope rather than the JSONB `data`. Toggled independently
 * of the data fields in the Columns dropdown.
 *
 * `createdAt` / `updatedAt` are true instants, so they follow B35's display
 * zone and B34's date format exactly as a `datetime` field does — a reader who
 * has asked for year-first everywhere should not find these two columns
 * exempt. The formatter arrives as an argument because this list is built once
 * at module scope, where a hook cannot be called — and for the same reason the
 * header carries a translation KEY rather than a label: `t` is a hook too, so
 * the word is chosen where the column is drawn.
 */
const META_COLUMNS: {
  key: string;
  labelKey: TranslationKey;
  render: (entry: Entry, format: DateFormatter, zone: string) => string;
}[] = [
  {
    key: "created",
    labelKey: "data.metaCreated",
    render: (entry, format, zone) =>
      format(new Date(entry.createdAt), { withTime: true, timeZone: zone }),
  },
  {
    key: "modified",
    labelKey: "data.metaModified",
    render: (entry, format, zone) =>
      format(new Date(entry.updatedAt), { withTime: true, timeZone: zone }),
  },
  { key: "id", labelKey: "data.metaId", render: (entry) => entry.id },
];

/**
 * Per-column header menu (legacy `columnLabel` parity): the field name doubles
 * as a dropdown trigger for sort / group / hide, and shows the active sort
 * arrow. Reused across the data views via this shared component.
 */
function ColumnMenu({
  field,
  sortDir,
  grouped,
  onSort,
  onGroup,
  onHide,
  onEdit,
}: {
  field: TypeNode;
  sortDir: 1 | -1 | null;
  grouped: boolean;
  onSort: (dir: 1 | -1 | null) => void;
  onGroup: (on: boolean) => void;
  onHide: () => void;
  onEdit?: () => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Position a FIXED, portaled menu at the trigger — so the table's
  // `overflow-x-auto` container can't clip it (legacy used Popper's
  // data-boundary="window" for the same reason).
  const openAt = () => {
    const rect = btnRef.current?.getBoundingClientRect();
    if (rect) {
      setPos({ top: rect.bottom + 4, left: Math.min(rect.left, window.innerWidth - 208) });
    }
    setOpen(true);
  };

  // Keep the whole menu on screen. It is `fixed` at the trigger, and a column
  // header is not always near the top: on a short window, or below a tall
  // toolbar, the lower items hung off the bottom edge — and could not be
  // scrolled to, because scrolling is one of the things that closes the menu.
  // Measured after it renders, since its height depends on the field's kind.
  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!open || !menu) return;
    const overflow = menu.getBoundingClientRect().bottom - (window.innerHeight - 8);
    if (overflow > 0) {
      setPos((current) => current && { ...current, top: Math.max(8, current.top - overflow) });
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !btnRef.current?.contains(target)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    const close = () => setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    // Capture phase so scrolling the table container (not just the window) closes it.
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  const item = "block w-full rounded px-2 py-1 text-left hover:bg-gray-100 dark:hover:bg-gray-800";
  return (
    <>
      <button
        ref={btnRef}
        className="flex items-center gap-1 font-medium hover:text-blue-600"
        type="button"
        onClick={() => (open ? setOpen(false) : openAt())}
        // The maker's description of the column, where there is one: hovering
        // a header is how somebody asks what it means.
        title={fieldText(field.config).description ?? t("data.columnOptions")}
      >
        {field.name}
        {fieldText(field.config).unit && (
          <span className="font-normal text-gray-500 dark:text-gray-400">
            ({fieldText(field.config).unit})
          </span>
        )}
        {field.config.required === true && (
          <span className="text-red-600 dark:text-red-400">*</span>
        )}
        <span className="text-xs text-gray-500 dark:text-gray-400">
          {sortDir === 1 ? "↑" : sortDir === -1 ? "↓" : "▾"}
        </span>
      </button>
      {open &&
        pos &&
        createPortal(
          // biome-ignore lint/a11y/noStaticElementInteractions: closes the menu on any click inside; the menu's own items are real buttons already reachable/activatable by keyboard, which bubbles here too
          // biome-ignore lint/a11y/useKeyWithClickEvents: see above
          <div
            ref={menuRef}
            style={{ position: "fixed", top: pos.top, left: pos.left }}
            className="z-50 min-w-48 rounded-lg border bg-white p-1 text-sm font-normal normal-case shadow-lg dark:bg-gray-900"
            onClick={() => setOpen(false)}
          >
            <button className={item} type="button" onClick={() => onSort(1)}>
              ↑ {t("data.sortAscending")}
            </button>
            <button className={item} type="button" onClick={() => onSort(-1)}>
              ↓ {t("data.sortDescending")}
            </button>
            {sortDir !== null && (
              <button className={item} type="button" onClick={() => onSort(null)}>
                ✕ {t("data.sortClear")}
              </button>
            )}
            <hr className="my-1 border-gray-100 dark:border-gray-800" />
            <button className={item} type="button" onClick={() => onGroup(!grouped)}>
              ▦ {grouped ? t("data.ungroup") : t("data.groupByThisField")}
            </button>
            <button className={item} type="button" onClick={onHide}>
              🙈 {t("data.hideColumn")}
            </button>
            {onEdit && (
              <>
                <hr className="my-1 border-gray-100 dark:border-gray-800" />
                <button className={item} type="button" onClick={onEdit}>
                  🛠 {t("data.editField")}
                </button>
              </>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}

/**
 * Record-count + page navigator (legacy `dataNavigation` / `dataPaginate`
 * parity): shows the full match count, chevron prev/next, and a FREE
 * page-number text field so the user can jump to any page. Rendered at both
 * the top and bottom of the table.
 */
function Pagination({
  total,
  totalIsExact = true,
  page,
  pageSize,
  filtered,
  loading,
  onPage,
  noRsltCount,
}: {
  total: number;
  /** False when the server stopped counting at its cap — show "10,000+". */
  totalIsExact?: boolean;
  page: number;
  pageSize: number;
  /** Label as "results" (filtered/searched) vs "records" (full set). */
  filtered: boolean;
  loading?: boolean;
  onPage: (page: number) => void;
  /** B15: hide the "N records · a–b" count (legacy per-type toggle). */
  noRsltCount?: boolean;
}) {
  const t = useT();
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const [draft, setDraft] = useState(String(page + 1));
  // Keep the input in sync when the page changes elsewhere (prev/next, reset).
  useEffect(() => setDraft(String(page + 1)), [page]);

  const clamp = (value: number) => Math.min(Math.max(value, 0), totalPages - 1);
  const commit = () => {
    const parsed = Number.parseInt(draft, 10);
    if (Number.isNaN(parsed)) setDraft(String(page + 1));
    else onPage(clamp(parsed - 1));
  };

  const firstRow = total === 0 ? 0 : page * pageSize + 1;
  const lastRow = Math.min((page + 1) * pageSize, total);
  const btn =
    "rounded-lg border px-2 py-1 leading-none disabled:opacity-40 hover:bg-gray-50 dark:hover:bg-gray-800";

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-gray-500">
      <span>
        {noRsltCount ? null : loading ? (
          t("shell.loading")
        ) : (
          <>
            <span className="font-medium text-gray-700 dark:text-gray-300">
              {total.toLocaleString()}
              {totalIsExact ? "" : "+"}
            </span>{" "}
            {filtered
              ? total === 1
                ? t("data.countResult")
                : t("data.countResults")
              : total === 1
                ? t("data.countRecord")
                : t("data.countRecords")}
            {total > 0 && (
              <span className="text-gray-500 dark:text-gray-400">
                {" · "}
                {firstRow.toLocaleString()}–{lastRow.toLocaleString()}
              </span>
            )}
          </>
        )}
      </span>
      {/* One page needs no way to reach another. Five disabled controls and
          "Page 1 of 1" above every short list was the pager describing its
          own absence. */}
      {totalPages > 1 && (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            className={btn}
            title={t("data.pageFirst")}
            disabled={page === 0}
            onClick={() => onPage(0)}
          >
            «
          </button>
          <button
            type="button"
            className={btn}
            title={t("data.pagePrevious")}
            disabled={page === 0}
            onClick={() => onPage(clamp(page - 1))}
          >
            ‹
          </button>
          <span className="flex items-center gap-1">
            {t("data.pagePrefix")}
            <input
              type="text"
              inputMode="numeric"
              className="w-12 rounded-lg border px-2 py-1 text-center"
              value={draft}
              aria-label={t("data.pageNumber")}
              onChange={(event) => setDraft(event.target.value.replace(/[^0-9]/g, ""))}
              onFocus={(event) => event.target.select()}
              onBlur={commit}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  commit();
                }
              }}
            />
            {t("data.pageOfTotal", { total: totalPages.toLocaleString() })}
          </span>
          <button
            type="button"
            className={btn}
            title={t("data.pageNext")}
            disabled={page >= totalPages - 1}
            onClick={() => onPage(clamp(page + 1))}
          >
            ›
          </button>
          <button
            type="button"
            className={btn}
            title={t("data.pageLast")}
            disabled={page >= totalPages - 1}
            onClick={() => onPage(totalPages - 1)}
          >
            »
          </button>
        </div>
      )}
    </div>
  );
}

export default function EntriesTable({
  workspaceId,
  appId,
  table,
  fields: allFields,
  filters = [],
  filterMatch = "all",
  filterTree,
  issueIds,
  parentId,
  onEditSchema,
  initialView,
  onViewChange,
  selected: hostSelected,
  onSelectedChange,
  addressed = false,
}: {
  workspaceId: string;
  appId: string;
  table: TypeNode;
  fields: TypeNode[];
  filters?: EntryFilter[];
  /** How filters combine: "all" (AND) or "any" (OR). */
  filterMatch?: "all" | "any";
  /** Nested filter tree; when present it supersedes `filters` + `filterMatch`. */
  filterTree?: FilterTree;
  /**
   * Show only these records (M62 P2: "the ones with this issue"). Undefined
   * means no restriction; an empty array means those zero records, which is
   * what a rule with no remaining offenders should show.
   */
  issueIds?: string[];
  /** Scope to children of this entry (sub-table mode). */
  parentId?: string;
  /** Open the table's schema drawer (for the column menu's "Edit field"). */
  onEditSchema?: () => void;
  /** Seed the table's sort / hidden columns / group / page size (from a perspective). */
  initialView?: TableViewState;
  /** Report the current view state up (so it can be saved into a perspective). */
  onViewChange?: (view: TableViewState) => void;
  /**
   * B18 — the ticked rows, when the host owns them. `EntriesArea` lifts the
   * selection so it survives a switch to a gallery or a kanban and so the
   * Stats panel can read it; pass both of these together or neither. Omitted
   * (a sub-table inside `EntryDetail`), the table keeps its own, which is
   * right there: those ticks belong to that one nested list, not to whatever
   * the screen around it is showing.
   */
  selected?: string[];
  onSelectedChange?: Dispatch<SetStateAction<string[]>>;
  /**
   * B83 — keep this list's search, sort, grouping and page in the address
   * (listAddress.ts), and start from what the address says.
   *
   * Only for the table that *is* the screen. An app's front page draws several
   * tables at once and a page's prose can embed more; each of those would be
   * writing `?sort=` to an address that belongs to none of them.
   */
  addressed?: boolean;
}) {
  const t = useT();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  // `sm` — the same breakpoint the rest of the layout turns at.
  const wide = useMediaQuery("(min-width: 640px)");
  // Read once, when the table mounts. It mounts again when a perspective is
  // applied (the caller re-keys it), which is the other moment the address
  // should be consulted.
  const [fromAddress] = useState(() =>
    addressed ? readListAddress(window.location.search, allFields) : {},
  );
  const [search, setSearch] = useState(fromAddress.q ?? "");
  const [query, setQuery] = useState(fromAddress.q ?? "");
  // #523 — `?new=1` arrives with the form open: the sun view's "New record"
  // is a link, and a link has to work in a new tab too.
  const [adding, setAdding] = useState(
    () => addressed && new URLSearchParams(window.location.search).get("new") === "1",
  );
  // Once the form closes, saved or not, the address stops asking for it, or a
  // reload or a copied link would open it again.
  useEffect(() => {
    if (adding || !addressed) return;
    const params = new URLSearchParams(window.location.search);
    if (!params.has("new")) return;
    params.delete("new");
    const rest = params.toString();
    window.history.replaceState(
      window.history.state,
      "",
      window.location.pathname + (rest ? `?${rest}` : "") + window.location.hash,
    );
  }, [adding, addressed]);
  // Who a "whoever makes the record" default names (NewEntryForm).
  const session = useSession();
  const [editingId, setEditingId] = useState<string | null>(null);
  /** B15 accordion inline form: which row has the full form unfolded below it. */
  const [expandedId, setExpandedId] = useState<string | null>(null);
  // The selection is the host's when it offers one, and ours otherwise — the
  // fallback is what keeps a sub-table's ticks its own. `useState` still runs
  // in the hosted case (rules of hooks); its value is simply never read.
  const [ownSelected, setOwnSelected] = useState<string[]>([]);
  const selected = hostSelected ?? ownSelected;
  const setSelected = onSelectedChange ?? setOwnSelected;
  // Legacy `event_toggleFilterInSelected`: collapse the table to only the
  // ticked rows. Guarded by `selected.length > 0` rather than resetting the
  // flag everywhere the selection can empty out (a bulk action finishing, the
  // last row unticked) — an empty `ids` filter would show zero rows instead
  // of falling back to the normal view, which is the wrong failure mode here.
  const [filterToSelection, setFilterToSelection] = useState(false);
  const selectionIds = filterToSelection && selected.length > 0 ? selected : undefined;
  const [groupBy, setGroupBy] = useState(fromAddress.group ?? initialView?.groupBy ?? "");
  // Client-side view controls (legacy dataSort / dataColumns / dataPaginate):
  // multi-field sort, hidden columns, page size. Seeded from a loaded
  // perspective's saved view state when present.
  // B15 — helper fields are not columns, are not offered in the column picker,
  // and are not sortable: they are the working parts of a calculation, not
  // something to read. Filtered once here so everything below — including the
  // accordion form and the inline editor — agrees without each remembering.
  const fields = allFields.filter((field) => !isHelperField(field.config));
  const [sort, setSort] = useState<{ fieldId: string; dir: 1 | -1 }[]>(
    fromAddress.sort ?? initialView?.sort ?? [],
  );
  const [hidden, setHidden] = useState<string[]>(initialView?.hidden ?? []);
  const [metaCols, setMetaCols] = useState<string[]>(initialView?.metaCols ?? []);
  const [compact, setCompact] = useState(initialView?.compact === true);
  const [pageSizeOverride, setPageSizeOverride] = useState<number | undefined>(
    fromAddress.size ?? initialView?.pageSize,
  );
  const visibleFields = fields.filter((field) => !hidden.includes(field.id));
  const shownMeta = META_COLUMNS.filter((meta) => metaCols.includes(meta.key));
  const formatMetaDate = useFormatDate();
  const metaZone = useDisplayZone();
  // The zone a grouped date & time is read in: the field's pin, else the
  // table's display zone, as its cells read it (#399).
  const groupField = fields.find((field) => field.id === groupBy);
  const groupZone = useFieldZone(groupField?.config ?? {});
  const toggleMeta = (key: string) =>
    setMetaCols((previous) =>
      previous.includes(key) ? previous.filter((k) => k !== key) : [...previous, key],
    );

  /** Add/replace/remove a field in the multi-field sort. */
  const setFieldSort = (fieldId: string, dir: 1 | -1 | null) =>
    setSort((previous) => {
      if (!dir) return previous.filter((entry) => entry.fieldId !== fieldId);
      const index = previous.findIndex((entry) => entry.fieldId === fieldId);
      // Flipping direction updates in place — keep its multi-sort priority
      // rather than demoting it to last (remove-and-append changed which field
      // sorts first).
      if (index === -1) return [...previous, { fieldId, dir }];
      const next = [...previous];
      next[index] = { fieldId, dir };
      return next;
    });

  const pageSize = pageSizeOverride ?? ((table.config?.pageSize as number | undefined) || 50);
  const [page, setPage] = useState((fromAddress.page ?? 1) - 1);

  // B15 (legacy per-type display-option sweep): chrome a maker can turn off
  // per table. Each is a config-only read — no server enforcement, exactly
  // like legacy's own tooltip on this family ("hides the button; does not
  // prevent a determined user").
  const chrome = table.config as Record<string, unknown> | undefined;
  const noBulk = Boolean(chrome?.noBulk);
  const noSearch = Boolean(chrome?.noSearch);
  const noColSelect = Boolean(chrome?.noColSelect);
  const noPageSize = Boolean(chrome?.noPageSize);
  const noRsltCount = Boolean(chrome?.noRsltCount);

  // B15 popup record editor (legacy openScreen/popMode). Only top-level
  // tables open a popup — a sub-table nested inside an EntryDetail (this
  // component rendered with a `parentId`) always falls back to plain
  // navigation, to sidestep popup-in-popup entirely.
  const popupCapable = !parentId;
  const openScreen = chrome?.openScreen as string | undefined; // undefined "extensible" | "popup" | "full"
  const popMode = chrome?.popMode as string | undefined; // undefined "combined" | "view" | "edit"
  const [popup, setPopup] = useState<{ entryId: string; mode: "view" | "edit" } | null>(() => {
    if (!popupCapable) return null;
    const params = new URLSearchParams(window.location.search);
    const id = params.get("entry");
    return id ? { entryId: id, mode: params.get("mode") === "edit" ? "edit" : "view" } : null;
  });
  useEffect(() => {
    if (!popupCapable) return;
    const onPopState = () => {
      const params = new URLSearchParams(window.location.search);
      const id = params.get("entry");
      setPopup(id ? { entryId: id, mode: params.get("mode") === "edit" ? "edit" : "view" } : null);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [popupCapable]);
  // Mirrors legacy's Router.setQueryParam: mutating the query string (not a
  // real route change) keeps this table mounted underneath the popup, so its
  // filter/sort/search/scroll state survives — that's the whole point.
  const openPopup = (entryId: string, mode: "view" | "edit") => {
    const url = new URL(window.location.href);
    url.searchParams.set("entry", entryId);
    url.searchParams.set("mode", mode);
    window.history.pushState(null, "", url);
    setPopup({ entryId, mode });
  };
  const closePopup = () => window.history.back();
  /** Open a record the way this table opens records: its page, or the popup. */
  const openRecord = (entryId: string) => {
    if (!popupCapable || openScreen === "full") {
      void navigate({
        to: "/w/$workspaceId/a/$appId/t/$typeId/e/$entryId",
        params: { workspaceId, appId, typeId: table.id, entryId },
      });
    } else {
      openPopup(entryId, popMode === "edit" ? "edit" : "view");
    }
  };
  const navigatePopup = (entryId: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set("entry", entryId);
    window.history.replaceState(null, "", url);
    setPopup((previous) => (previous ? { ...previous, entryId } : previous));
  };

  // Report the view state up so "Save as perspective" can persist sort / hidden
  // columns / group / page size (they live here, not in EntriesArea).
  // The stringified deps are deliberate: sort/hidden/metaCols are new array
  // identities every render, so depending on them directly would report the
  // view on every render. Comparing serialised contents fires on real changes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: deps compared by value, see above
  useEffect(() => {
    onViewChange?.({
      sort,
      hidden,
      metaCols,
      groupBy,
      pageSize: pageSizeOverride,
      ...(compact ? { compact } : {}),
    });
  }, [
    onViewChange,
    JSON.stringify(sort),
    JSON.stringify(hidden),
    JSON.stringify(metaCols),
    groupBy,
    pageSizeOverride,
    compact,
  ]);
  const treeKey = JSON.stringify(filterTree ?? null);
  const hasTree = Boolean(filterTree && filterTree.conditions.length > 0);
  // Reset to the first page whenever the query shape changes.
  //
  // "Changes", compared against the last shape seen, rather than "whenever
  // this effect runs": an effect also runs when the table mounts, and since
  // B83 the table can mount already on page three because the address says
  // so. The unconditional version sent every such link to page one.
  const shape = JSON.stringify([query, filters, filterMatch, treeKey, sort, pageSize]);
  const lastShape = useRef(shape);
  useEffect(() => {
    if (lastShape.current === shape) return;
    lastShape.current = shape;
    setPage(0);
  }, [shape]);

  // B83 — the address follows the list. Replaced, not pushed: Back should
  // leave the list, not replay every sort somebody tried on the way.
  // `initialView` is the perspective's own sort, grouping and page size, and
  // only what differs from it is written (see listAddress.ts).
  // biome-ignore lint/correctness/useExhaustiveDependencies: `sort` and the baseline are compared by value through `shape` and the stringified view, not by identity
  useEffect(() => {
    if (!addressed) return;
    const next = writeListAddress(
      window.location.search,
      { q: query, sort, group: groupBy, page: page + 1, size: pageSizeOverride },
      {
        sort: initialView?.sort ?? [],
        group: initialView?.groupBy ?? "",
        size: initialView?.pageSize,
      },
      allFields,
    );
    if (next === window.location.search) return;
    window.history.replaceState(
      window.history.state,
      "",
      window.location.pathname + next + window.location.hash,
    );
  }, [addressed, shape, groupBy, page, pageSizeOverride, JSON.stringify(initialView ?? null)]);
  const offset = page * pageSize;
  // Group-by must order on the server too, else a group's rows scatter across
  // pages (client-side grouping only reorders the loaded page). Sort by the
  // group field first, then the user's own sort keys.
  const effectiveSort = groupBy
    ? [{ fieldId: groupBy, dir: 1 as const }, ...sort.filter((key) => key.fieldId !== groupBy)]
    : sort;
  const resolved = useQuery({
    queryKey: [
      "entries",
      workspaceId,
      appId,
      table.id,
      query,
      JSON.stringify(filters),
      filterMatch,
      treeKey,
      JSON.stringify(effectiveSort),
      pageSize,
      offset,
      parentId,
      (selectionIds ?? issueIds)?.join(",") ?? "",
      // The zone the rows are filtered in: switching it is a new question,
      // so it is part of the key and re-asks on its own (#398).
      metaZone,
    ],
    queryFn: () =>
      inZone(metaZone, () =>
        api.entriesResolved(
          workspaceId,
          appId,
          table.id,
          query || undefined,
          filters,
          parentId,
          pageSize,
          filterMatch,
          effectiveSort,
          offset,
          filterTree,
          // An explicit "show only selected" (legacy filter-to-selection)
          // takes precedence over the M62 P2 issue filter — both narrow to an
          // id list, and only one can be showing at a time.
          { ids: selectionIds ?? issueIds },
        ),
      ),
  });
  const pageRows = resolved.data?.entries ?? [];
  const total = resolved.data?.total ?? pageRows.length;
  const totalIsExact = resolved.data?.totalIsExact ?? true;
  const filtered = filters.length > 0 || hasTree || query.length > 0;
  const entries = { data: pageRows };
  const cellContext = buildCellContext(resolved.data?.refs, resolved.data?.users);

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["entries", workspaceId, appId, table.id] });

  const inputContext: FieldInputContext = buildInputContext(
    workspaceId,
    appId,
    table.id,
    resolved.data?.refs,
  );

  /**
   * B77 — with no connection this is a *capture* rather than a save.
   *
   * The branch is inside the mutation rather than at the button, so every way
   * of adding a row through this table goes the same way, and the form keeps
   * its pending and error handling unchanged. Nothing is validated here: the
   * server stays the only authority, and the record joins the queue the
   * records area shows above this table.
   *
   * Creation only. An edit sends the subset of fields this session touched,
   * which is what lets two people edit one record at once (B44); a queued edit
   * replayed later would carry a snapshot of values that have since moved on.
   */
  const captures = useCaptureApi();
  const online = useOnlineStatus();
  const create = useMutation({
    // B68 found that React Query *pauses* a mutation when the browser reports
    // itself offline: `mutationFn` is never called, which is why pressing Save
    // used to do nothing observable. That default is right for a write that
    // must reach the server, and wrong here — the whole point is that this
    // function knows what to do without one. `always` is what lets it run.
    networkMode: "always",
    mutationFn: async (data: Record<string, unknown>) => {
      if (!online && captures?.available) {
        await captures.capture({ workspaceId, appId, typeId: table.id, data });
        return null;
      }
      return api.createEntry(workspaceId, appId, { typeId: table.id, parentId, data });
    },
    onSuccess: () => {
      setAdding(false);
      void invalidate();
    },
  });

  const update = useMutation({
    mutationFn: ({ entryId, data }: { entryId: string; data: Record<string, unknown> }) =>
      api.updateEntry(workspaceId, appId, table.id, entryId, data),
    onSuccess: () => {
      setEditingId(null);
      void invalidate();
    },
  });

  const remove = useMutation({
    mutationFn: (entryId: string) => api.deleteEntry(workspaceId, appId, table.id, entryId),
    onSuccess: () => void invalidate(),
  });

  // B18 P2 (select-all-matching): when the whole page is selected but more
  // rows match the filter, offer widening the selection to every matching id.
  // Must be declared before the early return to satisfy the Rules of Hooks.
  const selectedSet = new Set(selected);
  const wholePageSelected = pageRows.length > 0 && pageRows.every((row) => selectedSet.has(row.id));
  const selectAllMatching = useMutation({
    mutationFn: () =>
      // The same rows the page shows, so the same zone they were filtered in.
      inZone(metaZone, () =>
        api.entryIds(
          workspaceId,
          appId,
          table.id,
          query || undefined,
          filters,
          parentId,
          filterMatch,
          filterTree,
        ),
      ),
    onSuccess: ({ ids }) => setSelected(ids),
  });

  if (fields.length === 0) {
    // Pre-launch sweep: this used to read "Add a field above to start
    // entering data." and point at nothing a newcomer could find — the only
    // way to add a field is the 🛠 button, which is an unlabelled emoji at
    // the far right of the toolbar with its meaning in a `title`. A table
    // with no fields is the first screen everybody meets after making one,
    // and it was a dead end. The affordance belongs in the empty state, where
    // the reader already is.
    return (
      <div className="flex flex-col items-start gap-2">
        <p className="text-sm text-gray-500">{t("data.noFieldsYet")}</p>
        {onEditSchema ? (
          <button
            type="button"
            className="rounded-lg border px-3 py-1.5 text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
            onClick={onEditSchema}
            data-testid="empty-table-add-field"
          >
            🛠 {t("data.addFirstField")}
          </button>
        ) : (
          <p className="text-sm text-gray-500 dark:text-gray-400">{t("data.needsSchemaAccess")}</p>
        )}
      </div>
    );
  }

  // Group-by (client-side over the loaded page): a key per row to sort and
  // group on, and the heading a person reads above each group; then a stable
  // sort so rows of the same group are contiguous.
  const groupOf = (entry: Entry): { key: string; heading: string } => {
    const raw = entry.data[groupBy];
    if (raw == null || raw === "") return { key: "—", heading: "—" };
    // A date, a date & time or a period groups by its day (#399). The key is
    // the ISO day, so the groups come out in date order; the heading is that
    // day as the cells format dates. Noon UTC, formatted in UTC, is the day
    // itself in every locale and on every side of the date line.
    const day = groupField ? dayGroupOf(groupField.kind, raw, groupZone) : null;
    if (day)
      return {
        key: day,
        heading: formatMetaDate(new Date(`${day}T12:00:00Z`), { timeZone: "UTC" }),
      };
    // Resolve relation/user references to their labels when available.
    const labelOf = (v: unknown): string =>
      resolved.data?.refs?.[String(v)] ?? resolved.data?.users?.[String(v)] ?? String(v);
    const label = Array.isArray(raw) ? raw.map(labelOf).join(", ") || "—" : labelOf(raw);
    return { key: label, heading: label };
  };
  // Rows arrive pre-sorted from the server (see the `sort` query param). Group
  // is applied client-side over the page — a stable sort keeps the server order.
  /**
   * The record's full form, unfolded in place — between two rows of the
   * table, or inside a card on a phone. One definition because it is one
   * thing: the same fields, the same autosave (B82), the same field locks.
   */
  const unfoldedForm = (entry: Entry) => (
    <EntryFormPanel
      fields={fields}
      initial={entry.data}
      pending={update.isPending}
      paused={update.isPaused}
      error={update.error}
      onSave={(data) =>
        update.mutate({ entryId: entry.id, data }, { onSuccess: () => setExpandedId(null) })
      }
      // B82 — the same record, the same form, the same rule as the record's
      // own page: it saves as it is edited.
      onAutosave={async (data) => {
        await api.updateEntry(workspaceId, appId, table.id, entry.id, data);
        // With the server's announcement of it, not before it.
        invalidateSoon(queryClient, ["entries", workspaceId, appId, table.id]);
      }}
      onCancel={() => setExpandedId(null)}
      context={inputContext}
      lockScope={{ workspaceId, appId, typeId: table.id, entryId: entry.id }}
    />
  );
  const orderedEntries = [...(entries.data ?? [])];
  if (groupBy) orderedEntries.sort((a, b) => groupOf(a).key.localeCompare(groupOf(b).key));
  const colSpan = visibleFields.length + shownMeta.length + (noBulk ? 1 : 2);
  // Entry ids that start a new group → the header label to show above them.
  const groupHeaders: Record<string, string> = {};
  if (groupBy) {
    let last: string | null = null;
    for (const entry of orderedEntries) {
      const { key, heading } = groupOf(entry);
      if (key !== last) {
        groupHeaders[entry.id] = heading;
        last = key;
      }
    }
  }

  return (
    <div>
      {!noBulk && selected.length > 0 && (
        <BulkBar
          workspaceId={workspaceId}
          appId={appId}
          tableId={table.id}
          fields={fields}
          selected={selected}
          rows={(resolved.data?.entries ?? []).filter((entry) => selected.includes(entry.id))}
          onDone={() => {
            setSelected([]);
            setFilterToSelection(false);
          }}
          inputContext={inputContext}
          filterToSelection={filterToSelection}
          onToggleFilterToSelection={() => setFilterToSelection((previous) => !previous)}
        />
      )}
      {!noBulk && wholePageSelected && selected.length < total && (
        <p className="mb-3 rounded-lg border border-indigo-200 bg-indigo-50/50 px-3 py-1.5 text-sm">
          {selected.length === 1
            ? t("data.rowOnPageSelected")
            : t("data.rowsOnPageSelected", { count: String(selected.length) })}{" "}
          <button
            className="font-medium text-indigo-700 hover:underline"
            type="button"
            disabled={selectAllMatching.isPending}
            onClick={() => selectAllMatching.mutate()}
          >
            {total === 1
              ? t("data.selectAllMatchingOne")
              : t("data.selectAllMatching", { total: total.toLocaleString() })}
          </button>
          {total > 2000 && (
            <span className="text-gray-500">
              {" "}
              {t("data.selectAllCapped", { cap: (2000).toLocaleString() })}
            </span>
          )}
          {selectAllMatching.isError && (
            <span className="ml-2 text-red-600">{selectAllMatching.error.message}</span>
          )}
        </p>
      )}
      {/* Wraps, because on a phone this row is the whole screen and then
        some: search, its button, the code lookup, grouping, the column menu
        and the page size laid out in one line come to about 850px, which used
        to drag the DOCUMENT to 850px — every other element then sat in a
        390px column beside 460px of nothing, and "New entry" was off-screen
        to the right. Found by the 2026-08-14 phone walk. */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <form
          className="flex min-w-0 flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            setQuery(search.trim());
          }}
        >
          {!noSearch && (
            <>
              <input
                className="w-40 min-w-0 flex-1 rounded-lg border px-3 py-1.5 sm:w-auto sm:flex-none"
                placeholder={t("data.searchPlaceholder")}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <button className="rounded-lg border px-3 py-1.5 text-sm" type="submit">
                {t("data.search")}
              </button>
            </>
          )}
          <CodeLookup
            workspaceId={workspaceId}
            appId={appId}
            typeId={table.id}
            fields={allFields}
          />
          {/* How the list is drawn — grouping, page size, which columns — in
              one menu. They were three controls in the toolbar's first row,
              beside the search they are used a hundredth as often as, and on
              a phone they took two rows of the screen to themselves. The
              label says when something here is not at its default, so a
              grouped list or a hidden column is not a mystery. */}
          {
            <Dropdown
              label={
                <span title={t("data.display")} data-testid="display-menu">
                  ▦ {t("data.display")}
                  {groupBy ? ` · ${fields.find((field) => field.id === groupBy)?.name ?? ""}` : ""}
                  {hidden.length > 0
                    ? ` · ${t("data.columnsHidden", { count: String(hidden.length) })}`
                    : ""}
                </span>
              }
            >
              {/* Stop propagation so ticking a box doesn't close the menu. */}
              {/* biome-ignore lint/a11y/noStaticElementInteractions: not a control of its own — only stops the menu's own click-to-close from firing */}
              {/* biome-ignore lint/a11y/useKeyWithClickEvents: see above */}
              <div className="min-w-56" onClick={(event) => event.stopPropagation()}>
                <div className="flex flex-col gap-2 px-2 py-1">
                  <select
                    className="w-full rounded-lg border px-2 py-1.5 text-sm text-gray-600"
                    title={t("data.groupBy")}
                    value={groupBy}
                    onChange={(event) => setGroupBy(event.target.value)}
                  >
                    <option value="">{t("data.groupNone")}</option>
                    {fields.map((field) => (
                      <option key={field.id} value={field.id}>
                        {t("data.groupByField", { name: field.name })}
                      </option>
                    ))}
                  </select>
                  {!noPageSize && (
                    <label
                      className="flex items-center gap-1 text-sm text-gray-500"
                      title={t("data.rowsPerPage")}
                    >
                      {t("data.showRows")}
                      <select
                        className="rounded-lg border px-2 py-1.5 text-sm"
                        value={pageSize}
                        onChange={(event) => setPageSizeOverride(Number(event.target.value))}
                      >
                        {[10, 25, 50, 100, 150].map((size) => (
                          <option key={size} value={size}>
                            {size}
                          </option>
                        ))}
                      </select>
                      {t("data.perPage")}
                    </label>
                  )}
                  <label className="flex items-center gap-2 text-gray-500 text-sm">
                    <input
                      type="checkbox"
                      checked={compact}
                      onChange={(event) => setCompact(event.target.checked)}
                    />
                    {t("data.compact")}
                  </label>
                </div>
                {!noColSelect && (
                  <>
                    <hr className="my-1 border-gray-100 dark:border-gray-800" />
                    <div className="flex items-center justify-between px-2 py-1">
                      <span
                        className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400"
                        title={t("data.toggleColumns")}
                      >
                        {t("data.columnsData")}
                      </span>
                      <span className="flex gap-2 text-xs">
                        <button
                          type="button"
                          className="text-blue-600 hover:underline"
                          onClick={() => setHidden([])}
                        >
                          {t("data.columnsAll")}
                        </button>
                        <button
                          type="button"
                          className="text-blue-600 hover:underline"
                          onClick={() => setHidden(fields.map((field) => field.id))}
                        >
                          {t("data.columnsNone")}
                        </button>
                      </span>
                    </div>
                    {fields.map((field) => (
                      <label key={field.id} className={dropdownItem}>
                        <input
                          type="checkbox"
                          checked={!hidden.includes(field.id)}
                          onChange={() =>
                            setHidden((previous) =>
                              previous.includes(field.id)
                                ? previous.filter((id) => id !== field.id)
                                : [...previous, field.id],
                            )
                          }
                        />
                        <span className="truncate">{field.name}</span>
                      </label>
                    ))}
                    <hr className="my-1 border-gray-100 dark:border-gray-800" />
                    <div className="flex items-center justify-between px-2 py-1">
                      <span className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                        {t("data.columnsMetadata")}
                      </span>
                      <span className="flex gap-2 text-xs">
                        <button
                          type="button"
                          className="text-blue-600 hover:underline"
                          onClick={() => setMetaCols(META_COLUMNS.map((meta) => meta.key))}
                        >
                          {t("data.columnsAll")}
                        </button>
                        <button
                          type="button"
                          className="text-blue-600 hover:underline"
                          onClick={() => setMetaCols([])}
                        >
                          {t("data.columnsNone")}
                        </button>
                      </span>
                    </div>
                    {META_COLUMNS.map((meta) => (
                      <label key={meta.key} className={dropdownItem}>
                        <input
                          type="checkbox"
                          checked={metaCols.includes(meta.key)}
                          onChange={() => toggleMeta(meta.key)}
                        />
                        <span className="truncate">{t(meta.labelKey)}</span>
                      </label>
                    ))}
                  </>
                )}
              </div>
            </Dropdown>
          }
        </form>
        <button
          className="rounded-lg bg-blue-600 px-4 py-1.5 text-sm text-white"
          type="button"
          onClick={() => {
            create.reset();
            setAdding(true);
          }}
        >
          {t("data.newEntry")}
        </button>
      </div>

      {sort.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-gray-500">{t("data.sortBy")}</span>
          {sort.map((key) => {
            const field = fields.find((candidate) => candidate.id === key.fieldId);
            return (
              <span
                key={key.fieldId}
                className="inline-flex items-center overflow-hidden rounded-full border"
              >
                <button
                  type="button"
                  className="px-2 py-0.5 hover:bg-gray-50 dark:hover:bg-gray-800"
                  title={t("data.sortToggleDirection")}
                  onClick={() => setFieldSort(key.fieldId, key.dir === 1 ? -1 : 1)}
                >
                  {field?.name ?? key.fieldId} {key.dir === 1 ? "↑" : "↓"}
                </button>
                <button
                  type="button"
                  className="border-l px-1.5 py-0.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                  title={t("data.sortRemove")}
                  onClick={() => setFieldSort(key.fieldId, null)}
                >
                  ✕
                </button>
              </span>
            );
          })}
          <select
            className="rounded-lg border px-2 py-0.5 text-gray-500"
            value=""
            title={t("data.sortAdd")}
            onChange={(event) => {
              if (event.target.value) setFieldSort(event.target.value, 1);
            }}
          >
            <option value="">{t("data.sortAddOption")}</option>
            {fields
              .filter((field) => !sort.some((key) => key.fieldId === field.id))
              .map((field) => (
                <option key={field.id} value={field.id}>
                  {field.name}
                </option>
              ))}
          </select>
          {sort.length > 1 && (
            <button
              type="button"
              className="text-gray-500 dark:text-gray-400 hover:underline"
              onClick={() => setSort([])}
            >
              {t("data.sortClearAll")}
            </button>
          )}
        </div>
      )}

      <div className="mb-2">
        <Pagination
          total={total}
          totalIsExact={totalIsExact}
          page={page}
          pageSize={pageSize}
          filtered={filtered}
          loading={resolved.isLoading}
          onPage={setPage}
          noRsltCount={noRsltCount}
        />
      </div>

      {/* A new record is entered in a form, not in a row of the table. The
          row put one input under each column: fine for three fields, and at
          seven it scrolled sideways with no labels in sight, no room for a
          description or a unit, and a text area squeezed to a column's width.
          It was also the only place a record was created this way — every
          other view, the record page and the public forms use this form.
          Editing an existing row in place stays: there the columns are the
          labels, and the point is to change one cell without leaving. */}
      {adding && (
        <NewEntryForm
          userId={session.data?.user?.id ?? null}
          context={inputContext}
          fields={fields}
          pending={create.isPending}
          paused={create.isPaused}
          error={create.error}
          onSave={(data) => create.mutate(data)}
          onCancel={() => setAdding(false)}
        />
      )}
      {wide ? (
        <div className="overflow-x-auto rounded-lg border">
          <table className={`w-full text-sm ${compact ? "compact-rows" : ""}`}>
            <thead className="bg-gray-50 text-left">
              <tr>
                {!noBulk && (
                  <th className="w-8 px-3 py-2">
                    <input
                      type="checkbox"
                      // A checkbox in a bare header cell has nothing to read out:
                      // an accessible name is the whole of what a screen reader
                      // has to go on, and there is no visible label to reuse.
                      aria-label={t("data.selectAllRows")}
                      checked={wholePageSelected}
                      onChange={(event) =>
                        setSelected(
                          event.target.checked ? (entries.data ?? []).map((e) => e.id) : [],
                        )
                      }
                    />
                  </th>
                )}
                {visibleFields.map((field) => (
                  <th key={field.id} className="px-3 py-2">
                    <ColumnMenu
                      field={field}
                      sortDir={sort.find((entry) => entry.fieldId === field.id)?.dir ?? null}
                      grouped={groupBy === field.id}
                      onSort={(dir) => setFieldSort(field.id, dir)}
                      onGroup={(on) => setGroupBy(on ? field.id : "")}
                      onHide={() => setHidden((previous) => [...previous, field.id])}
                      onEdit={onEditSchema}
                    />
                  </th>
                ))}
                {shownMeta.map((meta) => (
                  <th
                    key={meta.key}
                    className="px-3 py-2 font-medium text-gray-500 dark:text-gray-400"
                    title={t("data.systemColumn")}
                  >
                    {t(meta.labelKey)}
                  </th>
                ))}
                {/* B76 — a header a screen reader reads and nobody else sees.
                  Every other column announces its name when a cell in it is
                  reached; this one announced nothing, which is what axe's
                  `empty-table-header` was reporting. B75 baselined it saying
                  the codebase had no visually-hidden idiom — it has had
                  Tailwind's `sr-only` all along, and two screens already use
                  it.

                  `relative` is load-bearing and cost a gate run to find.
                  `sr-only` is `position: absolute`, so with no positioned
                  ancestor its containing block is the initial one — and its
                  scroll overflow then lands on the *document* rather than
                  inside this table's `overflow-x-auto`. The page grew to the
                  table's full width and `mobile-fit.spec.ts` failed with the
                  html element 14px past a 390px phone. Clipped and
                  one-pixel-wide is not the same as out of the layout. */}
                <th className="relative w-40 px-3 py-2">
                  <span className="sr-only">{t("data.rowActionsColumn")}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {orderedEntries.map((entry: Entry) => (
                <Fragment key={entry.id}>
                  {groupHeaders[entry.id] !== undefined && (
                    <tr className="bg-gray-100 dark:bg-gray-800">
                      <td
                        className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500"
                        colSpan={colSpan}
                      >
                        {groupHeaders[entry.id]}
                      </td>
                    </tr>
                  )}
                  {editingId === entry.id ? (
                    <EntryEditorRow
                      context={inputContext}
                      fields={fields}
                      initial={entry.data}
                      pending={update.isPending}
                      paused={update.isPaused}
                      error={update.error}
                      onSave={(data) => update.mutate({ entryId: entry.id, data })}
                      onCancel={() => setEditingId(null)}
                      lockScope={{ workspaceId, appId, typeId: table.id, entryId: entry.id }}
                      trailingEmptyCols={shownMeta.length}
                      leadingCheckboxCol={!noBulk}
                    />
                  ) : (
                    <tr className="hover:bg-gray-50">
                      {!noBulk && (
                        <td className="px-3 py-2">
                          <input
                            type="checkbox"
                            aria-label={t("data.selectRow")}
                            checked={selected.includes(entry.id)}
                            onChange={(event) =>
                              setSelected((previous) =>
                                toggleSelected(previous, entry.id, event.target.checked),
                              )
                            }
                          />
                        </td>
                      )}
                      {visibleFields.map((field, column) => (
                        <td key={field.id} className="px-3 py-2">
                          {column === 0 && field.kind === "text" && !inlineEditable(field) ? (
                            // The first column is what a record is called, and a
                            // name is what people press to open the thing. On a
                            // phone it is also the only way that is on screen:
                            // the actions are a table's width to the right.
                            // Plain text only — a cell that draws its own links
                            // (a URL, a related record) must not be put inside
                            // another one.
                            <button
                              type="button"
                              className="text-left font-medium hover:underline"
                              data-testid="open-record"
                              onClick={() => openRecord(entry.id)}
                            >
                              <FieldCell
                                field={field}
                                value={entry.data[field.id]}
                                context={cellContext}
                              />
                            </button>
                          ) : inlineEditable(field) ? (
                            <InlineCell
                              field={field}
                              value={entry.data[field.id]}
                              cellContext={cellContext}
                              inputContext={inputContext}
                              lockScope={{
                                workspaceId,
                                appId,
                                typeId: table.id,
                                entryId: entry.id,
                              }}
                              onSave={(value) =>
                                update.mutate({ entryId: entry.id, data: { [field.id]: value } })
                              }
                            />
                          ) : (
                            <FieldCell
                              field={field}
                              value={entry.data[field.id]}
                              context={cellContext}
                            />
                          )}
                        </td>
                      ))}
                      {shownMeta.map((meta) => (
                        <td
                          key={meta.key}
                          className="whitespace-nowrap px-3 py-2 text-xs text-gray-500 dark:text-gray-400"
                        >
                          {meta.render(entry, formatMetaDate, metaZone)}
                        </td>
                      ))}
                      <td className="whitespace-nowrap px-3 py-2 text-right">
                        {/* B15 popup record editor: openScreen="full" keeps the
                          plain navigation link; otherwise "Open" opens a
                          popup over this table instead — the filter/sort/
                          search/scroll state here never unmounts. */}
                        {!popupCapable || openScreen === "full" ? (
                          <Link
                            className="mr-3 text-sm text-blue-600 hover:underline"
                            to="/w/$workspaceId/a/$appId/t/$typeId/e/$entryId"
                            params={{ workspaceId, appId, typeId: table.id, entryId: entry.id }}
                          >
                            {t("data.openRecord")}
                          </Link>
                        ) : popMode === "edit" ? (
                          <button
                            className="mr-3 text-sm text-blue-600 hover:underline"
                            type="button"
                            onClick={() => openPopup(entry.id, "edit")}
                          >
                            {t("data.openRecord")}
                          </button>
                        ) : popMode === "view" ? (
                          <button
                            className="mr-3 text-sm text-blue-600 hover:underline"
                            type="button"
                            onClick={() => openPopup(entry.id, "view")}
                          >
                            {t("data.openRecord")}
                          </button>
                        ) : (
                          // legacy popMode "combined" split button, as two
                          // plain controls rather than click-position math.
                          <>
                            <button
                              className="mr-2 text-sm text-blue-600 hover:underline"
                              type="button"
                              onClick={() => openPopup(entry.id, "view")}
                            >
                              {t("data.viewRecord")}
                            </button>
                            <button
                              className="mr-3 text-sm text-blue-600 hover:underline"
                              type="button"
                              onClick={() => openPopup(entry.id, "edit")}
                            >
                              {t("data.editRecord")}
                            </button>
                          </>
                        )}
                        {/* The rest of what can be done to a row, behind one
                          button. A row used to carry five links — View, Edit,
                          Quick edit, Form, Delete — which is four ways to
                          change a record and one to destroy it, repeated down
                          the whole screen, with Delete one slip of the
                          pointer from Form and asking nothing. */}
                        <FloatingMenu
                          label="⋯"
                          ariaLabel={t("data.moreActions")}
                          testId="row-menu"
                          className="rounded px-2 text-base leading-none text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
                        >
                          <button
                            className={dropdownItem}
                            type="button"
                            role="menuitem"
                            title={t("data.editRowInPlace")}
                            onClick={() => {
                              update.reset();
                              setEditingId(entry.id);
                            }}
                          >
                            {t("data.quickEdit")}
                          </button>
                          <button
                            className={dropdownItem}
                            type="button"
                            role="menuitem"
                            title={t("data.formAccordionTitle")}
                            onClick={() => {
                              update.reset();
                              setExpandedId((previous) =>
                                previous === entry.id ? null : entry.id,
                              );
                            }}
                          >
                            {expandedId === entry.id ? "▴" : "▾"} {t("data.formAccordion")}
                          </button>
                          <button
                            className={`${dropdownItem} text-red-600 dark:text-red-400`}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              // It asked nothing before, on a button that sat in
                              // every row. A record is not a draft.
                              if (window.confirm(t("data.confirmDeleteRecord"))) {
                                remove.mutate(entry.id);
                              }
                            }}
                          >
                            {t("data.deleteRecord")}
                          </button>
                        </FloatingMenu>
                      </td>
                    </tr>
                  )}
                  {/* The accordion inline form: the record's FULL form (every
                    field, not just visible columns) unfolding between rows —
                    in-context editing without the popup or a navigation. */}
                  {expandedId === entry.id && (
                    <tr className="bg-indigo-50/30 dark:bg-indigo-950/20">
                      <td colSpan={colSpan} className="px-4 py-3">
                        {unfoldedForm(entry)}
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
              {entries.data?.length === 0 && !adding && (
                <tr>
                  <td className="px-3 py-4 text-gray-500 dark:text-gray-400" colSpan={colSpan}>
                    {query ? t("data.noResultsFor", { query }) : t("data.noEntriesYet")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        /* B85 — on a phone a record is a card, not a row.
           A table that scrolls sideways shows two and a half columns of every
           record and puts what can be done with it a screen's width to the
           right. A card shows one record whole: what it is called, then its
           first few fields by name, and one menu.

           Only one of the two is rendered (`useMediaQuery`), never both with
           one hidden — that would put every record on the page twice.

           What a card leaves out, on purpose: sorting from a column header
           (there are no headers; the Display menu and a saved view still
           sort) and editing a row in place (there is no row; Form unfolds the
           whole record instead, which is the better editor at this width). */
        <ul className="flex flex-col gap-2" data-testid="record-cards">
          {orderedEntries.map((entry: Entry) => {
            const [titleField, ...otherFields] = visibleFields;
            const shown = otherFields
              .filter((field) => {
                const value = entry.data[field.id];
                return value !== undefined && value !== null && value !== "";
              })
              .slice(0, CARD_FIELDS);
            return (
              <Fragment key={entry.id}>
                {groupHeaders[entry.id] !== undefined && (
                  <li className="mt-2 px-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
                    {groupHeaders[entry.id]}
                  </li>
                )}
                <li className="rounded-lg border p-3" data-testid="record-card">
                  <div className="flex items-start gap-2">
                    {!noBulk && (
                      <input
                        type="checkbox"
                        className="mt-1"
                        aria-label={t("data.selectRow")}
                        checked={selected.includes(entry.id)}
                        onChange={(event) =>
                          setSelected((previous) =>
                            toggleSelected(previous, entry.id, event.target.checked),
                          )
                        }
                      />
                    )}
                    {/* The whole heading opens the record: on a touch screen
                        the target should be the thing, not a word beside it. */}
                    <button
                      type="button"
                      className="min-w-0 flex-1 break-words text-left font-medium"
                      data-testid="open-record"
                      onClick={() => openRecord(entry.id)}
                    >
                      {titleField ? (
                        <FieldCell
                          field={titleField}
                          value={entry.data[titleField.id]}
                          context={cellContext}
                        />
                      ) : (
                        t("data.openRecord")
                      )}
                    </button>
                    <FloatingMenu
                      label="⋯"
                      ariaLabel={t("data.moreActions")}
                      testId="row-menu"
                      className="rounded px-2 text-base leading-none text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
                    >
                      <button
                        className={dropdownItem}
                        type="button"
                        role="menuitem"
                        title={t("data.formAccordionTitle")}
                        onClick={() => {
                          update.reset();
                          setExpandedId((previous) => (previous === entry.id ? null : entry.id));
                        }}
                      >
                        {expandedId === entry.id ? "▴" : "▾"} {t("data.formAccordion")}
                      </button>
                      <button
                        className={`${dropdownItem} text-red-600 dark:text-red-400`}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          if (window.confirm(t("data.confirmDeleteRecord"))) {
                            remove.mutate(entry.id);
                          }
                        }}
                      >
                        {t("data.deleteRecord")}
                      </button>
                    </FloatingMenu>
                  </div>
                  {shown.length > 0 && (
                    <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
                      {shown.map((field) => (
                        <Fragment key={field.id}>
                          <dt className="text-gray-500 dark:text-gray-400">
                            {field.name}
                            {fieldText(field.config).unit && ` (${fieldText(field.config).unit})`}
                          </dt>
                          <dd className="min-w-0 break-words">
                            <FieldCell
                              field={field}
                              value={entry.data[field.id]}
                              context={cellContext}
                            />
                          </dd>
                        </Fragment>
                      ))}
                    </dl>
                  )}
                  {expandedId === entry.id && <div className="mt-3">{unfoldedForm(entry)}</div>}
                </li>
              </Fragment>
            );
          })}
          {entries.data?.length === 0 && !adding && (
            <li className="rounded-lg border px-3 py-4 text-gray-500 dark:text-gray-400">
              {query ? t("data.noResultsFor", { query }) : t("data.noEntriesYet")}
            </li>
          )}
        </ul>
      )}

      {total > pageSize && (
        <div className="mt-3">
          <Pagination
            total={total}
            totalIsExact={totalIsExact}
            page={page}
            pageSize={pageSize}
            filtered={filtered}
            loading={resolved.isLoading}
            onPage={setPage}
            noRsltCount={noRsltCount}
          />
        </div>
      )}

      {popupCapable && popup && openScreen !== "full" && (
        <EntryPopup
          workspaceId={workspaceId}
          appId={appId}
          table={table}
          entryId={popup.entryId}
          mode={popup.mode}
          onClose={closePopup}
          onNavigate={navigatePopup}
        />
      )}
    </div>
  );
}
