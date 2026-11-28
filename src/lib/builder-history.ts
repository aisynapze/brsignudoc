export type History<T> = { past: T[]; present: T; future: T[] };
export function startHistory<T>(present: T): History<T> {
  return { past: [], present, future: [] };
}
export function editHistory<T>(
  history: History<T>,
  next: T,
  equal: (a: T, b: T) => boolean,
  limit = 50,
): History<T> {
  if (equal(history.present, next)) return history;
  return {
    past: [...history.past, history.present].slice(-limit),
    present: next,
    future: [],
  };
}
export function undoHistory<T>(history: History<T>): History<T> {
  if (!history.past.length) return history;
  return {
    past: history.past.slice(0, -1),
    present: history.past.at(-1)!,
    future: [history.present, ...history.future],
  };
}
export function redoHistory<T>(history: History<T>): History<T> {
  if (!history.future.length) return history;
  return {
    past: [...history.past, history.present],
    present: history.future[0]!,
    future: history.future.slice(1),
  };
}
