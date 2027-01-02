import { type FieldInputContext, HelpTip, isHelperField } from "@simitless/plugin-sdk/client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ApiError, type TypeNode } from "../api";
import { authClient } from "../auth-client";
import { FORM_GRID, formTabs, tabNamed, tabSlugs } from "../fieldLayout";
import { draftValueErrors, type LocalFieldError, missingRequired } from "../fieldValidation";
import { useT } from "../i18n";
import { clientRegistry } from "../plugins";
import { useSaveError } from "../saveError";
import { useOnlineStatus } from "../useOnlineStatus";
import { colorForUser } from "../userColor";
import { useEntryFieldLocks } from "../useEntryFieldLocks";
import { ExternalWidgetFrame, useExternalWidgets } from "./ExternalFieldWidget";
import FieldFrame from "./FieldFrame";
import LockableField from "./LockableField";
import TabStrip, { panelId, tabId } from "./TabStrip";
import { sameStored } from "../sameStored";

/** 64-bit-ish hex digest of a string (two independent 32-bit hashes). */
function hash64(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x1000193;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ c, 0x01000197);
  }
  return (h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0");
}

/** How long typing has to stop before an edit is saved on its own. */
const AUTOSAVE_PAUSE_MS = 800;

/** How long after a save got no answer it is tried again. */
const RETRY_MS = 3000;

type AutosaveState = "idle" | "saving" | "saved" | "failed";

/** Standalone (non-table) entry editor used by plugin views. */
export default function EntryFormPanel({
  fields,
  initial,
  pending,
  paused = false,
  notice,
  error,
  onSave,
  onAutosave,
  alwaysOpen = false,
  onCancel,
  context,
  lockScope,
  tab,
  onTab,
}: {
  fields: TypeNode[];
  initial: Record<string, unknown>;
  pending: boolean;
  /**
   * Held back because the browser reports itself offline — React Query pauses
   * a mutation rather than attempting one, so this is a third state beside
   * pending and failed, and the only one where the write is still going to
   * happen. See `EntriesTable`'s row editor for the longer note.
   */
  paused?: boolean;
  /**
   * B77 — a sentence the surface above wants shown beside the buttons, for the
   * one case that is neither pending, paused nor failed: the record was taken
   * and held on this device. A prop rather than another boolean, because the
   * caller knows which of two sentences applies and this component would only
   * be re-deriving it.
   */
  notice?: string | null;
  error: Error | null;
  onSave: (data: Record<string, unknown>) => void;
  /**
   * B82 — save an existing record as it is edited, with no Save button.
   *
   * Given this (and a `lockScope`, i.e. a record that exists), the form sends
   * the fields this session touched shortly after each change and on leaving
   * a field, and the footer becomes a status line and a Done button. It must
   * reject when the write did not happen: that is how the form knows to keep
   * the draft and say so.
   *
   * Existing records only, by design. A new record that saved itself would
   * exist half-filled from the first keystroke, and `required` could not be
   * enforced until somebody decided they had finished — which is what the
   * Save button is. So creation keeps `onSave`.
   */
  onAutosave?: (data: Record<string, unknown>) => Promise<unknown>;
  /**
   * With `onAutosave`: this form is the screen rather than something opened
   * over one — a notebook page, a record that is always in edit. There is
   * then nothing for Done to return to, so only the status line is shown.
   */
  alwaysOpen?: boolean;
  onCancel: () => void;
  context?: FieldInputContext;
  /** When editing an existing entry: enables per-field locks (legacy fieldLocker). */
  lockScope?: { workspaceId: string; appId: string; typeId: string; entryId: string };
  /**
   * B106 — the open tab, held by whoever is above the form, by the name
   * `tabSlugs` gives it. A record's page holds it so that the read view and
   * the form are on the same tab and its address can say which. By name
   * rather than by place because the name is what the address carries, and
   * because a place is only right while both count the same tabs. They do
   * now (B108: neither shows helper fields); they did not when this was
   * written, and nothing here should depend on their agreeing.
   *
   * Without `onTab` the form keeps its own, as a form for a new record does.
   */
  tab?: string | null;
  onTab?: (name: string) => void;
}) {
  const [data, setData] = useState<Record<string, unknown>>(initial);
  // B44 (#12) — which fields THIS session actually edited. Two jobs, both
  // about co-editing the same record:
  //  - Save sends only the touched subset (the server merges per field), so
  //    two people editing DIFFERENT fields both survive — the whole-object
  //    save this replaces silently reverted the other person's field to
  //    whatever this form was opened with.
  //  - Reconciliation below folds a peer's saved values into every field this
  //    session has NOT touched, so an open form shows live data instead of a
  //    snapshot of the moment it opened. A touched field keeps the local
  //    draft — same-field conflicts are the field locks' job, not a merge's.
  const [touched, setTouched] = useState<Set<string>>(new Set());
  /**
   * B98 — fields whose value changed here because **somebody else** typed:
   * a shared rich-text document reaching this browser. Not `touched`. That
   * would make this session save a sentence it did not write, which is what
   * happened: every browser with the record open saved the same text, on
   * every pause in one person's typing.
   *
   * But not nothing, either. The text is in the shared document only while
   * somebody has the field open; if the person who typed closes their tab
   * inside the autosave pause, it is stored by nobody, and it is gone when
   * the last person leaves. So a session that has watched a field change
   * remembers that, and on its own way out stores the field if what is
   * stored is behind what it holds (`flush`, leaving).
   */
  const synced = useRef(new Set<string>());
  const initialRef = useRef(initial);
  useEffect(() => {
    if (initialRef.current === initial) return;
    initialRef.current = initial;
    setData((previous) => {
      const next = { ...previous };
      for (const field of fields) {
        // Richtext is Yjs-collaborative — its truth lives in the shared doc,
        // and writing a fetched snapshot over it would fight the CRDT.
        if (touched.has(field.id) || field.kind === "richtext") continue;
        const incoming = initial[field.id];
        if (incoming === undefined) delete next[field.id];
        else next[field.id] = incoming;
      }
      return next;
    });
  }, [initial, fields, touched]);
  // B30 follow-up — immediate validation (legacy checked every input locally
  // AND at save): value-level problems surface as the user types, via the
  // same shared validateEntryData the server runs; `required` waits for the
  // Save click so a blank form doesn't open as a wall of red. The server's
  // 422 remains the authority — its messages take precedence below.
  const [requiredErrors, setRequiredErrors] = useState<LocalFieldError[]>([]);
  // B15 — a helper field holds a value for a formula or an import; it is not
  // something to fill in, so it is not on the form. Not a permission: see
  // `isHelperField`.
  const { lead, tabs } = formTabs(fields.filter((field) => !isHelperField(field.config)));
  const tabNames = tabSlugs(tabs);
  const [ownTab, setOwnTab] = useState<string | null>(null);
  // A tab that no longer exists (the maker removed it while the form was
  // open) falls back to the first rather than showing nothing.
  const openTab = tabNamed(tabNames, onTab ? tab : ownTab);
  const setActiveTab = (index: number) => {
    const name = tabNames[index];
    if (name === undefined) return;
    if (onTab) onTab(name);
    else setOwnTab(name);
  };
  const tabsId = useId();
  const localErrors = draftValueErrors(fields, data);
  const autosaving = Boolean(onAutosave && lockScope);
  const [autosave, setAutosave] = useState<{ state: AutosaveState; error: Error | null }>({
    state: "idle",
    error: null,
  });
  // In autosave the caller's `error` describes nothing — the form made the
  // write itself — so the failure to show is the form's own.
  const shownError = autosaving ? autosave.error : error;
  const fieldErrors = shownError instanceof ApiError ? shownError.fieldErrors : [];
  const stillEmpty = (fieldId: string): boolean => {
    const value = data[fieldId];
    return (
      value === undefined ||
      value === null ||
      value === "" ||
      (Array.isArray(value) && value.length === 0)
    );
  };
  const localErrorFor = (fieldId: string): string | undefined =>
    localErrors.find((candidate) => candidate.fieldId === fieldId)?.message ??
    // A required flag clears the moment the field is filled — without waiting
    // for the next Save click to recompute the list.
    requiredErrors.find((candidate) => candidate.fieldId === fieldId && stillEmpty(fieldId))
      ?.message;
  const hasError = (fieldId: string): boolean =>
    fieldErrors.some((candidate) => candidate.fieldId === fieldId) ||
    localErrorFor(fieldId) !== undefined;
  const trySave = () => {
    const missing = missingRequired(fields, data);
    setRequiredErrors(missing);
    if (missing.length > 0 || localErrors.length > 0) {
      // Save was refused for something on a tab that may not be the open one.
      // Open it: a Save button that does nothing, with the reason folded away
      // on another tab, is a form that has stopped working.
      const blocked = new Set([...missing, ...localErrors].map((entry) => entry.fieldId));
      const inOpenTab = tabs[openTab]?.fields.some((field) => blocked.has(field.id));
      const inLead = lead.some((field) => blocked.has(field.id));
      if (!inOpenTab && !inLead) {
        const index = tabs.findIndex((tab) => tab.fields.some((field) => blocked.has(field.id)));
        if (index >= 0) setActiveTab(index);
      }
      return;
    }
    // Editing an existing record sends ONLY what this session touched — a
    // cleared field travels as an explicit null, which is what deletes it
    // through the server's per-field merge (an absent key preserves).
    // Creation still sends everything: there is nothing stored to merge over.
    if (lockScope) {
      onSave(
        Object.fromEntries(
          [...touched].map((fieldId) => [
            fieldId,
            data[fieldId] === undefined ? null : data[fieldId],
          ]),
        ),
      );
    } else {
      onSave(data);
    }
  };
  // Everything `flush` reads lives in refs: it runs from a timer, a blur and
  // an unmount, none of which re-create it, and a closure over this render's
  // state would send the draft as it was when the timer was set.
  const latest = useRef({ data, touched, fields, onAutosave });
  latest.current = { data, touched, fields, onAutosave };
  const inFlight = useRef(false);
  const changedMeanwhile = useRef(false);
  /**
   * Send what this session has touched, now.
   *
   * One write at a time. A change made while one is in flight does not start
   * a second — two PATCHes racing would let the older land last — it marks
   * that another is owed, and that one goes when the first returns.
   *
   * A field is un-touched again only if its draft is still what was sent.
   * That is what releases its lock, and what lets a colleague's later edit to
   * it show up here; a field typed into again during the request stays
   * touched and goes out with the next one.
   */
  const flush = useCallback(async (leaving = false): Promise<void> => {
    const {
      data: draft,
      touched: edited,
      fields: currentFields,
      onAutosave: send,
    } = latest.current;
    const dirty = new Set(edited);
    // On the way out, what this session watched change and nobody has stored.
    if (leaving) {
      for (const fieldId of synced.current) {
        if (!sameStored(initialRef.current[fieldId], draft[fieldId])) dirty.add(fieldId);
      }
    }
    if (!send || dirty.size === 0) return;
    if (inFlight.current) {
      changedMeanwhile.current = true;
      return;
    }
    // Do not send what the server will refuse for a reason this form can
    // already see. The draft stays, the reason is on the field, and the next
    // change tries again. `required` only for fields this session emptied —
    // a field somebody else left empty is not this edit's to be stopped by.
    const emptied = missingRequired(currentFields, draft).filter((candidate) =>
      dirty.has(candidate.fieldId),
    );
    setRequiredErrors(emptied);
    if (emptied.length > 0 || draftValueErrors(currentFields, draft).length > 0) return;

    const sent = Object.fromEntries(
      [...dirty].map((fieldId) => [fieldId, draft[fieldId] === undefined ? null : draft[fieldId]]),
    );
    inFlight.current = true;
    setAutosave({ state: "saving", error: null });
    try {
      await send(sent);
      const landed = Object.entries(sent)
        .filter(([fieldId, value]) => {
          const now = latest.current.data[fieldId];
          return JSON.stringify(now === undefined ? null : now) === JSON.stringify(value);
        })
        .map(([fieldId]) => fieldId);
      setTouched((previous) => {
        const next = new Set(previous);
        for (const fieldId of landed) next.delete(fieldId);
        return next;
      });
      // The ref as well as the state: Done flushes and then unmounts the
      // form, and the unmount flushes too. With no render in between, the
      // second would read the set as it was and send everything again.
      const remaining = new Set(latest.current.touched);
      for (const fieldId of landed) {
        remaining.delete(fieldId);
        synced.current.delete(fieldId);
      }
      latest.current = { ...latest.current, touched: remaining };
      setAutosave({ state: "saved", error: null });
    } catch (failure) {
      setAutosave({
        state: "failed",
        error: failure instanceof Error ? failure : new Error(String(failure)),
      });
    } finally {
      inFlight.current = false;
      if (changedMeanwhile.current) {
        changedMeanwhile.current = false;
        void flush(leaving);
      }
    }
  }, []);

  // A pause in typing saves. Long enough not to send a request per keystroke,
  // short enough that "I typed it and closed the tab" is not a lost edit.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `data` is listed on purpose — every keystroke has to restart the pause, and `touched` alone only changes on the first one
  useEffect(() => {
    if (!autosaving || touched.size === 0) return;
    const timer = setTimeout(() => void flush(), AUTOSAVE_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [autosaving, touched, data, flush]);

  // Leaving the form by any route — Done, Back, a link, the popup's backdrop —
  // must not strand a draft waiting on the pause above.
  useEffect(() => {
    if (!autosaving) return;
    return () => void flush(true);
  }, [autosaving, flush]);

  // A write that failed for want of a connection, or of a server, goes again
  // a few seconds later. One that was refused does not: the same values would
  // be refused again, and were, as fast as the answers came back. The next
  // change is what tries those.
  const online = useOnlineStatus();
  const unanswered =
    autosave.error !== null && !(autosave.error instanceof ApiError && autosave.error.status < 500);
  useEffect(() => {
    if (!autosaving || !online || !unanswered) return;
    const timer = setTimeout(() => void flush(), RETRY_MS);
    return () => clearTimeout(timer);
  }, [autosaving, online, unanswered, flush]);

  /**
   * B47 — an admin took this session's claim on a field. The draft for that
   * field is dropped (back to what is stored) and named in a notice: keeping
   * it would let a later Save land on top of whoever picked the field up,
   * which is the clobber the touched-subset save exists to prevent.
   */
  const [revokedFields, setRevokedFields] = useState<string[]>([]);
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
    setRevokedFields((previous) =>
      previous.includes(fieldId) ? previous : [...previous, fieldId],
    );
  }, []);

  const fieldLocks = useEntryFieldLocks(
    lockScope?.workspaceId ?? "",
    lockScope?.appId ?? "",
    lockScope?.typeId ?? "",
    lockScope?.entryId ?? null,
  );
  const session = authClient.useSession();
  const me = session.data?.user;
  const wsUrl = `${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/ws/collab`;

  // Per-field context: rich-text fields of an existing record get a Yjs collab
  // room (multi-cursor); other fields keep the plain context.
  const contextFor = (field: TypeNode): FieldInputContext | undefined => {
    if (lockScope && field.kind === "richtext" && me) {
      // Room path stays short (WS upgrade routing caps the path segment): the
      // workspace id (for the membership gate) + a digest of entry×field. The
      // full doc identity lives in the digest; the workspace prefix scopes it.
      return {
        ...context,
        collab: {
          room: `${lockScope.workspaceId}.${hash64(`${lockScope.entryId}:${field.id}`)}`,
          wsUrl,
          user: { name: me.name || me.email || "Someone", color: colorForUser(me.id) },
          // The server authorises the join against these ids and derives the doc
          // room from them (it never trusts the room path above).
          params: {
            workspaceId: lockScope.workspaceId,
            appId: lockScope.appId,
            // The record's table: with a table per type the server cannot find
            // the row without it, and binding the two is part of the check.
            typeId: lockScope.typeId,
            entryId: lockScope.entryId,
            fieldId: field.id,
          },
          // Somebody else typed. The form holds the new value, so that what
          // it would store is current, and does not count it as this
          // session's edit (`synced`, above). Refs and a functional update
          // only: the editor keeps the first of these it was given.
          onSynced: (value) => {
            synced.current.add(field.id);
            setData((previous) => {
              const next = { ...previous };
              if (value === null || value === undefined) delete next[field.id];
              else next[field.id] = value;
              return next;
            });
          },
        },
      };
    }
    return context;
  };

  const t = useT();
  const saveError = useSaveError();
  const widgets = useExternalWidgets(lockScope?.workspaceId ?? context?.workspaceId, fields);

  return (
    <div className="mb-4 rounded-lg border bg-blue-50/40 p-4">
      {revokedFields.length > 0 && (
        <p
          className="mb-3 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
          data-testid="revoked-notice"
        >
          {t("locks.revokedDraft", {
            fields: revokedFields
              .map((fieldId) => fields.find((field) => field.id === fieldId)?.name ?? fieldId)
              .join(", "),
          })}
        </p>
      )}
      {/* Leaving a field saves it at once rather than after the pause: the
          moment somebody tabs on is the moment they consider it written. */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: nothing here is interactive — it listens for focus leaving the inputs inside it, which bubbles, so that one handler serves every field kind including the ones a plugin draws */}
      <div onBlur={autosaving ? () => void flush() : undefined}>
        {(() => {
          const renderField = (field: TypeNode) => {
            const fieldType = clientRegistry.getFieldType(field.kind);
            const fieldError = fieldErrors.find((candidate) => candidate.fieldId === field.id);
            const Input = fieldType?.Input;
            // Each field's Input is a plugin-provided widget. For the large
            // majority of kinds it renders exactly one native control, and a
            // wrapping <label> correctly associates with it (both for browser
            // AT and for testing-library-style `getByLabel` queries, which is
            // how the e2e suite drives these forms). A handful of kinds render
            // more than one control (datetime's date+time split, the relation
            // picker's search box); a wrapping label still associates with the
            // *first* one there rather than nothing, which is what already
            // shipped and is no worse than before. biome's noLabelWithoutControl
            // can't see through the opaque `Input` import to tell those cases
            // apart, so it can't be satisfied without guessing wrong for one
            // side or the other — an earlier attempt at this used
            // <fieldset>/<legend> (biome's own suggested fix), which turned out
            // to be a real regression: legends label the *group*, not each
            // control inside, so `getByLabel` (and most AT) stopped resolving
            // simple single-input fields at all. Suppressed with this
            // reasoning instead of shipping that.
            // The frame around it — heading, description, help, error, width,
            // section — is `FieldFrame`, shared with the portal's form.
            return (
              <FieldFrame
                key={field.id}
                field={field}
                tabbed
                error={
                  fieldError ? (
                    <p className="text-xs text-red-600">{fieldError.message}</p>
                  ) : (
                    (() => {
                      const local = localErrorFor(field.id);
                      return local ? (
                        <p className="text-xs text-red-600" data-testid="local-field-error">
                          {local}
                        </p>
                      ) : null;
                    })()
                  )
                }
              >
                {field.config.readOnly === true && lockScope ? (
                  // Read-only fields (legacy `ro`) are write-once: settable at
                  // creation, shown but not editable afterwards. The server
                  // refuses changes too — this just keeps the form honest.
                  <span className="flex items-center gap-1 text-gray-500">
                    {data[field.id] === undefined || data[field.id] === null
                      ? "—"
                      : String(data[field.id])}
                    <HelpTip label="Help about this read-only field">
                      Set once, when the record is created, and fixed afterwards — for you and for
                      everyone else, admins included.
                    </HelpTip>
                  </span>
                ) : Input ? (
                  (() => {
                    const change = (value: unknown) => {
                      setTouched((previous) => new Set(previous).add(field.id));
                      setData((previous) => {
                        const next = { ...previous };
                        if (value === null || value === undefined) delete next[field.id];
                        else next[field.id] = value;
                        return next;
                      });
                    };
                    // B42 P2 — a third-party widget stands in for the base
                    // kind's input. The draft, the touched set, the field
                    // lock and the save are all unchanged: only the control
                    // differs, and the value it produces is still the base
                    // kind's, validated by the base kind's plugin at save.
                    const input = widgets[field.id] ? (
                      <ExternalWidgetFrame
                        url={widgets[field.id]?.url ?? ""}
                        name={widgets[field.id]?.name ?? ""}
                        value={data[field.id]}
                        config={field.config}
                        kind={field.kind}
                        fieldName={field.name}
                        onChange={change}
                      />
                    ) : (
                      <Input
                        value={data[field.id]}
                        config={field.config}
                        context={contextFor(field)}
                        onChange={change}
                      />
                    );
                    // Rich text collaborates via Yjs (multi-cursor) instead of a
                    // pessimistic lock; other fields get the field lock.
                    return lockScope && field.kind !== "richtext" ? (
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
                    );
                  })()
                ) : (
                  <span className="text-gray-500 dark:text-gray-400">
                    unsupported: {field.kind}
                  </span>
                )}
              </FieldFrame>
            );
          };
          return (
            <>
              {lead.length > 0 && <div className={FORM_GRID}>{lead.map(renderField)}</div>}
              {tabs.length > 0 && (
                <>
                  {/* The form's tabs (fieldLayout.ts `formTabs`). Every panel
                      stays mounted and the closed ones are hidden: a field in a
                      closed tab keeps its draft, its lock and — for rich text —
                      its place in the shared document. */}
                  <TabStrip
                    titles={tabs.map((tab) => tab.title)}
                    open={openTab}
                    onOpen={setActiveTab}
                    idPrefix={tabsId}
                    className={lead.length > 0 ? "mt-4" : ""}
                    // Something in a closed tab needs attention: say so on the
                    // tab, or it is an error nobody can find.
                    mark={(index) =>
                      tabs[index]?.fields.some((field) => hasError(field.id)) && (
                        <span
                          className="ml-1 text-red-600"
                          data-testid="form-tab-error"
                          title={t("form.tabHasError")}
                        >
                          ●
                        </span>
                      )
                    }
                  />
                  {tabs.map((tab, index) => (
                    <div
                      key={tabNames[index]}
                      role="tabpanel"
                      id={panelId(tabsId, index)}
                      aria-labelledby={tabId(tabsId, index)}
                      className={index === openTab ? `${FORM_GRID} mt-3` : "hidden"}
                    >
                      {tab.fields.map(renderField)}
                    </div>
                  ))}
                </>
              )}
            </>
          );
        })()}
      </div>
      {autosaving ? (
        <div className="mt-3 flex items-center gap-3">
          {/* No Cancel: there is nothing unsaved to throw away. What was
              changed is in the record's history, which is where undoing it
              belongs. */}
          {!alwaysOpen && (
            <button
              className="rounded bg-blue-600 px-4 py-1.5 text-sm text-white"
              type="button"
              data-testid="autosave-done"
              onClick={() => {
                void flush(true);
                onCancel();
              }}
            >
              {t("autosave.done")}
            </button>
          )}
          {/* `aria-live`: the status changes with nobody's focus on it, and a
              screen reader's user needs "saved" exactly as much as a sighted
              one does. Polite — it must not talk over what is being typed. */}
          <span
            className={`text-sm ${
              autosave.state === "failed" ? "text-red-600" : "text-gray-500 dark:text-gray-400"
            }`}
            data-testid="autosave-status"
            data-state={
              touched.size > 0 && autosave.state !== "saving" && autosave.state !== "failed"
                ? "pending"
                : autosave.state
            }
            aria-live="polite"
          >
            {autosave.state === "saving"
              ? t("autosave.saving")
              : autosave.state === "failed"
                ? fieldErrors.length > 0
                  ? t("autosave.failed")
                  : `${t("autosave.failed")} ${saveError(autosave.error) ?? ""}`
                : touched.size > 0
                  ? t("autosave.pending")
                  : autosave.state === "saved"
                    ? t("autosave.saved")
                    : t("autosave.idle")}
          </span>
        </div>
      ) : (
        <div className="mt-3 flex items-center gap-3">
          <button
            className="rounded bg-blue-600 px-4 py-1.5 text-sm text-white disabled:opacity-50"
            disabled={pending || localErrors.length > 0}
            type="button"
            onClick={trySave}
          >
            Save
          </button>
          <button
            className="text-sm text-gray-500 hover:underline"
            type="button"
            onClick={onCancel}
          >
            Cancel
          </button>
          {paused && <span className="text-amber-700 text-sm">{t("save.queued")}</span>}
          {notice && (
            <span className="text-amber-700 text-sm" data-testid="capture-notice">
              {notice}
            </span>
          )}
          {!paused && error && fieldErrors.length === 0 && (
            <span className="text-red-600 text-sm">{saveError(error)}</span>
          )}
        </div>
      )}
    </div>
  );
}
