import { fuzzyFindBills, normalize } from "./fuzzy";

// The options of the last ambiguous lookup per chat and command, so "!rmconta 2" picks
// the second one listed. They expire after a few minutes.
const PENDING_TTL_MS = 5 * 60 * 1000;
const pending = new Map<string, { ids: number[]; at: number }>();

export type Pick<T> =
  | { kind: "one"; bill: T }
  | { kind: "many"; options: T[] }
  | { kind: "none" };

export function pickBill<T extends { id: number; name: string }>(
  key: string, // chat + command
  query: string,
  bills: T[],
): Pick<T> {
  const q = query.trim();

  if (/^\d+$/.test(q)) {
    const last = pending.get(key);
    if (last && Date.now() - last.at < PENDING_TTL_MS) {
      const bill = bills.find((b) => b.id === last.ids[Number(q) - 1]);
      if (bill) {
        pending.delete(key);
        return { kind: "one", bill };
      }
    }
  }

  const matches = fuzzyFindBills(q, bills);
  if (matches.length === 0) return { kind: "none" };
  if (matches.length === 1) return { kind: "one", bill: matches[0] };

  // the exact name wins: accents first ("Cuiaba" vs "Cuiabá"), then without them
  const lower = q.toLowerCase();
  const literal = matches.filter((b) => b.name.trim().toLowerCase() === lower);
  if (literal.length === 1) return { kind: "one", bill: literal[0] };
  const loose = matches.filter((b) => normalize(b.name) === normalize(q));
  if (loose.length === 1) return { kind: "one", bill: loose[0] };

  pending.set(key, { ids: matches.map((b) => b.id), at: Date.now() });
  return { kind: "many", options: matches };
}
