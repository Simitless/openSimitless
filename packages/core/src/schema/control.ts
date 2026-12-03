/**
 * Control-plane schema: platform-level data that is always in the single
 * shared control database — users & auth (Better Auth core tables), the
 * workspace registry, memberships, and the data-plane routing table.
 *
 * The authoritative DDL lives in apps/server/src/db/migrations/control/.
 * These definitions exist for type-safe query building (and the Better Auth
 * drizzle adapter) and must be kept in sync with the SQL migrations.
 */
import {
  bigint,
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";
import { newId } from "../ids";

// ---------------------------------------------------------------------------
// Auth (Better Auth core schema; ids are typed ids via advanced.database.generateId)
// ---------------------------------------------------------------------------

export const users = pgTable("users", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("user")),
  email: text("email").notNull().unique(),
  name: text("name").notNull().default(""),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  /** Guest account awaiting claim (Better Auth anonymous plugin). */
  isAnonymous: boolean("is_anonymous"),
  /**
   * B55 — whether a second factor is required at sign-in.
   *
   * A flag on the account rather than a count of `two_factors` rows: enrolling
   * and *arming* are different moments. Somebody scanning a QR code has a row
   * before they have proved they can produce a code from it, and a row alone
   * must never start challenging them — that is how a person locks themselves
   * out of their own account with a half-finished setup.
   */
  twoFactorEnabled: boolean("two_factor_enabled").notNull().default(false),
  /** Preferred language for emails (mirrors the web i18n choice). */
  locale: text("locale").notNull().default("en"),
  /** Per-category delivery opt-outs: { notifications?: false, product?: false }. */
  emailPrefs: jsonb("email_prefs").notNull().default({}),
  /** Extended profile (legacy `profile.*`): { phone?, bio?, employer?, position? }. */
  profile: jsonb("profile").notNull().default({}),
  /**
   * B35 P2 — how this person reads the app: `{ zone?: string }` today, and
   * B34's date format, contrast and text size next. Named for the category
   * rather than its first occupant so the next setting is a key and not a
   * second bag. Distinct from `emailPrefs` (what we send) and `profile` (what
   * others see).
   */
  displayPrefs: jsonb("display_prefs").notNull().default({}),
  /**
   * M37 phase 0 — consent to contribute schema-level structure to the learning
   * corpus. Seeds `workspaces.settings.schemaTelemetry` on the workspaces this
   * person creates; that setting stays the authority for collection.
   *
   * **Nullable on purpose**: null is "never asked or never answered", which is
   * the same as no for collection but a different thing to know — a deployment
   * that turns collection on later can tell who still needs the question.
   */
  schemaTelemetry: boolean("schema_telemetry"),
  /** When they answered. Consent is a thing somebody did, at a moment. */
  schemaTelemetryAt: timestamp("schema_telemetry_at", { withTimezone: true }),
  /** B23 P2 dormancy: when the "account will be deleted" warning was sent. */
  dormantNotifiedAt: timestamp("dormant_notified_at", { withTimezone: true }),
  /** Operator protection: never swept by the dormant-account cycle. */
  undeletable: boolean("undeletable").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * B55 — a person's TOTP enrolment and their one-time recovery codes.
 *
 * One row per account (Better Auth's `two_factor` model). Two things about it
 * are worth stating because both are secrets in a table that is otherwise
 * ordinary account data:
 *
 * - `secret` is the TOTP seed. Anyone holding it can mint valid codes for
 *   ever, so it is as sensitive as the password hash and is never returned by
 *   any read — Better Auth marks the field `returned: false`, and nothing in
 *   this repo selects it.
 * - `backup_codes` are the way back in when the phone is lost, which makes
 *   them a **second password** rather than a convenience. Stored hashed by
 *   the plugin, shown once at enrolment, and each one dies on use.
 *
 * ON DELETE CASCADE with the account: an erased user must not leave a working
 * second factor behind, and there is nothing to keep it for.
 */
export const twoFactors = pgTable("two_factors", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("twoFactor")),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  secret: text("secret").notNull(),
  backupCodes: text("backup_codes").notNull(),
  // Enrolled is not armed: a row exists from the moment somebody is shown a
  // QR code, and only confirming a code from it flips this. Defaulting to
  // false means a row that arrived without an answer challenges nobody.
  verified: boolean("verified").notNull().default(false),
  // Consecutive failures across every factor, and the lock they earn — the
  // budget is per account rather than per challenge, so trying ten codes
  // from ten fresh sign-ins costs the same as trying ten from one.
  failedVerificationCount: integer("failed_verification_count").notNull().default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
});

/**
 * B56 — one row per enrolled passkey, several per account being the point:
 * a laptop, a phone and a hardware key are three credentials, and losing one
 * must not lose the account.
 *
 * `publicKey` is exactly that — public. Nothing here is a secret the way a
 * TOTP seed is, because the private half never leaves the authenticator; what
 * the rows are worth protecting for is that changing one would let somebody
 * else's key sign in.
 */
export const passkeys = pgTable("passkeys", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("passkey")),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  // What the person called it, or what the browser suggested. Nullable
  // because a credential is usable without a label, and a nameless key is
  // better than a refused enrolment.
  name: text("name"),
  publicKey: text("public_key").notNull(),
  credentialID: text("credential_id").notNull(),
  // The authenticator's own signature counter. A counter that goes backwards
  // is the documented signal of a cloned authenticator, which is why it is
  // stored rather than merely received.
  counter: integer("counter").notNull(),
  deviceType: text("device_type").notNull(),
  // Whether the credential is synced to the owner's cloud keychain. It
  // decides whether losing the device loses the key, so it is worth showing.
  backedUp: boolean("backed_up").notNull(),
  transports: text("transports"),
  // The authenticator *model*, not the device or the person. Privacy-first
  // platforms send all zeroes, so this is a label hint and never an identity.
  aaguid: text("aaguid"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * B57 — the most recent step-up proof, per session.
 *
 * Keyed by the session rather than by the account on purpose: proving it is
 * you on your laptop says nothing about the session somebody else opened with
 * your stolen cookie, and a per-account stamp would hand that session the
 * freshness you just earned.
 *
 * One row per session, overwritten on each proof. Nothing here is a
 * credential — it records only that a proof happened and when.
 *
 * B149 — and it ends with its session. The row points at the session it is
 * about and goes when that row does, however the session ended: signing
 * out, expiring, being revoked, being replaced by a hand-over. Until then
 * only erasing the account removed one, and a proof about a session that no
 * longer existed was kept for as long as the account was.
 */
export const stepUpVerifications = pgTable("step_up_verifications", {
  sessionToken: text("session_token")
    .primaryKey()
    .references(() => sessions.token, { onDelete: "cascade" }),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  verifiedAt: timestamp("verified_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * B58 — the browsers an account has signed in from before.
 *
 * `deviceId` is the value carried by a long-lived signed cookie, and it is the
 * only thing that decides recognition. `label`, `userAgent` and `network` are
 * for the person reading the notification and the account page; none of them
 * identifies anything, because a user-agent string is copyable and an IP moves.
 *
 * `network` is a /24 (or IPv6 /48) rather than the address: an IP is personal
 * data, the question a risk signal asks is "a different network?", and the
 * coarse answer is enough for that without keeping a movement history.
 */
export const knownDevices = pgTable(
  "known_devices",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => newId("knownDevice")),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    deviceId: text("device_id").notNull(),
    label: text("label").notNull(),
    userAgent: text("user_agent"),
    network: text("network"),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // One row per (account, device): the same browser signing in again is an
    // update, and a device id is only ever meaningful within one account.
    unique("known_devices_user_device").on(table.userId, table.deviceId),
    index("known_devices_user").on(table.userId),
  ],
);

/**
 * B60 — where this account signed in from LAST, and nothing before that.
 *
 * One row per account, overwritten every time. Impossible travel needs
 * exactly two points — the previous one and this one — and keeping a longer
 * trail would be building a movement history of somebody's life to answer a
 * question that only ever compares two rows. The coordinates are a city
 * centroid from a GeoIP estimate, never a device location.
 */
export const signInLocations = pgTable("sign_in_locations", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  /** ISO 3166-1 alpha-2. Null where no provider is configured. */
  country: text("country"),
  latitude: doublePrecision("latitude"),
  longitude: doublePrecision("longitude"),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("session")),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  /**
   * B130 — the one workspace this session is good for, when it was created
   * on a custom domain; NULL for a session created on the platform's own
   * host, which is good for the whole account. Set by the server from the
   * verified domain the sign-in arrived on and never from the client. The
   * cascade is the rule in miniature: a session that exists only for a
   * workspace does not outlive it.
   */
  scopeWorkspaceId: text("scope_workspace_id").references(() => workspaces.id, {
    onDelete: "cascade",
  }),
  /** The custom domain it was created on, for the audit trail and the screen. */
  scopeDomain: text("scope_domain"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const accounts = pgTable("accounts", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("account")),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  // Only Better Auth 1.7.0-1.7.2 keyed an identity by (issuer, accountId) and
  // wrote this column; from 1.7.3 it looks accounts up by (providerId,
  // accountId) again and writes no issuer, so it has to be nullable or every
  // sign-up fails. Migration 0049 backfilled it and 0055 relaxed it; nothing
  // reads it now.
  issuer: text("issuer"),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * B22 (legacy multi-email): secondary addresses. Login stays on
 * `users.email`; a verified secondary can be promoted to primary.
 */
export const userEmails = pgTable("user_emails", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("userEmail")),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  email: text("email").notNull().unique(),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  verifyToken: text("verify_token").unique(),
  /** L5: when `verifyToken` stops working; null once verified. */
  verifyExpiresAt: timestamp("verify_expires_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const verifications = pgTable("verifications", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("verification")),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// ---------------------------------------------------------------------------
// Workspaces
// ---------------------------------------------------------------------------

export const workspaces = pgTable("workspaces", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("workspace")),
  slug: text("slug").notNull().unique(),
  /** Prior slugs kept for redirects when the slug is changed (legacy `pastid`). */
  pastSlugs: jsonb("past_slugs").notNull().default([]),
  name: text("name").notNull(),
  settings: jsonb("settings").notNull().default({}),
  createdBy: text("created_by").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * M56 — named custom roles: a workspace-defined set of extra capabilities that
 * add on top of a chosen built-in base role. Effective capability = the base
 * role's floor OR any capability listed here (additive; never a reduction).
 */
export const customRoles = pgTable("custom_roles", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("customRole")),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  /** The built-in role this custom role extends (viewer|member|admin|owner). */
  baseRole: text("base_role").notNull().default("member"),
  /** Extra capability keys granted on top of the base role (string[]). */
  capabilities: jsonb("capabilities").notNull().default([]),
  /**
   * M56 P2 — the same grants, narrowed to one app or one table:
   * `{ "app:<id>": ["schema.edit"], "type:<id>": ["data.delete"] }`.
   * Additive like the workspace-wide list, and read back through
   * `normaliseScopedGrants` because it travels through imports and backups.
   */
  scopedCapabilities: jsonb("scoped_capabilities").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Storage objects whose owning rows are gone, awaiting deletion.
 *
 * See `0034_orphan_objects.sql` for why this is mark-and-sweep rather than an
 * inline delete, and why it deliberately has no foreign key to `workspaces`.
 */
export const orphanObjects = pgTable("orphan_objects", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("orphanObject")),
  workspaceId: text("workspace_id").notNull(),
  /** The `<workspaceId>/<fileName>` key, as `storageKeyOf` parsed it. */
  storageKey: text("storage_key").notNull(),
  /**
   * True when `storageKey` is a `<workspaceId>/` prefix rather than one
   * object — how a whole workspace's files are marked when it is purged,
   * since enumerating them would mean reading rows that are being dropped.
   */
  isPrefix: boolean("is_prefix").notNull().default(false),
  markedAt: timestamp("marked_at", { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  error: text("error"),
  attempts: integer("attempts").notNull().default(0),
});

/**
 * How much of the object store a workspace is using.
 *
 * See `0037_workspace_storage.sql` for why this is a stored counter rather
 * than a measurement taken when somebody asks.
 */
export const workspaceStorage = pgTable("workspace_storage", {
  workspaceId: text("workspace_id").primaryKey(),
  /** Bytes stored. `bigint` because a workspace can hold more than 2 GB. */
  bytes: bigint("bytes", { mode: "number" }).notNull().default(0),
  objects: integer("objects").notNull().default(0),
  /**
   * When a listing of the store last established these numbers, or NULL if
   * only increments have been applied. The difference matters: increments
   * drift (a delete this counter never saw, an upload that failed after the
   * increment), and `measuredAt` is how an operator tells a figure that was
   * checked against the bucket from one that was merely accumulated.
   */
  measuredAt: timestamp("measured_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * M37 phase 0 — schema-level signals for the learning corpus.
 *
 * See `0039_schema_events.sql` for what is and is not in here, why
 * `corpusKey` is pseudonymous rather than anonymous, and the two consent
 * gates that must both be open before a row is ever written.
 */
export const schemaEvents = pgTable(
  "schema_events",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => newId("schemaEvent")),
    /** HMAC of the workspace id — never the id itself. */
    corpusKey: text("corpus_key").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    feature: text("feature").notNull(),
    /** shown | accepted | edited | rejected */
    outcome: text("outcome").notNull(),
    suggestion: jsonb("suggestion"),
    final: jsonb("final"),
    context: jsonb("context"),
    structureHash: text("structure_hash"),
  },
  (table) => [index("schema_events_at_idx").on(table.at)],
);

/**
 * Bytes a workspace sent to the outside world, per day.
 *
 * See `0038_workspace_bandwidth.sql` for why this is per-day rather than a
 * running total, and for what the figure does and does not include on S3.
 */
export const workspaceBandwidth = pgTable(
  "workspace_bandwidth",
  {
    workspaceId: text("workspace_id").notNull(),
    /** `YYYY-MM-DD`, UTC. A text day, like `platform_stats.day`. */
    day: text("day").notNull(),
    bytes: bigint("bytes", { mode: "number" }).notNull().default(0),
    responses: integer("responses").notNull().default(0),
    /**
     * Responses counted with no byte figure attached — an S3 redirect whose
     * object size was not known yet, a streamed response with no
     * `Content-Length`. Kept separate rather than folded into `responses`,
     * because a bandwidth number's credibility is exactly how much of it was
     * measured, and a column that says "this many were not" is the cheapest
     * way to never overstate it.
     */
    unmeasured: integer("unmeasured").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.workspaceId, table.day] })],
);

export const workspaceMembers = pgTable(
  "workspace_members",
  {
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").notNull().default("member"),
    // M56: optional named custom role that grants extra capabilities.
    customRoleId: text("custom_role_id").references(() => customRoles.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.workspaceId, table.userId] })],
);

/**
 * M48 external portals: grants a user access to one application as an external
 * "portal" end-user (no workspace membership). Portal users reach data only via
 * the /portal routes, gated by this grant + row-level security (own rows only).
 */
/**
 * M48 — an organisation of portal end-users, scoped to one app's portal.
 *
 * Per app rather than per workspace on purpose: orgs are a portal concept,
 * and the same company reaching two of a workspace's apps is two
 * organisations — the same reasoning that put the content-language
 * preference on the grant rather than on the account.
 */
export const portalOrgs = pgTable(
  "portal_orgs",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => newId("portalOrg")),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    appId: text("app_id").notNull(),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("portal_orgs_scope").on(table.workspaceId, table.appId)],
);

export const appGrants = pgTable("app_grants", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("appGrant")),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  appId: text("app_id").notNull(),
  role: text("role").notNull().default("portal"),
  /**
   * M58 P2 — the end-user's chosen content language for this app. On the
   * grant rather than the account: content languages are declared per app,
   * so "my language" is an answer per portal, not per person — the same
   * visitor can read one supplier's portal in French and another's in Welsh.
   * Null means the app's default. Validated against the app's declared
   * `contentLangs` on write, and re-checked on read so a maker withdrawing a
   * language does not leave stale preferences half-applying it.
   */
  lang: text("lang"),
  /**
   * M48 — the organisation this end-user belongs to, if any. Nullable
   * because org-less is the ordinary case, and ON DELETE SET NULL in the
   * migration because removing an organisation must leave its people with
   * their access: losing the group is not losing the relationship.
   */
  orgId: text("org_id").references(() => portalOrgs.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * B147 — an address the maker has let into one app's portal, ahead of its
 * owner signing in.
 *
 * Keyed by the address and not by an account, because the person usually
 * has no account yet. There is no token on it: the row is an entry on an
 * allow-list, and what lets somebody in is proving the address, which
 * signing in already does. It is spent — deleted — as it becomes a grant.
 *
 * `email` is stored lower-cased and trimmed; the unique index is what makes
 * inviting the same address twice one invitation.
 *
 * No `expires_at`, on purpose (decided with the feature): it is not a
 * secret, and an expiry would mostly mean a customer who took a month to
 * click being told no. It is revoked by deleting it.
 *
 * `app_id` has no foreign key for the reason `app_grants.app_id` has none:
 * the app lives in the workspace's own database. `purgeApp` deletes these
 * with the app.
 */
export const portalInvitations = pgTable(
  "portal_invitations",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => newId("portalInvitation")),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    appId: text("app_id").notNull(),
    email: text("email").notNull(),
    /** The organisation the grant will be in; lost with the organisation. */
    orgId: text("org_id").references(() => portalOrgs.id, { onDelete: "set null" }),
    /** "admin" or "member", read as the grant's is (`endUserRoleOf`). */
    role: text("role").notNull().default("member"),
    invitedBy: text("invited_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    /** When the email last went out; null where the deployment sends none. */
    lastSentAt: timestamp("last_sent_at", { withTimezone: true }),
  },
  (table) => [
    unique("portal_invitations_address").on(table.workspaceId, table.appId, table.email),
    index("portal_invitations_email").on(table.email),
  ],
);

export const invitations = pgTable("invitations", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("invitation")),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  role: text("role").notNull().default("member"),
  token: text("token").notNull().unique(),
  invitedBy: text("invited_by").references(() => users.id, { onDelete: "set null" }),
  acceptedBy: text("accepted_by").references(() => users.id, { onDelete: "set null" }),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  /** B32: turned down rather than ignored. Cleared if the address is re-invited. */
  declinedAt: timestamp("declined_at", { withTimezone: true }),
  declinedBy: text("declined_by").references(() => users.id, { onDelete: "set null" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const notifications = pgTable("notifications", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("notification")),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  link: text("link"),
  /** B24 (legacy statuses): "info" | "success" | "critical". */
  severity: text("severity").notNull().default("info"),
  /**
   * B32: who it came *from*, when it came from a person at all. Null for the
   * system's own messages (quota alerts, workflow failures) — which is what
   * makes them unrepliable rather than a special case in the UI.
   */
  fromUserId: text("from_user_id").references(() => users.id, { onDelete: "set null" }),
  /** B32: the notification this one answers, threading a reply to its subject. */
  replyToId: text("reply_to_id"),
  readAt: timestamp("read_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Activity log (legacy usersActions/usershistory). */
export const userActions = pgTable("user_actions", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("userAction")),
  userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
  workspaceId: text("workspace_id").references(() => workspaces.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  detail: jsonb("detail").notNull().default({}),
  /**
   * B142 — the custom domain the session that did this was made on. Null on
   * the platform's own host and for anything no session did.
   */
  viaDomain: text("via_domain"),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
});

/** Personal API tokens (M33): machine access for agents/MCP/integrations. */
export const apiTokens = pgTable("api_tokens", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("apiToken")),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  /** M38 scopes: NULL workspace = all; read-only allows only GET/HEAD. */
  workspaceId: text("workspace_id").references(() => workspaces.id, { onDelete: "cascade" }),
  readOnly: boolean("read_only").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
});

/**
 * B6 P2 — a workspace's SCIM directory connection.
 *
 * Deliberately not an `api_tokens` row: a SCIM token acts as the directory,
 * not as a person. Its member additions and removals are the directory's
 * decisions, and hanging them off an employee's token would both misattribute
 * them and cascade-delete provisioning the day that account went away — the
 * very day an IdP is most likely to be deprovisioning people.
 */
export const scimConnections = pgTable(
  "scim_connections",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => newId("scimConnection")),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** SHA-256; the plaintext is shown once at creation and never again. */
    tokenHash: text("token_hash").notNull().unique(),
    /** The workspace role a provisioned member gets (SCIM has no notion of it). */
    defaultRole: text("default_role").notNull().default("member"),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  },
  (table) => [index("scim_connections_workspace").on(table.workspaceId)],
);

/** Daily platform stats snapshots (legacy platformstats). */
export const platformStats = pgTable("platform_stats", {
  day: text("day").primaryKey(), // date, kept as text for portability
  stats: jsonb("stats").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Join requests (legacy requestJoinWorkspace): ask to become a member. */
export const joinRequests = pgTable("join_requests", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("joinRequest")),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  message: text("message").notNull().default(""),
  status: text("status").notNull().default("pending"),
  decidedBy: text("decided_by").references(() => users.id, { onDelete: "set null" }),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Email send history (legacy emailhistory/emailsent). */
export const emailLog = pgTable("email_log", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("emailLog")),
  recipient: text("recipient").notNull(),
  subject: text("subject").notNull(),
  status: text("status").notNull(),
  error: text("error"),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
});

/** B26: unexpected server errors (legacy errors collection), admin-visible. */
export const errorLog = pgTable("error_log", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("errorLog")),
  method: text("method").notNull().default(""),
  path: text("path").notNull().default(""),
  message: text("message").notNull(),
  stack: text("stack"),
  userId: text("user_id"),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * B32 — the page-load archive (legacy `recordPageTimeStats` on HistorySessions).
 *
 * Real-user monitoring: what the browser measured, not what a synthetic check
 * from a datacentre measures. Legacy stored these on the session document and
 * showed a list; a list of raw numbers answers no question an operator has, so
 * these rows are read as percentiles.
 *
 * Deliberately *not* stored: session id, IP, or anything else joining a timing
 * to a person. Legacy hung them off the session, which made every page load a
 * behavioural record. Percentiles need none of that — a `userId` is kept only
 * so a report can separate signed-in traffic from anonymous, and is null for
 * anyone who never signed in.
 */
export const pageTimings = pgTable("page_timings", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("pageTiming")),
  /** Route pattern, never the raw URL — `/w/:id/a/:id`, not the ids. */
  route: text("route").notNull(),
  userId: text("user_id"),
  /** Build identity, so a regression can be pinned to a deploy. */
  release: text("release"),
  /** Milliseconds, all from PerformanceNavigationTiming. */
  ttfbMs: integer("ttfb_ms"),
  dnsMs: integer("dns_ms"),
  responseMs: integer("response_ms"),
  domCompleteMs: integer("dom_complete_ms"),
  loadCompleteMs: integer("load_complete_ms"),
  /** navigator.connection, where the browser offers it. */
  effectiveType: text("effective_type"),
  downlinkMbps: doublePrecision("downlink_mbps"),
  rttMs: integer("rtt_ms"),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
});

/** Public perspective shares: capability tokens resolvable without auth. */
export const perspectiveShares = pgTable("perspective_shares", {
  token: text("token").primaryKey(),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  perspectiveId: text("perspective_id").notNull(),
  createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * M60 P2 — public page shares. Same capability model as `perspectiveShares`
 * above, and deliberately so, but the grant is narrower than it looks: the
 * token exposes the page's own title and body prose and nothing else.
 *
 * Live data embedded in that body is NOT covered. Each embed is resolved
 * against the share the embedded thing has in its own right, so publishing a
 * page can never widen access — see `pageShareEmbeds` in routes/public.ts.
 */
export const pageShares = pgTable("page_shares", {
  token: text("token").primaryKey(),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  appId: text("app_id").notNull(),
  /** A row id only means something against the table holding it (M61). */
  pageTypeId: text("page_type_id").notNull(),
  pageId: text("page_id").notNull(),
  createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Data-plane routing: which database holds a workspace's app data.
 * A NULL databaseUrl means the default shared data database. Flipping this
 * pointer (after copying the rows) moves a workspace to dedicated hardware —
 * including a Postgres the customer hosts themselves.
 */
export const workspaceDatabases = pgTable("workspace_databases", {
  workspaceId: text("workspace_id")
    .primaryKey()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  databaseUrl: text("database_url"),
  note: text("note"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * AI usage accounting: one row per completion, whatever paid for it. Kept in
 * the control plane because the provider configuration lives there too, and
 * because budgets are a platform concern rather than app data.
 */
export const aiUsage = pgTable("ai_usage", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("aiUsage")),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  /** NULL when the platform itself spent it (a workflow AI step). */
  userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
  /** Which surface: ask, generate-app, formula, suggest-fields, csv-mapping, workflow… */
  feature: text("feature").notNull(),
  model: text("model").notNull().default(""),
  inputTokens: integer("input_tokens").notNull().default(0),
  outputTokens: integer("output_tokens").notNull().default(0),
  /**
   * What the call cost, in micro-cents (1¢ = 1000 µ¢), priced at the time it
   * was made — see `modules/ai/pricing.ts`.
   *
   * Stored rather than derived on read, because the rate card changes: a
   * report that re-prices last quarter's calls at today's rates is not what
   * anybody was charged. `bigint`-free on purpose — a signed 32-bit integer
   * tops out around $21,000 per *call*, which is not a completion anybody is
   * making, and the sums that could overflow it are done in SQL as bigint.
   */
  costMicrocents: integer("cost_microcents").notNull().default(0),
  /** Whose key paid: "platform" or "workspace". Null for rows predating R3. */
  billedTo: text("billed_to"),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Scheduled workspace backups: one row per snapshot taken (or attempted).
 * The archive itself lives in backup storage (S3 or BACKUPS_DIR) at
 * `location`; the row is the catalog the settings screen lists and the
 * rotation sweep prunes. Failed attempts keep a row too (status "error")
 * so operators can see a workspace whose backups are silently failing.
 */
export const workspaceBackups = pgTable("workspace_backups", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("workspaceBackup")),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  /** "ok" | "error". */
  status: text("status").notNull(),
  /** "scheduled" (cron sweep) or "manual" (settings button). */
  trigger: text("trigger").notNull().default("scheduled"),
  /** Storage key of the zip archive; NULL when the attempt failed. */
  location: text("location"),
  bytes: bigint("bytes", { mode: "number" }).notNull().default(0),
  /** What the snapshot covers, for the list UI. */
  appCount: integer("app_count").notNull().default(0),
  entryCount: integer("entry_count").notNull().default(0),
  error: text("error"),
  takenAt: timestamp("taken_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * B15 guest capture (legacy Prospects): a visitor's name/email/phone,
 * collected by an open app's interstitial before showing data. Lead capture
 * for the app's owner — the row exists even when the visitor never signs up
 * (userId stays NULL for a fully anonymous visitor).
 */
export const prospects = pgTable("prospects", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("prospect")),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  appId: text("app_id").notNull(),
  name: text("name").notNull().default(""),
  email: text("email").notNull().default(""),
  phone: text("phone").notNull().default(""),
  /** Where the capture happened (legacy `origin`) — "openApp" today. */
  origin: text("origin").notNull().default("openApp"),
  /** The visitor's account when they had one (anonymous or real). */
  userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * B33 — SaaS consent: who accepted which version of the platform terms,
 * when. One row per (user, version) — bumping TERMS_VERSION re-prompts
 * everyone, and the old rows stay as the evidence trail (GDPR
 * defensibility is exactly "which text did this user agree to, and when").
 */
export const termsAcceptances = pgTable(
  "terms_acceptances",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => newId("termsAcceptance")),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    version: text("version").notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique().on(table.userId, table.version)],
);

/**
 * B29 — Marketplace: a maker publishes their app, another workspace installs
 * a fresh copy of it. Free (no payments — see the roadmap entry for why),
 * unlike legacy's `market` flag which just linked to the *live* app.
 * `definition` is a snapshot (the same portable shape `applications/import`
 * accepts) taken at publish time and refreshed on republish — installing
 * never touches the source app or its data.
 */
export const marketplaceListings = pgTable("marketplace_listings", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("marketplaceListing")),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  /** The source app this was published from. One listing per app. */
  appId: text("app_id").notNull().unique(),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  category: text("category").notNull().default("other"),
  definition: jsonb("definition").notNull(),
  publishedBy: text("published_by").references(() => users.id, { onDelete: "set null" }),
  installCount: integer("install_count").notNull().default(0),
  publishedAt: timestamp("published_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * C-S7 — which listing an installed app came from, and its price at the time.
 * Control plane on purpose; the migration (0053) says why.
 */
export const marketplaceInstalls = pgTable(
  "marketplace_installs",
  {
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    appId: text("app_id").notNull(),
    listingId: text("listing_id").notNull(),
    /** `{amount, currency}`, null (free), or `"unknown"` (the lookup failed). */
    priceAtInstall: jsonb("price_at_install"),
    installedBy: text("installed_by").references(() => users.id, { onDelete: "set null" }),
    installedAt: timestamp("installed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.appId] }),
    index("marketplace_installs_listing").on(table.listingId),
  ],
);

/** C-S6 — deployment facts that must outlive a process (key/value). */
export const platformFlags = pgTable("platform_flags", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * M49 — custom domains: a hostname that resolves to one application, or
 * (B109) to a whole workspace, so a customer can serve what they built from
 * their own domain. Ownership is proven before activation via a challenge
 * token (a DNS TXT record or an HTTP well-known file). TLS/proxy is a
 * deployment concern (reverse proxy with on-demand certificates) — see
 * docs/OPERATIONS.md.
 */
export const customDomains = pgTable("custom_domains", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("customDomain")),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  /** The application this name opens. NULL (B109): the workspace itself. */
  appId: text("app_id"),
  /** The hostname, lower-cased, no scheme or path (e.g. app.acme.com). */
  domain: text("domain").notNull().unique(),
  /** Random challenge proving control of the domain. */
  verificationToken: text("verification_token").notNull(),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  /** Last time the periodic re-check ran against this domain, pass or fail. */
  lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
  /**
   * When the challenge STARTED failing, cleared on the next success. A domain
   * that keeps failing past the grace window loses `verifiedAt` — otherwise a
   * hostname stays trusted long after its owner stopped pointing it here, and
   * whoever picks the name up next inherits that trust.
   */
  verificationFailedAt: timestamp("verification_failed_at", { withTimezone: true }),
  /** Why the last check failed, for the owner to act on. */
  lastCheckError: text("last_check_error"),
  /**
   * B128 — the last time this deployment was asked for on the name itself.
   * A second question from "is it theirs": a domain can be proved and still
   * point nowhere, or at somebody else's server. NULL: never asked.
   */
  reachCheckedAt: timestamp("reach_checked_at", { withTimezone: true }),
  /**
   * Why that check did not find this deployment; NULL when it did. Never a
   * reason to withdraw `verifiedAt` — only the ownership check does that.
   */
  reachError: text("reach_error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * B38 — a one-time hand-over of a guest account's work to a real account.
 *
 * An agent can create a guest (`sign-in/anonymous`) and build in it, but the
 * session lands in the agent's process rather than the person's browser. This
 * is how the work crosses: redeeming moves the guest's workspaces onto the
 * account of whoever redeems it, *after* they sign in as themselves.
 *
 * It is deliberately **not** a sign-in link. A leaked one costs an app the
 * agent just built; a sign-in link would cost the account. See
 * `0041_guest_claims.sql` for the argument in full.
 */
/**
 * B42 — third-party plugins installed into a workspace at runtime.
 *
 * `manifest` is the validated snapshot of what the installing admin's browser
 * fetched (see `externalPlugin.ts` for why the server itself never fetches
 * it). Snapshot, not reference: what members' browsers render is what was
 * reviewed at install time, and a plugin author editing their hosted manifest
 * changes nothing here until somebody reinstalls. `url` is kept for
 * provenance and future update checks, not consulted at render time.
 */
export const workspacePlugins = pgTable("workspace_plugins", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("workspacePlugin")),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  /** The manifest's own name — unique per workspace (index in 0042). */
  name: text("name").notNull(),
  url: text("url").notNull(),
  manifest: jsonb("manifest").notNull(),
  createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const guestClaims = pgTable("guest_claims", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => newId("guestClaim")),
  /** The guest whose workspaces are on offer. */
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  /** Who took it, and when — the same record `invitations` keeps. */
  redeemedBy: text("redeemed_by").references(() => users.id, { onDelete: "set null" }),
  redeemedAt: timestamp("redeemed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * B6 P3 — assertion ids already spent, so a captured assertion cannot be
 * replayed into a second session.
 *
 * The primary key is the check rather than a lookup-then-insert: two requests
 * racing the same assertion both attempt the insert and exactly one wins,
 * which is the only shape that holds when the deployment runs more than one
 * instance. No workspace, no user — an assertion is spent for the deployment,
 * and the row must survive the account it was about being deleted.
 */
export const samlAssertions = pgTable("saml_assertions", {
  /** The assertion's own ID attribute, verbatim. */
  id: text("id").primaryKey(),
  /** Its NotOnOrAfter — past this, the conditions refuse it anyway. */
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});
