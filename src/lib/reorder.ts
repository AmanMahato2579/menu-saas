/** Move `sourceId` to sit immediately before/after `targetId` in `list`. */
export function reorderList<T>(
  list: T[],
  getId: (x: T) => string,
  sourceId: string,
  targetId: string,
  before: boolean
): T[] {
  const ids = list.map(getId);
  const s = ids.indexOf(sourceId);
  const t = ids.indexOf(targetId);
  if (s < 0 || t < 0 || s === t) return list;
  let pos = before ? t : t + 1;
  if (s < pos) pos -= 1;
  const next = [...list];
  const [moved] = next.splice(s, 1);
  next.splice(pos, 0, moved);
  return next;
}
