export interface BlogCategoryOption {
  value: string
  label: string
}

export const BLOG_CATEGORIES: BlogCategoryOption[] = [
  { value: 'tech', label: 'Tech Teaching' },
  { value: 'business', label: 'Business Decisions' },
  { value: 'marketing', label: 'Marketing Tips' },
  { value: 'content', label: 'Content Strategy' },
]

export interface PortableTextSpan {
  _type: 'span'
  _key: string
  text: string
  marks: string[]
}

export interface PortableTextMarkDef {
  _key: string
  _type: 'link'
  href: string
}

export interface PortableTextTextBlock {
  _type: 'block'
  _key: string
  style: 'normal' | 'h1' | 'h2' | 'h3' | 'h4' | 'blockquote'
  listItem?: 'bullet' | 'number'
  level?: number
  markDefs: PortableTextMarkDef[]
  children: PortableTextSpan[]
}

export interface PortableTextCodeBlock {
  _type: 'codeBlock'
  _key: string
  language?: string
  code: string
}

export interface PortableTextExternalImageBlock {
  _type: 'externalImage'
  _key: string
  url: string
  alt?: string
}

export interface PortableTextDividerBlock {
  _type: 'divider'
  _key: string
}

export interface PortableTextTableBlock {
  _type: 'tableBlock'
  _key: string
  headers: string[]
  rows: string[][]
}

export interface PortableTextSanityImageBlock {
  _type: 'image'
  _key: string
  alt?: string
  caption?: string
  asset?: { _type?: string; _ref?: string; url?: string }
}

export type PortableTextBlock =
  | PortableTextTextBlock
  | PortableTextCodeBlock
  | PortableTextExternalImageBlock
  | PortableTextDividerBlock
  | PortableTextTableBlock
  | PortableTextSanityImageBlock

export function slugifyTitle(input: string): string {
  const cleaned = (input || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96)
    .replace(/-+$/g, '')
  return cleaned || 'untitled-post'
}

export function estimateReadTimeMinutes(text: string): number {
  const words = (text || '').trim().split(/\s+/).filter(Boolean).length
  return Math.max(1, Math.ceil(words / 220))
}

export function normalizeMarkdownLineEndings(input: string): string {
  return (input || '').replace(/\r\n?/g, '\n')
}

export function stripDuplicateLeadingH1(markdown: string, title?: string): string {
  const normalized = normalizeMarkdownLineEndings(markdown).replace(/^\n+/, '')
  if (!normalized || !title?.trim()) return normalized

  const lines = normalized.split('\n')
  const firstMatch = lines[0]?.trim().match(/^#\s+(.+)$/)
  if (!firstMatch) return normalized

  const normText = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, '')
  if (normText(firstMatch[1]) !== normText(title)) {
    return normalized
  }

  let idx = 1
  while (idx < lines.length && !lines[idx].trim()) {
    idx += 1
  }
  return lines.slice(idx).join('\n')
}

const CATEGORY_ALIASES: Record<string, string> = {
  tech: 'tech',
  'tech teaching': 'tech',
  technology: 'tech',
  engineering: 'tech',
  cloud: 'tech',
  devops: 'tech',
  'web-development': 'tech',
  'web development': 'tech',
  software: 'tech',
  programming: 'tech',
  tutorial: 'tech',
  'web-design': 'tech',
  'web design': 'tech',
  business: 'business',
  'business decisions': 'business',
  strategy: 'business',
  'business-strategy': 'business',
  'business strategy': 'business',
  entrepreneurship: 'business',
  'nigeria-business': 'business',
  sme: 'business',
  marketing: 'marketing',
  'marketing tips': 'marketing',
  growth: 'marketing',
  seo: 'marketing',
  'digital-marketing': 'marketing',
  'digital marketing': 'marketing',
  'social-media': 'marketing',
  'social media': 'marketing',
  branding: 'marketing',
  content: 'content',
  'content strategy': 'content',
  guide: 'content',
  blog: 'content',
  copywriting: 'content',
  education: 'tech',
}

export function getCategoryLabel(value: string): string {
  const key = (value || '').trim().toLowerCase()
  const known = BLOG_CATEGORIES.find((c) => c.value === key)
  if (known) return known.label
  return key
    .replace(/[-_]+/g, ' ')
    .replace(/\b[a-z]/g, (ch) => ch.toUpperCase())
}

export function normalizeCategories(input: unknown): string[] {
  const rawList: string[] = Array.isArray(input)
    ? input.map((v) => String(v ?? '').trim()).filter(Boolean)
    : typeof input === 'string'
      ? input
          .split(',')
          .map((v) => v.trim())
          .filter(Boolean)
      : []

  const normalized: string[] = []
  const seen = new Set<string>()
  for (const item of rawList) {
    const key = item.toLowerCase()
    const mapped =
      CATEGORY_ALIASES[key] ??
      key.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    if (mapped && !seen.has(mapped)) {
      seen.add(mapped)
      normalized.push(mapped)
    }
  }
  return normalized
}

export function normalizeTags(input: unknown): string[] {
  const rawList: string[] = Array.isArray(input)
    ? input.map((v) => String(v ?? '').trim()).filter(Boolean)
    : typeof input === 'string'
      ? input
          .split(/[,\n]+|\s+(?=#)/)
          .map((v) => v.trim())
          .filter(Boolean)
      : []

  const normalized: string[] = []
  const seen = new Set<string>()
  for (const item of rawList) {
    const cleaned = item.replace(/^#+/, '').trim()
    if (!cleaned) continue
    const lower = cleaned.toLowerCase()
    if (!seen.has(lower)) {
      seen.add(lower)
      normalized.push(cleaned)
    }
  }
  return normalized
}

function makeKey(prefix: string, counter: { value: number }): string {
  counter.value += 1
  return `${prefix}-${counter.value.toString(36)}`
}

function isSafeHref(rawUrl: string): boolean {
  const trimmed = rawUrl.trim()
  if (trimmed.startsWith('/')) return true
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:'
  } catch {
    return false
  }
}

function addMarks(base: string[], ...extra: string[]): string[] {
  const out = [...base]
  for (const m of extra) {
    if (!out.includes(m)) out.push(m)
  }
  return out
}

function findClosingDelimiter(
  text: string,
  from: number,
  delimiter: string,
  requireBoundaryAfter = false
): number {
  let idx = text.indexOf(delimiter, from)
  while (idx !== -1) {
    if (idx > from && !/\s/.test(text[idx - 1])) {
      const after = idx + delimiter.length
      if (!requireBoundaryAfter || after >= text.length || !/[A-Za-z0-9_]/.test(text[after])) {
        return idx
      }
    }
    idx = text.indexOf(delimiter, idx + 1)
  }
  return -1
}

function parseInlineInto(
  text: string,
  activeMarks: string[],
  counter: { value: number },
  children: PortableTextSpan[],
  markDefs: PortableTextMarkDef[]
): void {
  let plain = ''
  let pos = 0

  const flushPlain = () => {
    if (!plain) return
    children.push({
      _type: 'span',
      _key: makeKey('s', counter),
      text: plain,
      marks: [...activeMarks],
    })
    plain = ''
  }

  while (pos < text.length) {
    const ch = text[pos]

    // Inline code: `code`
    if (ch === '`') {
      const closeCode = text.indexOf('`', pos + 1)
      if (closeCode > pos + 1) {
        flushPlain()
        children.push({
          _type: 'span',
          _key: makeKey('s', counter),
          text: text.slice(pos + 1, closeCode),
          marks: addMarks(activeMarks, 'code'),
        })
        pos = closeCode + 1
        continue
      }
    }

    // Inline link: [label](href)
    if (ch === '[') {
      const closeBracket = text.indexOf(']', pos + 1)
      if (closeBracket > pos + 1 && text[closeBracket + 1] === '(') {
        const closeParen = text.indexOf(')', closeBracket + 2)
        if (closeParen > closeBracket + 2) {
          const href = text.slice(closeBracket + 2, closeParen).trim()
          if (href && !/\s/.test(href) && isSafeHref(href)) {
            flushPlain()
            const linkKey = makeKey('lnk', counter)
            markDefs.push({ _key: linkKey, _type: 'link', href })
            const label = text.slice(pos + 1, closeBracket)
            parseInlineInto(label, addMarks(activeMarks, linkKey), counter, children, markDefs)
            pos = closeParen + 1
            continue
          }
        }
      }
    }

    // Bold-italic: ***text***
    if (
      text.startsWith('***', pos) &&
      pos + 4 < text.length &&
      !/\s/.test(text[pos + 3])
    ) {
      const closeTriple = findClosingDelimiter(text, pos + 3, '***')
      if (closeTriple > pos + 3) {
        flushPlain()
        parseInlineInto(
          text.slice(pos + 3, closeTriple),
          addMarks(activeMarks, 'strong', 'em'),
          counter,
          children,
          markDefs
        )
        pos = closeTriple + 3
        continue
      }
    }

    // Bold: **text**
    if (
      text.startsWith('**', pos) &&
      pos + 3 < text.length &&
      !/\s/.test(text[pos + 2])
    ) {
      const closeBold = findClosingDelimiter(text, pos + 2, '**')
      if (closeBold > pos + 2) {
        flushPlain()
        parseInlineInto(
          text.slice(pos + 2, closeBold),
          addMarks(activeMarks, 'strong'),
          counter,
          children,
          markDefs
        )
        pos = closeBold + 2
        continue
      }
    }

    // Bold: __text__
    if (
      text.startsWith('__', pos) &&
      (pos === 0 || !/[A-Za-z0-9_]/.test(text[pos - 1])) &&
      pos + 3 < text.length &&
      !/\s/.test(text[pos + 2])
    ) {
      const closeBold = findClosingDelimiter(text, pos + 2, '__', true)
      if (closeBold > pos + 2) {
        flushPlain()
        parseInlineInto(
          text.slice(pos + 2, closeBold),
          addMarks(activeMarks, 'strong'),
          counter,
          children,
          markDefs
        )
        pos = closeBold + 2
        continue
      }
    }

    // Italic: *text*
    if (
      ch === '*' &&
      !text.startsWith('**', pos) &&
      pos + 2 < text.length &&
      !/\s/.test(text[pos + 1])
    ) {
      const closeEm = findClosingDelimiter(text, pos + 1, '*')
      if (closeEm > pos + 1) {
        flushPlain()
        parseInlineInto(
          text.slice(pos + 1, closeEm),
          addMarks(activeMarks, 'em'),
          counter,
          children,
          markDefs
        )
        pos = closeEm + 1
        continue
      }
    }

    // Italic: _text_ (word-boundary guarded so snake_case_identifiers stay untouched)
    if (
      ch === '_' &&
      !text.startsWith('__', pos) &&
      (pos === 0 || !/[A-Za-z0-9_]/.test(text[pos - 1])) &&
      pos + 2 < text.length &&
      !/\s/.test(text[pos + 1])
    ) {
      const closeEm = findClosingDelimiter(text, pos + 1, '_', true)
      if (closeEm > pos + 1) {
        flushPlain()
        parseInlineInto(
          text.slice(pos + 1, closeEm),
          addMarks(activeMarks, 'em'),
          counter,
          children,
          markDefs
        )
        pos = closeEm + 1
        continue
      }
    }

    plain += ch
    pos += 1
  }

  flushPlain()
}

function parseInlineSegments(
  line: string,
  counter: { value: number }
): { children: PortableTextSpan[]; markDefs: PortableTextMarkDef[] } {
  const children: PortableTextSpan[] = []
  const markDefs: PortableTextMarkDef[] = []
  parseInlineInto(line, [], counter, children, markDefs)

  if (children.length === 0) {
    children.push({
      _type: 'span',
      _key: makeKey('s', counter),
      text: '',
      marks: [],
    })
  }

  return { children, markDefs }
}

function computeListLevel(indent: string): number {
  const spaces = (indent || '').replace(/\t/g, '    ').length
  if (spaces >= 6) return 3
  if (spaces >= 2) return 2
  return 1
}

function isTableSeparatorLine(trimmedLine: string): boolean {
  return /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/.test(trimmedLine)
}

function splitTableRow(trimmedLine: string): string[] {
  return trimmedLine
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim())
}

function makeTextBlock(
  text: string,
  style: PortableTextTextBlock['style'],
  counter: { value: number },
  listItem?: 'bullet' | 'number',
  level = 1
): PortableTextTextBlock {
  const { children, markDefs } = parseInlineSegments(text, counter)
  const block: PortableTextTextBlock = {
    _type: 'block',
    _key: makeKey('b', counter),
    style,
    markDefs,
    children,
  }
  if (listItem) {
    block.listItem = listItem
    block.level = level
  }
  return block
}

export function markdownToPortableText(markdown: string): PortableTextBlock[] {
  const normalized = normalizeMarkdownLineEndings(markdown).trim()
  if (!normalized) {
    return [makeTextBlock('', 'normal', { value: 0 })]
  }

  const lines = normalized.split('\n')
  const blocks: PortableTextBlock[] = []
  const counter = { value: 0 }
  let paragraphLines: string[] = []

  const flushParagraph = () => {
    if (paragraphLines.length === 0) return
    const text = paragraphLines.join(' ').trim()
    paragraphLines = []
    if (text) {
      blocks.push(makeTextBlock(text, 'normal', counter))
    }
  }

  let i = 0
  while (i < lines.length) {
    const raw = lines[i]
    const trimmed = raw.trim()

    // Fenced code blocks
    const fenceMatch = trimmed.match(/^```([A-Za-z0-9_-]*)\s*$/)
    if (fenceMatch) {
      flushParagraph()
      const language = fenceMatch[1] || 'text'
      const codeLines: string[] = []
      i += 1
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i])
        i += 1
      }
      blocks.push({
        _type: 'codeBlock',
        _key: makeKey('code', counter),
        language,
        code: codeLines.join('\n'),
      })
      i += 1
      continue
    }

    if (!trimmed) {
      flushParagraph()
      i += 1
      continue
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      flushParagraph()
      blocks.push({ _type: 'divider', _key: makeKey('hr', counter) })
      i += 1
      continue
    }

    // GFM Markdown table
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1].trim())
    ) {
      flushParagraph()
      const headers = splitTableRow(trimmed)
      const rows: string[][] = []
      i += 2
      while (i < lines.length) {
        const rowTrimmed = lines[i].trim()
        if (!rowTrimmed || !rowTrimmed.includes('|') || isTableSeparatorLine(rowTrimmed)) {
          break
        }
        const cells = splitTableRow(rowTrimmed)
        while (cells.length < headers.length) cells.push('')
        rows.push(cells.slice(0, headers.length))
        i += 1
      }
      blocks.push({
        _type: 'tableBlock',
        _key: makeKey('tbl', counter),
        headers,
        rows,
      })
      continue
    }

    const imageMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/)
    if (imageMatch && isSafeHref(imageMatch[2])) {
      flushParagraph()
      blocks.push({
        _type: 'externalImage',
        _key: makeKey('img', counter),
        url: imageMatch[2].trim(),
        alt: imageMatch[1].trim(),
      })
      i += 1
      continue
    }

    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/)
    if (headingMatch) {
      flushParagraph()
      const level = headingMatch[1].length as 1 | 2 | 3 | 4
      const style = (`h${level}`) as PortableTextTextBlock['style']
      blocks.push(makeTextBlock(headingMatch[2].trim(), style, counter))
      i += 1
      continue
    }

    const quoteMatch = trimmed.match(/^>\s?(.*)$/)
    if (quoteMatch) {
      flushParagraph()
      const quoteLines = [quoteMatch[1]]
      while (i + 1 < lines.length && lines[i + 1].trim().startsWith('>')) {
        i += 1
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''))
      }
      blocks.push(makeTextBlock(quoteLines.join(' ').trim(), 'blockquote', counter))
      i += 1
      continue
    }

    const bulletMatch = raw.match(/^([ \t]*)[-*+]\s+(.+)$/)
    if (bulletMatch) {
      flushParagraph()
      blocks.push(
        makeTextBlock(
          bulletMatch[2].trim(),
          'normal',
          counter,
          'bullet',
          computeListLevel(bulletMatch[1])
        )
      )
      i += 1
      continue
    }

    const orderedMatch = raw.match(/^([ \t]*)\d+\.\s+(.+)$/)
    if (orderedMatch) {
      flushParagraph()
      blocks.push(
        makeTextBlock(
          orderedMatch[2].trim(),
          'normal',
          counter,
          'number',
          computeListLevel(orderedMatch[1])
        )
      )
      i += 1
      continue
    }

    paragraphLines.push(trimmed)
    i += 1
  }

  flushParagraph()

  return blocks.length > 0 ? blocks : [makeTextBlock('', 'normal', counter)]
}

function renderInlineSpansToMarkdown(
  children: Array<{ text?: string; marks?: string[] }> | undefined,
  markDefs: Array<{ _key?: string; _type?: string; href?: string }> | undefined
): string {
  if (!Array.isArray(children) || children.length === 0) return ''
  const linkByKey = new Map<string, string>()
  for (const def of markDefs || []) {
    if (def?._key && def._type === 'link' && def.href) {
      linkByKey.set(def._key, def.href)
    }
  }

  return children
    .map((span) => {
      let text = span.text ?? ''
      if (!text) return ''
      const marks = Array.isArray(span.marks) ? span.marks : []
      for (const mark of marks) {
        if (mark === 'code') {
          text = `\`${text}\``
        } else if (mark === 'strong') {
          text = `**${text}**`
        } else if (mark === 'em') {
          text = `*${text}*`
        } else if (linkByKey.has(mark)) {
          text = `[${text}](${linkByKey.get(mark)})`
        }
      }
      return text
    })
    .join('')
}

export function portableTextToMarkdown(blocks: unknown): string {
  if (!Array.isArray(blocks) || blocks.length === 0) return ''
  const lines: string[] = []
  let orderedIndex = 0

  for (const rawBlock of blocks) {
    if (!rawBlock || typeof rawBlock !== 'object') continue
    const block = rawBlock as Record<string, unknown>

    if (block._type === 'codeBlock') {
      orderedIndex = 0
      const lang = typeof block.language === 'string' ? block.language : ''
      const code = typeof block.code === 'string' ? block.code : ''
      lines.push(`\`\`\`${lang}\n${code}\n\`\`\``)
      continue
    }

    if (block._type === 'externalImage') {
      orderedIndex = 0
      const alt = typeof block.alt === 'string' ? block.alt : ''
      const url = typeof block.url === 'string' ? block.url : ''
      if (url) lines.push(`![${alt}](${url})`)
      continue
    }

    if (block._type === 'image') {
      orderedIndex = 0
      const alt = typeof block.alt === 'string' ? block.alt : 'image'
      const asset = block.asset as Record<string, unknown> | undefined
      const url = typeof asset?.url === 'string' ? asset.url : ''
      if (url) lines.push(`![${alt}](${url})`)
      continue
    }

    if (block._type === 'divider') {
      orderedIndex = 0
      lines.push('---')
      continue
    }

    if (block._type === 'tableBlock') {
      orderedIndex = 0
      const headers = Array.isArray(block.headers) ? block.headers.map((h) => String(h ?? '')) : []
      const rows = Array.isArray(block.rows) ? block.rows : []
      if (headers.length > 0) {
        lines.push(
          [
            `| ${headers.join(' | ')} |`,
            `| ${headers.map(() => '---').join(' | ')} |`,
            ...rows.map((r) => `| ${(Array.isArray(r) ? r : []).map((c) => String(c ?? '')).join(' | ')} |`),
          ].join('\n')
        )
      }
      continue
    }

    if (block._type !== 'block') continue

    const text = renderInlineSpansToMarkdown(
      block.children as Array<{ text?: string; marks?: string[] }>,
      block.markDefs as Array<{ _key?: string; _type?: string; href?: string }>
    )

    const indent = '  '.repeat(
      Math.max(0, (typeof block.level === 'number' && block.level > 1 ? block.level : 1) - 1)
    )

    if (block.listItem === 'bullet') {
      orderedIndex = 0
      lines.push(`${indent}- ${text}`)
      continue
    }

    if (block.listItem === 'number') {
      orderedIndex += 1
      lines.push(`${indent}${orderedIndex}. ${text}`)
      continue
    }

    orderedIndex = 0
    const style = typeof block.style === 'string' ? block.style : 'normal'
    if (style === 'h1') lines.push(`# ${text}`)
    else if (style === 'h2') lines.push(`## ${text}`)
    else if (style === 'h3') lines.push(`### ${text}`)
    else if (style === 'h4') lines.push(`#### ${text}`)
    else if (style === 'blockquote') lines.push(`> ${text}`)
    else lines.push(text)
  }

  return lines.join('\n\n').replace(/\n{3,}/g, '\n\n').trim()
}
