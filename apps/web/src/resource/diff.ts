export type DiffKind = 'same' | 'added' | 'removed'
export type DiffLine = { text: string; kind: DiffKind; number: number }
export type DiffRow = { before?: DiffLine; after?: DiffLine }

export function compareLines(before: string[], after: string[]): DiffRow[] {
  if (before.length * after.length > 250000) {
    return compareEdges(before, after)
  }
  const width = after.length + 1
  const lengths = new Uint32Array((before.length + 1) * width)
  for (let a = before.length - 1; a >= 0; a--) {
    for (let b = after.length - 1; b >= 0; b--) {
      lengths[a * width + b] =
        before[a] === after[b]
          ? 1 + lengths[(a + 1) * width + b + 1]
          : Math.max(lengths[(a + 1) * width + b], lengths[a * width + b + 1])
    }
  }
  const rows: DiffRow[] = []
  let a = 0
  let b = 0
  while (a < before.length || b < after.length) {
    if (a < before.length && b < after.length && before[a] === after[b]) {
      rows.push({
        before: line(before[a], 'same', ++a),
        after: line(after[b], 'same', ++b),
      })
    } else if (
      a < before.length &&
      (b >= after.length ||
        lengths[(a + 1) * width + b] >= lengths[a * width + b + 1])
    ) {
      rows.push({ before: line(before[a], 'removed', ++a) })
    } else {
      rows.push({ after: line(after[b], 'added', ++b) })
    }
  }
  return rows
}

function line(text: string, kind: DiffKind, number: number): DiffLine {
  return { text, kind, number }
}

// Bound the work on large snapshots while retaining their exact shared prefix and suffix.
function compareEdges(before: string[], after: string[]) {
  let prefix = 0
  let suffix = 0
  const shared = Math.min(before.length, after.length)
  while (prefix < shared && before[prefix] === after[prefix]) prefix++
  while (
    prefix + suffix < shared &&
    before[before.length - 1 - suffix] === after[after.length - 1 - suffix]
  )
    suffix++
  const rows: DiffRow[] = []
  for (let i = 0; i < prefix; i++)
    rows.push({
      before: line(before[i], 'same', i + 1),
      after: line(after[i], 'same', i + 1),
    })
  for (let i = prefix; i < before.length - suffix; i++)
    rows.push({ before: line(before[i], 'removed', i + 1) })
  for (let i = prefix; i < after.length - suffix; i++)
    rows.push({ after: line(after[i], 'added', i + 1) })
  for (let i = suffix; i > 0; i--) {
    const a = before.length - i
    const b = after.length - i
    rows.push({
      before: line(before[a], 'same', a + 1),
      after: line(after[b], 'same', b + 1),
    })
  }
  return rows
}
