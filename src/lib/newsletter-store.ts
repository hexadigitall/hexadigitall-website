import crypto from 'crypto'
import { list, put } from '@vercel/blob'
import {
  markdownToPortableText,
  normalizeMarkdownLineEndings,
  stripDuplicateLeadingH1,
  type PortableTextBlock,
} from './blog-portable-text'

const SUBSCRIBERS_PREFIX = 'newsletter/subscribers/'
const CAMPAIGNS_PREFIX = 'newsletter/campaigns/'

export interface NewsletterSubscriber {
  id: string
  email: string
  name?: string
  source: string
  status: 'active' | 'unsubscribed'
  subscribedAt: string
  updatedAt: string
  unsubscribeToken: string
  tags: string[]
}

export interface EmailCampaignRecord {
  id: string
  subject: string
  previewText?: string
  mode: 'draft' | 'test' | 'broadcast'
  status: string
  sentCount: number
  failedCount: number
  recipientCount: number
  createdAt: string
  ctaUrl?: string
}

export function isNewsletterBlobEnabled(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim())
}

function hashEmail(email: string): string {
  return crypto.createHash('sha256').update(email.trim().toLowerCase()).digest('hex').slice(0, 32)
}

async function listJsonBlobs<T>(prefix: string): Promise<T[]> {
  if (!isNewsletterBlobEnabled()) return []
  const urls: string[] = []
  let cursor: string | undefined
  do {
    const page = await list({ prefix, limit: 1000, cursor })
    for (const b of page.blobs) {
      if (b.pathname.endsWith('.json')) urls.push(b.url)
    }
    cursor = page.hasMore ? page.cursor : undefined
  } while (cursor)

  const loaded = await Promise.all(
    urls.map(async (url): Promise<T | null> => {
      try {
        const sep = url.includes('?') ? '&' : '?'
        const res = await fetch(`${url}${sep}t=${Date.now()}`, { cache: 'no-store' })
        if (!res.ok) return null
        return (await res.json()) as T
      } catch {
        return null
      }
    })
  )
  const items: T[] = []
  for (const entry of loaded) {
    if (entry !== null) items.push(entry as T)
  }
  return items
}

async function getSubscriberByHash(emailHash: string): Promise<NewsletterSubscriber | null> {
  if (!isNewsletterBlobEnabled()) return null
  const exactPath = `${SUBSCRIBERS_PREFIX}${emailHash}.json`
  const page = await list({ prefix: exactPath, limit: 10 })
  const hit = page.blobs.find((b) => b.pathname === exactPath)
  if (!hit) return null
  try {
    const sep = hit.url.includes('?') ? '&' : '?'
    const res = await fetch(`${hit.url}${sep}t=${Date.now()}`, { cache: 'no-store' })
    if (!res.ok) return null
    return (await res.json()) as NewsletterSubscriber
  } catch {
    return null
  }
}

export async function subscribeNewsletterEmail(input: {
  email: string
  name?: string
  source?: string
  tags?: string[]
}): Promise<NewsletterSubscriber> {
  const email = (input.email || '').trim().toLowerCase()
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Invalid email address')
  }

  const now = new Date().toISOString()
  const emailHash = hashEmail(email)
  const existing = await getSubscriberByHash(emailHash).catch(() => null)
  const mergedTags = Array.from(
    new Set([
      ...(existing?.tags ?? []),
      ...(Array.isArray(input.tags) ? input.tags.map((t) => String(t).trim()).filter(Boolean) : []),
    ])
  )

  const record: NewsletterSubscriber = {
    id: existing?.id || `sub-${emailHash.slice(0, 16)}`,
    email,
    name: input.name?.trim() || existing?.name,
    source: input.source?.trim() || existing?.source || 'Website Newsletter',
    status: 'active',
    subscribedAt: existing?.subscribedAt || now,
    updatedAt: now,
    unsubscribeToken: existing?.unsubscribeToken || crypto.randomBytes(20).toString('hex'),
    tags: mergedTags,
  }

  if (isNewsletterBlobEnabled()) {
    await put(`${SUBSCRIBERS_PREFIX}${emailHash}.json`, JSON.stringify(record), {
      access: 'public',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/json',
      cacheControlMaxAge: 0,
    })
  }

  return record
}

export async function unsubscribeNewsletterEmail(
  rawEmail: string,
  rawToken: string
): Promise<{ ok: boolean; reason?: string }> {
  const email = (rawEmail || '').trim().toLowerCase()
  const token = (rawToken || '').trim()
  if (!email || !token) {
    return { ok: false, reason: 'Missing email or unsubscribe token.' }
  }

  const emailHash = hashEmail(email)
  const existing = await getSubscriberByHash(emailHash)
  if (!existing) {
    return { ok: false, reason: 'Subscriber record not found.' }
  }
  if (existing.unsubscribeToken !== token) {
    return { ok: false, reason: 'Invalid unsubscribe token.' }
  }

  const updated: NewsletterSubscriber = {
    ...existing,
    status: 'unsubscribed',
    updatedAt: new Date().toISOString(),
  }

  if (isNewsletterBlobEnabled()) {
    await put(`${SUBSCRIBERS_PREFIX}${emailHash}.json`, JSON.stringify(updated), {
      access: 'public',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/json',
      cacheControlMaxAge: 0,
    })
  }

  return { ok: true }
}

export async function listNewsletterSubscribers(): Promise<NewsletterSubscriber[]> {
  const all = await listJsonBlobs<NewsletterSubscriber>(SUBSCRIBERS_PREFIX)
  return all
    .filter((s) => Boolean(s?.email))
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
}

export async function listActiveSubscribers(): Promise<NewsletterSubscriber[]> {
  const all = await listNewsletterSubscribers()
  return all.filter((s) => s.status === 'active')
}

export async function saveEmailCampaignRecord(record: EmailCampaignRecord): Promise<EmailCampaignRecord> {
  if (isNewsletterBlobEnabled()) {
    await put(`${CAMPAIGNS_PREFIX}${record.id}.json`, JSON.stringify(record), {
      access: 'public',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/json',
      cacheControlMaxAge: 0,
    })
  }
  return record
}

export async function listEmailCampaigns(): Promise<EmailCampaignRecord[]> {
  const all = await listJsonBlobs<EmailCampaignRecord>(CAMPAIGNS_PREFIX)
  return all
    .filter((c) => Boolean(c?.id))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
}

function escapeHtml(text: string): string {
  return (text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function sanitizeUrl(raw: string | undefined): string {
  const trimmed = (raw || '').trim()
  if (/^https?:\/\//i.test(trimmed) || /^mailto:/i.test(trimmed)) {
    return trimmed
  }
  return 'https://www.hexadigitall.com'
}

function renderInlineSpansHtml(block: Extract<PortableTextBlock, { _type: 'block' }>): string {
  const linkByKey = new Map<string, string>()
  for (const def of block.markDefs || []) {
    if (def._type === 'link' && def.href) {
      linkByKey.set(def._key, def.href)
    }
  }

  return (block.children || [])
    .map((span) => {
      let content = escapeHtml(span.text || '')
      if (!content) return ''
      const marks = span.marks || []
      if (marks.includes('code')) {
        content = `<code style="background:#f1f5f9;color:#0f172a;padding:2px 6px;border-radius:4px;font-family:Consolas,monospace;font-size:13px;">${content}</code>`
      }
      if (marks.includes('em')) {
        content = `<em>${content}</em>`
      }
      if (marks.includes('strong')) {
        content = `<strong style="color:#0f172a;font-weight:600;">${content}</strong>`
      }
      const linkMark = marks.find((m) => linkByKey.has(m))
      if (linkMark) {
        const href = sanitizeUrl(linkByKey.get(linkMark))
        content = `<a href="${escapeHtml(href)}" style="color:#0A4D68;text-decoration:underline;font-weight:600;">${content}</a>`
      }
      return content
    })
    .join('')
}

export function renderMarkdownToEmailHtml(input: {
  subject: string
  previewText?: string
  bodyMarkdown: string
  coverImageUrl?: string
  ctaLabel?: string
  ctaUrl?: string
  unsubscribeUrl?: string
}): string {
  const cleanedMd = stripDuplicateLeadingH1(
    normalizeMarkdownLineEndings(input.bodyMarkdown || ''),
    input.subject
  )
  const blocks = markdownToPortableText(cleanedMd)
  const bodyParts: string[] = []
  let listBuffer: { type: 'ul' | 'ol'; items: string[] } | null = null

  const flushList = () => {
    if (!listBuffer) return
    const tag = listBuffer.type
    const inner = listBuffer.items.map((li) => `<li style="margin:6px 0;">${li}</li>`).join('')
    bodyParts.push(
      `<${tag} style="margin:14px 0;padding-left:22px;color:#334155;font-size:15px;line-height:1.7;">${inner}</${tag}>`
    )
    listBuffer = null
  }

  for (const block of blocks) {
    if (block._type === 'block' && (block.listItem === 'bullet' || block.listItem === 'number')) {
      const listType = block.listItem === 'number' ? 'ol' : 'ul'
      if (listBuffer && listBuffer.type !== listType) {
        flushList()
      }
      if (!listBuffer) listBuffer = { type: listType, items: [] }
      listBuffer.items.push(renderInlineSpansHtml(block))
      continue
    }

    flushList()

    if (block._type === 'divider') {
      bodyParts.push('<hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0;" />')
      continue
    }

    if (block._type === 'tableBlock') {
      const ths = block.headers
        .map(
          (h) =>
            `<th style="text-align:left;padding:10px 12px;background:#f8fafc;border-bottom:2px solid #e2e8f0;font-size:13px;color:#0f172a;">${escapeHtml(h)}</th>`
        )
        .join('')
      const trs = block.rows
        .map((row) => {
          const tds = block.headers
            .map(
              (_, i) =>
                `<td style="padding:10px 12px;border-bottom:1px solid #f1f5f9;font-size:13px;color:#334155;">${escapeHtml(row[i] ?? '')}</td>`
            )
            .join('')
          return `<tr>${tds}</tr>`
        })
        .join('')
      bodyParts.push(
        `<table role="presentation" style="width:100%;border-collapse:collapse;margin:18px 0;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;"><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table>`
      )
      continue
    }

    if (block._type === 'codeBlock') {
      bodyParts.push(
        `<pre style="background:#0f172a;color:#e2e8f0;padding:14px;border-radius:8px;overflow:auto;font-family:Consolas,monospace;font-size:13px;line-height:1.5;margin:16px 0;"><code>${escapeHtml(block.code)}</code></pre>`
      )
      continue
    }

    if (block._type === 'externalImage') {
      const src = sanitizeUrl(block.url)
      bodyParts.push(
        `<p style="margin:18px 0;"><img src="${escapeHtml(src)}" alt="${escapeHtml(block.alt || '')}" style="max-width:100%;height:auto;border-radius:10px;display:block;" /></p>`
      )
      continue
    }

    if (block._type !== 'block') continue

    const htmlText = renderInlineSpansHtml(block)
    if (block.style === 'h1') {
      bodyParts.push(`<h1 style="margin:24px 0 10px;font-size:24px;line-height:1.3;color:#0f172a;">${htmlText}</h1>`)
    } else if (block.style === 'h2') {
      bodyParts.push(`<h2 style="margin:24px 0 10px;font-size:20px;line-height:1.35;color:#0A4D68;border-bottom:1px solid #f1f5f9;padding-bottom:6px;">${htmlText}</h2>`)
    } else if (block.style === 'h3' || block.style === 'h4') {
      bodyParts.push(`<h3 style="margin:18px 0 8px;font-size:17px;line-height:1.4;color:#0f172a;">${htmlText}</h3>`)
    } else if (block.style === 'blockquote') {
      bodyParts.push(
        `<blockquote style="margin:18px 0;padding:12px 16px;border-left:4px solid #06b6d4;background:#f8fafc;color:#334155;font-style:italic;">${htmlText}</blockquote>`
      )
    } else {
      bodyParts.push(`<p style="margin:12px 0;font-size:15px;line-height:1.7;color:#334155;">${htmlText}</p>`)
    }
  }

  flushList()

  const safeCover = input.coverImageUrl?.trim() ? sanitizeUrl(input.coverImageUrl) : ''
  const coverHtml = safeCover
    ? `<div style="margin:0 0 22px;"><img src="${escapeHtml(safeCover)}" alt="${escapeHtml(input.subject)}" style="width:100%;max-height:340px;object-fit:cover;border-radius:12px;display:block;" /></div>`
    : ''

  const rawCta = (input.ctaLabel || '').trim()
  const cleanCtaLabel =
    rawCta.replace(/\s+at\s+https?:\/\/\S+/i, '').replace(/https?:\/\/\S+/gi, '').trim() ||
    'Explore Hexadigitall'
  const ctaButtonHtml = input.ctaUrl?.trim()
    ? `<div style="margin:26px 0 8px;"><a href="${escapeHtml(sanitizeUrl(input.ctaUrl))}" style="display:inline-block;padding:12px 22px;background:#0A4D68;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;border-radius:10px;">${escapeHtml(cleanCtaLabel)} &rarr;</a></div>`
    : ''

  const unsubHtml = input.unsubscribeUrl?.trim()
    ? `<a href="${escapeHtml(sanitizeUrl(input.unsubscribeUrl))}" style="color:#64748b;text-decoration:underline;">Unsubscribe</a>`
    : 'Unsubscribe anytime'

  const preheader = input.previewText?.trim()
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(input.previewText)}</div>`
    : ''

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
<body style="margin:0;padding:24px 12px;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1e293b;">
  ${preheader}
  <div style="max-width:640px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
    <div style="background:linear-gradient(135deg,#0A4D68,#066d7f);padding:20px 28px;color:#ffffff;">
      <div style="font-size:11px;letter-spacing:1.4px;text-transform:uppercase;color:#a5f3fc;font-weight:700;">Hexadigitall Insights</div>
      <h1 style="margin:6px 0 0;font-size:22px;line-height:1.3;color:#ffffff;">${escapeHtml(input.subject)}</h1>
    </div>
    <div style="padding:26px 28px;">
      ${coverHtml}
      ${bodyParts.join('\n      ')}
      ${ctaButtonHtml}
    </div>
    <div style="padding:18px 28px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;line-height:1.6;">
      <div>Hexadigitall &middot; Web Engineering, Digital Marketing &amp; Tech Education</div>
      <div style="margin-top:4px;"><a href="https://www.hexadigitall.com/blog" style="color:#0A4D68;text-decoration:none;">Read on Hexadigitall Blog</a> &middot; ${unsubHtml}</div>
    </div>
  </div>
</body>
</html>`
}
