export function jsonError(source: string, issue: unknown) {
  const message = issue instanceof Error ? issue.message : ''
  const location = /line (\d+) column (\d+)/i.exec(message)
  if (location)
    return (
      'Invalid JSON at line ' + location[1] + ', column ' + location[2] + '.'
    )
  const position = /position (\d+)/i.exec(message)
  // A JSON parser may omit offsets for unexpected end and invalid initial tokens.
  const offset = position
    ? Number(position[1])
    : /end/i.test(message)
    ? source.length
    : 0
  const lines = source.slice(0, offset).split('\n')
  return (
    'Invalid JSON at line ' +
    lines.length +
    ', column ' +
    (lines[lines.length - 1].length + 1) +
    '.'
  )
}

export function jsonTokens(source: string) {
  const pattern =
    /"(?:\\.|[^"\\])*"(?:\s*(?=:))?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[{}[\],:]/g
  const tokens = []
  let offset = 0
  for (const match of source.matchAll(pattern)) {
    const index = match.index
    const text = match[0]
    if (index > offset)
      tokens.push({ text: source.slice(offset, index), kind: '' })
    const kind = text.startsWith('"')
      ? source[index + text.length] === ':'
        ? 'key'
        : 'string'
      : /^[\d-]/.test(text)
      ? 'number'
      : /^[a-z]/.test(text)
      ? 'literal'
      : 'punctuation'
    tokens.push({ text, kind })
    offset = index + text.length
  }
  if (offset < source.length)
    tokens.push({ text: source.slice(offset), kind: '' })
  return tokens
}
