import type { CompareAnswer, FieldLike, ViewTable } from "@simitless/plugin-sdk/client";

/** The pure half of the comparison view (B171). */

const LINKS = ["objectselect", "objectsuggest"];
const OPTIONS = ["dropdownselect", "valueselect", "buttonselect"];
const NUMBERS = ["number", "money"];

export const isLink = (field: FieldLike) => LINKS.includes(field.kind);
export const isOption = (field: FieldLike) => OPTIONS.includes(field.kind);
/** A calculation can be a total, and is only known to be one by its values. */
export const isMeasure = (field: FieldLike) =>
  NUMBERS.includes(field.kind) || field.kind === "calculation";
const targetOf = (field: FieldLike | undefined) => field?.config.targetTypeId;

export interface Roles {
  /** The link to what is being answered. */
  group?: FieldLike;
  /** Who the answer is from. */
  who?: FieldLike;
  status?: FieldLike;
  measures: FieldLike[];
  also: FieldLike[];
  /** Of the request's own table. */
  requests?: ViewTable;
  deadline?: FieldLike;
  /** Holds the answer that was chosen, or who it was from. */
  choice?: FieldLike;
  /** Who should answer. */
  expected?: FieldLike;
}

export const choicesOf = (requests: ViewTable, typeId: unknown, who: FieldLike | undefined) =>
  requests.fields.filter(
    (field) =>
      isLink(field) &&
      targetOf(field) !== undefined &&
      [typeId, who && isLink(who) ? targetOf(who) : null].includes(targetOf(field)),
  );
export const expectedOf = (requests: ViewTable, who: FieldLike | undefined) =>
  who && isLink(who)
    ? requests.fields.filter(
        (field) => field.kind === "multiselect" && targetOf(field) === targetOf(who),
      )
    : [];
export const deadlinesOf = (requests: ViewTable) =>
  requests.fields.filter((field) => ["date", "datetime"].includes(field.kind));

const ids = (value: unknown): string[] | null =>
  Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : null;

/** What each field is for: as chosen, or the first that fits. `""` is none. */
export function rolesOf(
  config: Record<string, unknown>,
  fields: FieldLike[],
  tables: ViewTable[],
  typeId: string | undefined,
): Roles {
  const pick = (id: unknown, from: FieldLike[], fallback?: FieldLike) =>
    id === "" ? undefined : (from.find((field) => field.id === id) ?? fallback);
  const links = fields.filter(isLink);
  const group = pick(config.groupFieldId, links, links[0]);
  const others = fields.filter((field) => field !== group);
  const who = pick(
    config.whoFieldId,
    others,
    others.find(isLink) ?? others.find((field) => field.kind === "text"),
  );
  const status = pick(config.statusFieldId, others.filter(isOption), others.find(isOption));
  const measureIds = ids(config.measureIds);
  const measures = measureIds
    ? fields.filter((field) => measureIds.includes(field.id))
    : fields.filter((field) => NUMBERS.includes(field.kind));
  const alsoIds = ids(config.alsoIds) ?? [];
  const requests = tables.find((table) => table.id === targetOf(group));
  const choices = requests ? choicesOf(requests, typeId, who) : [];
  const expected = requests ? expectedOf(requests, who) : [];
  const deadlines = requests ? deadlinesOf(requests) : [];
  return {
    group,
    who,
    status,
    measures,
    also: others.filter((field) => alsoIds.includes(field.id)),
    requests,
    deadline: pick(config.deadlineFieldId, deadlines, deadlines[0]),
    // One that names an answer can only be the choice. One that names a
    // supplier can be anything, so it is not taken without being picked.
    choice: pick(
      config.choiceFieldId,
      choices,
      choices.find((field) => targetOf(field) === typeId),
    ),
    expected: pick(config.expectedFieldId, expected, expected[0]),
  };
}

export function numberOf(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string" || value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export interface Line {
  key: string;
  /** Absent for somebody who should answer and has no record yet. */
  recordId?: string;
  who: unknown;
  data: Record<string, unknown>;
  settled: boolean;
  chosen: boolean;
}

export interface Board {
  settled: Line[];
  waiting: Line[];
  /** The best of each measure, by field. */
  best: Record<string, number>;
  answered: number;
}

export interface Rules {
  /** The states that need nothing more from anybody. */
  doneValues: string[];
  highest: boolean;
}

export function boardOf(
  group: CompareAnswer["groups"][number],
  records: CompareAnswer["records"],
  roles: Roles,
  rules: Rules,
  typeId: string | undefined,
): Board {
  const { who, status, measures, choice } = roles;
  const own = records.filter((record) => record.group === group.id);
  const priced = (data: Record<string, unknown>) =>
    measures.some((field) => numberOf(data[field.id]) !== null);
  const lines: Line[] = own
    .filter((record) => !record.hidden)
    .map(({ id, data }) => {
      const from = who ? data[who.id] : null;
      return {
        key: id,
        recordId: id,
        who: from,
        data,
        // A price is an answer whatever the state still says.
        settled:
          priced(data) ||
          (status ? rules.doneValues.includes(String(data[status.id] ?? "")) : false),
        chosen:
          !!group.chosen && group.chosen === (choice && targetOf(choice) === typeId ? id : from),
      };
    });
  // From every record, the filtered-out ones too: they did answer.
  const heard = new Set(who ? own.map((record) => record.data[who.id]) : []);
  for (const id of group.expected)
    if (typeof id === "string" && !heard.has(id))
      lines.push({
        key: `expected:${id}`,
        who: id,
        data: {},
        settled: false,
        chosen: !!group.chosen && group.chosen === id,
      });

  const best: Record<string, number> = {};
  for (const field of measures)
    for (const line of lines) {
      const value = numberOf(line.data[field.id]);
      if (value === null) continue;
      const known = best[field.id];
      if (known === undefined || (rules.highest ? value > known : value < known))
        best[field.id] = value;
    }

  const [first] = measures;
  const rank = (line: Line) => {
    const value = first ? numberOf(line.data[first.id]) : null;
    if (value === null) return Number.POSITIVE_INFINITY;
    return rules.highest ? -value : value;
  };
  const settled = lines
    .filter((line) => line.settled)
    .sort((a, b) => (rank(a) === rank(b) ? 0 : rank(a) - rank(b)));
  return {
    settled,
    waiting: lines.filter((line) => !line.settled),
    best,
    answered: lines.filter((line) => priced(line.data)).length,
  };
}

/** How far from the best, in percent; null for the best itself. */
export function gapOf(value: unknown, best: number | undefined): number | null {
  const number = numberOf(value);
  if (number === null || best === undefined || best === 0 || number === best) return null;
  return ((number - best) / Math.abs(best)) * 100;
}

/** "2 d 4 h", "1 h 05", "04:59"; null once it has passed. */
export function timeLeft(closesAt: string, now: number): string | null {
  const seconds = Math.floor((Date.parse(closesAt) - now) / 1000);
  if (seconds <= 0) return null;
  const two = (value: number) => String(value).padStart(2, "0");
  const [days, hours, minutes] = [
    Math.floor(seconds / 86_400),
    Math.floor(seconds / 3600) % 24,
    Math.floor(seconds / 60) % 60,
  ];
  if (days > 0) return `${days} d ${hours} h`;
  if (hours > 0) return `${hours} h ${two(minutes)}`;
  return `${two(minutes)}:${two(seconds % 60)}`;
}
