/**
 * Replace every occurrence of the mapped ids in one simultaneous pass.
 *
 * Sequential replaceAll is unsafe here: definitions may use short
 * placeholder ids ("t1", "f2" — the AI/MCP convention), and a later
 * pattern can match inside a UUID produced by an earlier replacement
 * (hex strings contain "f1" all the time). A single alternation pass,
 * longest pattern first, never re-scans its own output.
 */
export function remapIdsInJson(serialized: string, idMap: Map<string, string>): string {
  if (idMap.size === 0) return serialized;
  const escaped = [...idMap.keys()]
    .sort((a, b) => b.length - a.length)
    .map((id) => id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const pattern = new RegExp(escaped.join("|"), "g");
  return serialized.replace(pattern, (match) => idMap.get(match) ?? match);
}
