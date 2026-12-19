import type { AppTableSummary, AppViewContext } from "@simitless/plugin-sdk/client";
import { useEffect, useRef, useState } from "react";
import { Place } from "./place";

/**
 * The sun view, as the legacy platform drew it (sunView.html/css,
 * cardStack.css): a scene, not a ring of tiles. Above a horizon is the sky,
 * where the data is structured — the tables, as piles of cards in an arc,
 * each with an arrow down to the app's book on the horizon. Below is the
 * land, where the data is used — workflows and dashboards, with arrows from
 * the book down to them. A reboot drew it as tiles round a circle, which kept
 * the geometry and lost everything that made it read as a picture.
 *
 * The legacy scene was mostly images on assets.simitless.net (the book, the
 * hand-drawn arrows, the workflow and dashboard illustrations). That host is
 * gone and nothing archived them, so they are redrawn here as inline SVG: no
 * request to another host, sharp at any size, and coloured for dark mode.
 *
 * The canvas is drawn at 960 × 700, as the legacy one effectively was, so the
 * arrows can be drawn to exact points, and scaled down to a narrower column.
 * Below the `lg` breakpoint the caller shows the mobile tiles instead, which
 * is also what legacy did. Surfaces are `bg-[#fff]`, not `bg-white`: the app's
 * stylesheet repaints every `.dark .bg-white` grey, over the card's own dark
 * colour, and the names on the cards went grey on grey.
 */

const W = 960;
const H = 700;
const HORIZON = 380;
const CARD = { w: 170, h: 150 };
const BOOK = { x: 390, y: 268, w: 180, h: 224 };

type Point = readonly [number, number];
type Pile = { x: number; y: number; from: Point; via: Point; to: Point };

/**
 * Where a window of one, two or three tables sits, and the arrow each sends
 * to the book. Legacy's sunCardStack-index-N.sunCardStack-cap-M classes,
 * turned into coordinates on this canvas.
 */
const PILES: Record<1 | 2 | 3, Pile[]> = {
  1: [{ x: 395, y: 24, from: [480, 182], via: [505, 222], to: [482, 258] }],
  2: [
    { x: 215, y: 50, from: [300, 208], via: [318, 278], to: [398, 296] },
    { x: 575, y: 50, from: [660, 208], via: [642, 278], to: [562, 296] },
  ],
  3: [
    { x: 95, y: 112, from: [180, 270], via: [250, 340], to: [396, 318] },
    { x: 395, y: 24, from: [480, 182], via: [505, 222], to: [482, 258] },
    { x: 695, y: 112, from: [780, 270], via: [710, 340], to: [564, 318] },
  ],
};

/** How many tables the sky shows at once; legacy paged them in threes. */
const PAGE = 3;

/** A hand-drawn arrow: one curve, a little uneven, with an open head. */
function Arrow({ from, via, to }: { from: Point; via: Point; to: Point }) {
  const [x0, y0] = from;
  const [cx, cy] = via;
  const [x1, y1] = to;
  // The head points along the curve's last tangent (control point → end).
  const angle = Math.atan2(y1 - cy, x1 - cx);
  const head = (turn: number) =>
    `${x1 - 13 * Math.cos(angle + turn)},${y1 - 13 * Math.sin(angle + turn)}`;
  return (
    <g className="stroke-gray-600 dark:stroke-gray-300" fill="none" strokeLinecap="round">
      <path d={`M${x0},${y0} Q${cx},${cy} ${x1},${y1}`} strokeWidth={2.5} />
      <path d={`M${head(0.45)} L${x1},${y1} L${head(-0.45)}`} strokeWidth={2.5} />
    </g>
  );
}

/**
 * A pile of cards: the card that is the link, and two sheets showing under
 * it at legacy's angles (6° and −3°).
 */
function CardPile({
  table,
  pile,
  context,
}: {
  table: AppTableSummary;
  pile: Pile;
  context: AppViewContext;
}) {
  const sheet =
    "absolute inset-0 rounded-sm border border-gray-300 bg-[#fff] dark:border-gray-600 dark:bg-gray-800";
  const count = useRecordCount(context, table.id);
  const newRecord = context.newRecordLink?.(table.id);
  return (
    <div
      className="absolute"
      style={{ left: pile.x, top: pile.y, width: CARD.w, height: CARD.h }}
      data-testid="sun-pile"
    >
      <div className={sheet} style={{ transform: "rotate(-3deg) translateY(5px)" }} />
      <div className={sheet} style={{ transform: "rotate(6deg) translateY(3px)" }} />
      {/* The top card: the table's link above, its record line below. Two
          links side by side rather than one inside the other, which HTML
          does not allow and a screen reader cannot tell apart. */}
      <div className="absolute inset-0 flex flex-col rounded-sm border border-gray-300 bg-[#fff] text-center text-[#111827] shadow-sm transition-[transform,box-shadow] hover:-translate-y-1 hover:shadow-md dark:border-gray-600 dark:bg-gray-900 dark:text-[#f3f4f6]">
        <Place
          link={context.tableLink?.(table.id)}
          onOpen={() => context.openTable(table.id)}
          className="flex min-h-0 flex-1 flex-col items-center justify-center gap-1.5 px-3 pt-3"
        >
          <span className="text-4xl" aria-hidden="true">
            {table.icon || "🗂"}
          </span>
          <span className="line-clamp-2 text-base font-semibold">{table.name}</span>
        </Place>
        <div className="flex items-center justify-between gap-1 px-2 pb-2 text-xs">
          <span className="text-gray-600 dark:text-gray-300" data-testid="sun-pile-count">
            {count}
          </span>
          {newRecord && (
            <a
              {...newRecord}
              className="rounded border border-green-600 px-1.5 py-0.5 font-medium text-green-700 hover:bg-green-50 dark:border-green-500 dark:text-green-300 dark:hover:bg-green-950"
              aria-label={`New record in ${table.name}`}
              title={`New record in ${table.name}`}
            >
              + New
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * "12 records", or "5,000+ records" past the host's cap; nothing while it is
 * asked, or when the host cannot say (an older host has no countRecords).
 * Legacy printed the count on each pile; it is asked here only for the piles
 * on screen, which is why the host gives a function and not a number.
 */
function useRecordCount(context: AppViewContext, typeId: string): string {
  const [text, setText] = useState("");
  // The latest function, without asking again each time the host re-renders
  // and hands over a new one: a count is asked once per table on screen.
  const ask = useRef(context.countRecords);
  ask.current = context.countRecords;
  useEffect(() => {
    const countRecords = ask.current;
    if (!countRecords) return;
    let live = true;
    countRecords(typeId).then(
      ({ count, exact }) => {
        if (!live) return;
        const number = `${count.toLocaleString()}${exact ? "" : "+"}`;
        setText(count === 1 && exact ? "1 record" : `${number} records`);
      },
      () => {
        if (live) setText("");
      },
    );
    return () => {
      live = false;
    };
  }, [typeId]);
  return text;
}

/** The app's book: a closed hardback, its title on the cover. */
function Book({ name, icon }: { name: string; icon?: string | null }) {
  return (
    <div
      className="absolute"
      style={{ left: BOOK.x, top: BOOK.y, width: BOOK.w, height: BOOK.h }}
      data-testid="sun-book"
    >
      <svg
        viewBox="0 0 180 224"
        className="absolute inset-0 h-full w-full drop-shadow-lg"
        aria-hidden="true"
      >
        {/* the page block, seen past the cover's edge */}
        <path d="M24 10 H170 a6 6 0 0 1 6 6 V212 a6 6 0 0 1 -6 6 H24 Z" fill="#F4EEDC" />
        {[0, 1, 2, 3, 4].map((line) => (
          <path
            key={line}
            d={`M171 ${22 + line * 2} V${206 + line * 2}`}
            stroke="#D9CFB4"
            strokeWidth={0.8}
          />
        ))}
        {/* the cover, in the brand's night blue */}
        <rect x="4" y="4" width="164" height="210" rx="7" fill="#26284F" />
        {/* the spine */}
        <rect x="4" y="4" width="20" height="210" rx="6" fill="#1A1B3A" />
        <path d="M24 6 V212" stroke="#3B3E72" strokeWidth={1.5} />
        {[38, 186].map((y) => (
          <path key={y} d={`M7 ${y} H21`} stroke="#C9A85C" strokeWidth={2} />
        ))}
        {/* a gilt frame, and a star of the logo's sky at its head */}
        <rect
          x="34"
          y="16"
          width="122"
          height="186"
          rx="4"
          fill="none"
          stroke="#C9A85C"
          strokeWidth={1.5}
        />
        <path
          d="M95 26 l3 7 7 0.6 -5.4 4.6 1.7 7 -6.3 -3.8 -6.3 3.8 1.7 -7 -5.4 -4.6 7 -0.6 z"
          fill="#C9A85C"
        />
        {/* the ribbon */}
        <path d="M128 214 V236 l6 -6 6 6 V214" fill="#C0392B" transform="translate(0 -12)" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 pr-1 pl-8 text-center font-serif text-gray-200">
        {icon && (
          <span className="text-3xl" aria-hidden="true">
            {icon}
          </span>
        )}
        <p className="line-clamp-4 px-2 text-xl leading-tight">{name}</p>
      </div>
    </div>
  );
}

/** Workflows: steps joined by arrows, turned by a gear. */
function WorkflowsPicture() {
  return (
    <svg viewBox="0 0 160 120" className="h-28 w-40" aria-hidden="true">
      <rect x="6" y="14" width="44" height="28" rx="6" fill="#4F8EF7" />
      <rect x="6" y="78" width="44" height="28" rx="6" fill="#5BBE7A" />
      <rect x="110" y="46" width="44" height="28" rx="6" fill="#F6A33A" />
      <g fill="none" stroke="#6B7280" strokeWidth={3} strokeLinecap="round">
        <path d="M50 28 C80 28 80 60 108 60" />
        <path d="M50 92 C80 92 80 60 108 60" />
        <path d="M100 53 L109 60 L100 67" />
      </g>
      <g transform="translate(80 60)">
        <circle r="15" fill="#8E6BD9" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((turn) => (
          <rect
            key={turn}
            x="-4"
            y="-21"
            width="8"
            height="9"
            rx="2"
            fill="#8E6BD9"
            transform={`rotate(${turn})`}
          />
        ))}
        <circle r="6" fill="white" />
      </g>
    </svg>
  );
}

/** Dashboards: a board with a bar chart, a line and a pie. */
function DashboardsPicture() {
  return (
    <svg viewBox="0 0 160 120" className="h-28 w-40" aria-hidden="true">
      <rect
        x="4"
        y="6"
        width="152"
        height="108"
        rx="8"
        fill="white"
        stroke="#9CA3AF"
        strokeWidth={2}
      />
      <rect x="4" y="6" width="152" height="16" rx="8" fill="#26284F" />
      <rect x="18" y="74" width="12" height="28" rx="2" fill="#4F8EF7" />
      <rect x="36" y="56" width="12" height="46" rx="2" fill="#4F8EF7" />
      <rect x="54" y="64" width="12" height="38" rx="2" fill="#4F8EF7" />
      <rect x="72" y="40" width="12" height="62" rx="2" fill="#4F8EF7" />
      <path
        d="M16 58 L40 44 L60 50 L84 30"
        fill="none"
        stroke="#F6A33A"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <g transform="translate(122 68)">
        <circle r="24" fill="#5BBE7A" />
        <path d="M0 0 V-24 A24 24 0 0 1 22.8 7.4 Z" fill="#8E6BD9" />
        <path d="M0 0 L22.8 7.4 A24 24 0 0 1 -6 23.2 Z" fill="#F6A33A" />
      </g>
    </svg>
  );
}

const LAND_PLACE =
  "absolute flex w-48 flex-col items-center gap-1 rounded-xl p-2 text-center transition-transform hover:-translate-y-1 hover:bg-white/60 dark:hover:bg-white/5";

export function SunScene({ context }: { context: AppViewContext }) {
  const { tables } = context;
  const [start, setStart] = useState(0);
  // A table removed while the view is open must not leave the sky empty.
  const first = start < tables.length ? start : 0;
  const shown = tables.slice(first, first + PAGE);
  const piles = shown.length > 0 ? PILES[shown.length as 1 | 2 | 3] : [];
  const more =
    "absolute top-[290px] z-10 flex w-28 flex-col whitespace-nowrap items-center text-xs text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white";

  // The canvas keeps its own coordinates and is scaled down to the column it
  // is given: an app page with its sidebar open is narrower than 960 px, and
  // a scrollbar under a picture cuts it in two.
  const frame = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const fit = () => setScale(Math.min(1, element.clientWidth / W));
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={frame} className="overflow-hidden py-4" style={{ height: H * scale + 32 }}>
      <div
        className="relative mx-auto overflow-hidden"
        style={{ width: W, height: H, transform: `scale(${scale})`, transformOrigin: "top left" }}
        data-testid="sun-scene"
      >
        {/* the sky: where the data is structured and entered */}
        <div
          className="absolute inset-x-0 top-0 bg-[radial-gradient(ellipse_farthest-corner_at_bottom,rgba(208,237,255,1)_0%,rgba(208,237,255,0)_73%)] dark:bg-[radial-gradient(ellipse_farthest-corner_at_bottom,rgba(56,92,150,0.55)_0%,rgba(56,92,150,0)_73%)]"
          style={{ height: HORIZON }}
        >
          <span className="absolute bottom-3 left-5 whitespace-nowrap text-sm font-bold text-orange-500 dark:text-orange-300">
            ⛁ Data structuring and input space
          </span>
        </div>
        {/* the land: where the data is analysed and put to work */}
        <div
          className="absolute inset-x-0 bottom-0 bg-[radial-gradient(ellipse_farthest-corner_at_top,rgba(208,248,219,1)_0%,rgba(208,248,219,0)_73%)] dark:bg-[radial-gradient(ellipse_farthest-corner_at_top,rgba(60,130,90,0.5)_0%,rgba(60,130,90,0)_73%)]"
          style={{ top: HORIZON }}
        >
          <span className="absolute top-4 right-5 whitespace-nowrap text-sm font-bold text-purple-700 dark:text-purple-300">
            Data analysis and exploitation space ⚙
          </span>
        </div>
        <div
          className="absolute inset-x-0 h-[5px] bg-gray-700 dark:bg-gray-400"
          style={{ top: HORIZON - 2 }}
        />

        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="pointer-events-none absolute inset-0"
          width={W}
          height={H}
          aria-hidden="true"
        >
          {piles.map((pile) => (
            <Arrow key={`${pile.x}-${pile.y}`} from={pile.from} via={pile.via} to={pile.to} />
          ))}
          <Arrow from={[392, 452]} via={[330, 470]} to={[292, 530]} />
          <Arrow from={[568, 452]} via={[630, 470]} to={[668, 530]} />
        </svg>

        {shown.length === 0 ? (
          <p className="absolute inset-x-0 top-28 text-center text-lg text-gray-600 dark:text-gray-300">
            This app has no tables yet.
          </p>
        ) : (
          shown.map((table, index) => (
            <CardPile key={table.id} table={table} pile={piles[index]!} context={context} />
          ))
        )}

        {first > 0 && (
          <button
            type="button"
            className={more}
            style={{ left: 8 }}
            onClick={() => setStart(Math.max(0, first - PAGE))}
          >
            <span className="text-5xl leading-none text-red-500">…</span>
            Previous tables
          </button>
        )}
        {first + PAGE < tables.length && (
          <button
            type="button"
            className={more}
            style={{ right: 8 }}
            onClick={() => setStart(first + PAGE)}
          >
            <span className="text-5xl leading-none text-red-500">…</span>
            Next tables
          </button>
        )}

        <Book name={context.appName} icon={context.appIcon} />

        <Place
          link={context.workflowsLink}
          onOpen={context.openWorkflows}
          className={LAND_PLACE}
          style={{ left: 120, top: 520 }}
        >
          <WorkflowsPicture />
          <span className="text-lg font-semibold">Workflows</span>
        </Place>
        <Place
          link={context.dashboardsLink}
          onOpen={context.openDashboards}
          className={LAND_PLACE}
          style={{ left: 648, top: 520 }}
        >
          {/* Legacy greyed the picture while there was nothing to open yet. */}
          <span className={context.dashboards.length === 0 ? "opacity-60 grayscale" : undefined}>
            <DashboardsPicture />
          </span>
          <span className="text-lg font-semibold">Dashboards</span>
        </Place>
      </div>
    </div>
  );
}
