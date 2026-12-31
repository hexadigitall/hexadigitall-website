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

const CATEGORY_ALIASES: Record<string, string> = {
  tech: 'tech',
  'tech teaching': 'tech',
  technology: 'tech',
  engineering: 'tech',
  cloud: 'tech',
  devops: 'tech',
  business: 'business',
  'business decisions': 'business',
  strategy: 'business',
  marketing: 'marketing',
  'marketing tips': 'marketing',
  growth: 'marketing',
  seo: 'marketing',
  content: 'content',
  'content strategy': 'content',
  education: 'tech',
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

function parseInlineSegments(
  line: string,
  counter: { value: number }
): { children: PortableTextSpan[]; markDefs: PortableTextMarkDef[] } {
  const children: PortableTextSpan[] = []
  const markDefs: PortableTextMarkDef[] = []
  const pattern = /(\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|__([^_]+)__|`([^`]+)`|\*([^*\n]+)\*|_([^_\n]+)_)/g

  let lastIndex = 0
  let match: RegExpExecArray | null

  const pushSpan = (text: string, marks: string[] = []) => {
    if (!text) return
    children.push({
      _type: 'span',
      _key: makeKey('s', counter),
      text,
      marks,
    })
  }

  while ((match = pattern.exec(line)) !== null) {
    if (match.index > lastIndex) {
      pushSpan(line.slice(lastIndex, match.index))
    }

    if (match[2] !== undefined && match[3] !== undefined) {
      const linkText = match[2]
      const href = match[3].trim()
      if (isSafeHref(href)) {
        const markKey = makeKey('lnk', counter)
        markDefs.push({ _key: markKey, _type: 'link', href })
        pushSpan(linkText, [markKey])
      } else {
        pushSpan(linkText)
      }
    } else if (match[4] !== undefined) {
      pushSpan(match[4], ['strong'])
    } else if (match[5] !== undefined) {
      pushSpan(match[5], ['strong'])
    } else if (match[6] !== undefined) {
      pushSpan(match[6], ['code'])
    } else if (match[7] !== undefined) {
      pushSpan(match[7], ['em'])
    } else if (match[8] !== undefined) {
      pushSpan(match[8], ['em'])
    }

    lastIndex = pattern.lastIndex
  }

  if (lastIndex < line.length) {
    pushSpan(line.slice(lastIndex))
  }

  if (children.length === 0) {
    pushSpan('')
  }

  return { children, markDefs }
}

function makeTextBlock(
  text: string,
  style: PortableTextTextBlock['style'],
  counter: { value: number },
  listItem?: 'bullet' | 'number'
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
    block.level = 1
  }
  return block
}

export function markdownToPortableText(markdown: string): PortableTextBlock[] {
  const normalized = (markdown || '').replace(/\r\n/g, '\n').trim()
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

    const bulletMatch = raw.match(/^\s*[-*+]\s+(.+)$/)
    if (bulletMatch) {
      flushParagraph()
      blocks.push(makeTextBlock(bulletMatch[1].trim(), 'normal', counter, 'bullet'))
      i += 1
      continue
    }

    const orderedMatch = raw.match(/^\s*\d+\.\s+(.+)$/)
    if (orderedMatch) {
      flushParagraph()
      blocks.push(makeTextBlock(orderedMatch[1].trim(), 'normal', counter, 'number'))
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

    if (block._type !== 'block') continue

    const text = renderInlineSpansToMarkdown(
      block.children as Array<{ text?: string; marks?: string[] }>,
      block.markDefs as Array<{ _key?: string; _type?: string; href?: string }>
    )

    if (block.listItem === 'bullet') {
      orderedIndex = 0
      lines.push(`- ${text}`)
      continue
    }

    if (block.listItem === 'number') {
      orderedIndex += 1
      lines.push(`${orderedIndex}. ${text}`)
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
