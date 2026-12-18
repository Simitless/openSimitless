import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { api } from "../api";
import { authClient, useSession } from "../auth-client";
import Wordmark from "../components/Wordmark";
import { SIGN_IN_HREF } from "../frontDoor";
import { useI18n } from "../i18n";
import { clientRegistry } from "../plugins";
import { usePageMeta } from "../seo";

/**
 * Real starter templates (M21) with their branded icons. Each card opens the
 * template's demo page (M32), where the visitor can see its tables and fields
 * and turn it into a working app in one click.
 */
function TemplateShowcase() {
  const templates = useQuery({ queryKey: ["templates"], queryFn: api.templates });
  const list = templates.data ?? [];
  if (list.length === 0) return null;
  const featured = list.filter((t) => t.image).slice(0, 12);
  return (
    <div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {featured.map((template) => (
          <Link
            key={template.slug}
            to="/templates/$slug"
            params={{ slug: template.slug }}
            className="flex items-center gap-3 rounded-xl border p-3 transition hover:border-blue-400 hover:bg-blue-50/40 dark:hover:bg-blue-950/20"
            title={template.description}
          >
            <img
              src={`/api/templates/${template.slug}/icon`}
              alt=""
              loading="lazy"
              className="size-10 shrink-0 rounded-lg object-cover"
            />
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{template.name}</span>
              <span className="block text-xs text-gray-500 dark:text-gray-400">
                {template.tables} data type{template.tables > 1 ? "s" : ""}
              </span>
            </span>
          </Link>
        ))}
      </div>
      <p className="mt-4 text-center text-sm text-gray-500 dark:text-gray-400">
        <Link className="text-blue-600 hover:underline" to="/templates">
          Browse all {list.length} templates →
        </Link>
      </p>
    </div>
  );
}

/**
 * Open-source platform welcome page (M32). A generic, self-host-friendly
 * landing: concept carousel, how-it-works, and a clear call to action. The
 * branded Simitless marketing site (registered logo, pricing) lives in the
 * commercial layer and overrides this — so a self-hoster keeps a working
 * front page they can replace with their own.
 *
 * The concept carousel is illustrative; the "Ready-made templates" section
 * below shows the real M21 catalogue (branded icons served from the API).
 */

interface DemoModel {
  icon: string;
  name: string;
  blurb: string;
  tables: string[];
}

const DEMO_MODELS: DemoModel[] = [
  {
    icon: "📇",
    name: "CRM",
    blurb: "Track leads, contacts and deals, and email customers from templates.",
    tables: ["Contacts", "Companies", "Deals", "Activities"],
  },
  {
    icon: "📦",
    name: "Inventory",
    blurb: "Products, stock levels and suppliers with barcodes and low-stock alerts.",
    tables: ["Products", "Suppliers", "Movements"],
  },
  {
    icon: "🗓️",
    name: "Project tracker",
    blurb: "Tasks on a kanban board or a Gantt chart, with owners and due dates.",
    tables: ["Projects", "Tasks", "People"],
  },
  {
    icon: "🎫",
    name: "Event planner",
    blurb: "Guests, sessions and a calendar view — collect RSVPs through a public form.",
    tables: ["Events", "Guests", "Sessions"],
  },
  {
    icon: "🌱",
    name: "Garden log",
    blurb: "Plants and observations with computed growth and a map of your beds.",
    tables: ["Plants", "Observations"],
  },
  {
    icon: "📚",
    name: "Library",
    blurb: "Catalogue books, track loans, and see who has what at a glance.",
    tables: ["Books", "Members", "Loans"],
  },
];

// Counts derived from the live plugin registry so the copy never drifts from
// what the build actually ships (+1 view for the built-in table).
const FIELD_TYPE_COUNT = clientRegistry.listFieldTypes().length;
const VIEW_COUNT = clientRegistry.listViews().length + 1;

const CONCEPTS: { icon: string; title: string; text: string }[] = [
  {
    icon: "🗂",
    title: "Data types",
    text: "Model anything as a data type — nest sub-types, link records across them.",
  },
  {
    icon: "🔤",
    title: `${FIELD_TYPE_COUNT} field types`,
    text: "Text, money, dates, ratings, files, maps, barcodes, formulas and more.",
  },
  {
    icon: "👁",
    title: `${VIEW_COUNT} views`,
    text: "See the same data as a table, cards, kanban, calendar, map, gallery…",
  },
  {
    icon: "📊",
    title: "Dashboards",
    text: "Charts and stats over your data, built from the same fields.",
  },
  {
    icon: "⚡",
    title: "Automations",
    text: "Workflows that create, update, call webhooks — or run an AI step.",
  },
  {
    icon: "✨",
    title: "AI",
    text: "Describe an app and generate it, or ask questions about your data.",
  },
];

function Carousel() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % DEMO_MODELS.length), 4000);
    return () => clearInterval(timer);
  }, [paused]);
  const model = DEMO_MODELS[index]!;

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: not a widget (no role fits "pauses on hover/focus"), just an auto-pause listener — the carousel's prev/dot/next buttons below are already fully keyboard-operable on their own; onFocus/onBlur (WCAG 2.2.2) extend the same pause the mouse gets to keyboard users tabbing through those buttons
    <div
      className="mx-auto max-w-xl"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="rounded-2xl border bg-white p-8 text-center shadow-sm dark:bg-gray-900">
        <div className="mb-3 text-5xl">{model.icon}</div>
        <h3 className="mb-1 text-xl font-semibold">{model.name}</h3>
        <p className="mb-4 text-gray-500 dark:text-gray-400">{model.blurb}</p>
        <div className="flex flex-wrap justify-center gap-2">
          {model.tables.map((table) => (
            <span
              key={table}
              className="rounded-full bg-blue-50 px-3 py-1 text-sm text-blue-700 dark:bg-blue-950 dark:text-blue-300"
            >
              🗂 {table}
            </span>
          ))}
        </div>
      </div>
      <div className="mt-4 flex items-center justify-center gap-2">
        <button
          type="button"
          className="rounded-full border px-2 py-1 text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
          onClick={() => setIndex((i) => (i - 1 + DEMO_MODELS.length) % DEMO_MODELS.length)}
          aria-label="Previous"
        >
          ‹
        </button>
        {DEMO_MODELS.map((entry, i) => (
          <button
            key={entry.name}
            type="button"
            aria-label={entry.name}
            className={`h-2 w-2 rounded-full ${i === index ? "bg-blue-600" : "bg-gray-300 dark:bg-gray-600"}`}
            onClick={() => setIndex(i)}
          />
        ))}
        <button
          type="button"
          className="rounded-full border px-2 py-1 text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
          onClick={() => setIndex((i) => (i + 1) % DEMO_MODELS.length)}
          aria-label="Next"
        >
          ›
        </button>
      </div>
    </div>
  );
}

export default function WelcomePage() {
  const navigate = useNavigate();
  const session = useSession();
  const { language } = useI18n();
  const [pending, setPending] = useState(false);
  const signedIn = Boolean(session.data);
  usePageMeta(
    "Simitless — build your own data application",
    "Create custom data applications without code: tables, forms, views, automation and sharing — your data, your structure.",
    language,
  );

  const tryFree = () => {
    if (signedIn) {
      void navigate({ to: "/" });
      return;
    }
    setPending(true);
    void authClient.signIn.anonymous().then((result) => {
      setPending(false);
      if (!result.error) void navigate({ to: "/" });
    });
  };

  return (
    <div className="min-h-screen font-sans">
      {/* Wraps, and the links stay on one line each: wordmark + Templates +
        Marketplace + the sign-in button come to 418px, which pushed a phone
        sideways by 28px on every public page. Found by the 2026-08-14 walk. */}
      <header className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-y-2 px-6 py-5">
        <Wordmark />
        <div className="flex items-center gap-2 text-sm">
          <button
            type="button"
            className="rounded-lg px-3 py-1.5 text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"
            onClick={() =>
              void (signedIn ? navigate({ to: "/" }) : navigate({ href: SIGN_IN_HREF }))
            }
          >
            {signedIn ? "My workspaces" : "Sign in"}
          </button>
          <button
            type="button"
            className="rounded-lg bg-blue-600 px-3 py-1.5 text-white hover:bg-blue-700 disabled:opacity-50"
            disabled={pending}
            onClick={tryFree}
          >
            {signedIn ? "Open the app" : "Try it free"}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6">
        <section className="py-12 text-center sm:py-20">
          <h1 className="mx-auto max-w-2xl text-4xl font-bold tracking-tight sm:text-5xl">
            Build the app your data needs — without code.
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-gray-500 dark:text-gray-400">
            Simitless turns tables, fields and views into a working app: dashboards, automations,
            sharing and AI included. Open source, self-hostable, yours to shape.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              className="rounded-lg bg-blue-600 px-6 py-3 text-white hover:bg-blue-700 disabled:opacity-50"
              disabled={pending}
              onClick={tryFree}
            >
              {signedIn ? "Open the app →" : "Try it free — no account needed"}
            </button>
            <a
              className="rounded-lg border px-6 py-3 hover:bg-gray-50 dark:hover:bg-gray-800"
              href="https://github.com/Simitless/openSimitless"
              target="_blank"
              rel="noreferrer"
            >
              View the source
            </a>
          </div>
        </section>

        <section className="py-8">
          <h2 className="mb-6 text-center text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            What you can build
          </h2>
          <Carousel />
        </section>

        <section className="py-8">
          <h2 className="mb-6 text-center text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            Ready-made templates
          </h2>
          <TemplateShowcase />
        </section>

        <section className="py-12">
          <h2 className="mb-6 text-center text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            How it works
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {CONCEPTS.map((concept) => (
              <div key={concept.title} className="rounded-xl border p-5">
                <div className="mb-2 text-2xl">{concept.icon}</div>
                <h3 className="mb-1 font-semibold">{concept.title}</h3>
                <p className="text-sm text-gray-500 dark:text-gray-400">{concept.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="py-12 text-center">
          <h2 className="text-2xl font-semibold">Start with a blank app or a template.</h2>
          <p className="mx-auto mt-2 max-w-xl text-gray-500 dark:text-gray-400">
            Try it free as a guest — your data stays put, and you can claim your account any time.
          </p>
          <button
            type="button"
            className="mt-6 rounded-lg bg-blue-600 px-6 py-3 text-white hover:bg-blue-700 disabled:opacity-50"
            disabled={pending}
            onClick={tryFree}
          >
            {signedIn ? "Open the app →" : "Get started"}
          </button>
        </section>
      </main>

      <footer className="mx-auto max-w-5xl px-6 py-10 text-center text-gray-500 dark:text-gray-400 text-sm">
        <Wordmark size={20} /> · Open-source no-code data platform (AGPL-3.0).
        {/*
          The security page is only a differentiator if a prospect can reach
          it. A page with no link into it is the same failure this platform
          keeps finding in its own features — built, correct, unreachable.
        */}
        <span className="mt-2 block">
          <Link className="hover:text-blue-600" to="/security">
            Security
          </Link>
          {" · "}
          <Link className="hover:text-blue-600" to="/your-data">
            Your data
          </Link>
          {" · "}
          <Link className="hover:text-blue-600" to="/how-to-compare">
            How to compare
          </Link>
          {" · "}
          <Link className="hover:text-blue-600" to="/terms">
            Terms
          </Link>
          {" · "}
          <Link className="hover:text-blue-600" to="/privacy">
            Privacy
          </Link>
        </span>
      </footer>
    </div>
  );
}
