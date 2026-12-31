import crypto from 'crypto'
import net from 'net'
import { groq } from 'next-sanity'
import { writeClient } from '@/sanity/client'
import {
  BLOG_CATEGORIES,
  estimateReadTimeMinutes,
  markdownToPortableText,
  normalizeCategories,
  normalizeTags,
  portableTextToMarkdown,
  slugifyTitle,
  type PortableTextBlock,
} from './blog-portable-text'

const blogAdminClient = writeClient.withConfig({
  perspective: 'raw',
  useCdn: false,
})

const MAX_IMAGE_BYTES = 10 * 1024 * 1024

export interface BlogAuthorItem {
  _id: string
  name: string
  slug?: string
  biography?: string
}

export type AdminBlogStatus = 'published' | 'draft' | 'published_with_draft'

export interface AdminBlogPostSummary {
  id: string
  status: AdminBlogStatus
  hasDraft: boolean
  hasPublished: boolean
  title: string
  slug: string
  excerpt: string
  categories: string[]
  tags: string[]
  publishedAt: string
  updatedAt: string
  readTime: number
  featured: boolean
  authorId?: string
  authorName?: string
  mainImageUrl?: string
  mainImageAssetId?: string
  source?: string
}

export interface AdminBlogPostDetail extends AdminBlogPostSummary {
  bodyMarkdown: string
  seoTitle?: string
  seoDescription?: string
  canonicalUrl?: string
  ctaLabel?: string
  ctaUrl?: string
}

export interface UpsertBlogPostInput {
  id?: string
  title: string
  slug?: string
  excerpt?: string
  bodyMarkdown?: string
  body?: PortableTextBlock[]
  categories?: unknown
  tags?: unknown
  publishedAt?: string
  status?: 'draft' | 'published'
  authorId?: string
  mainImageAssetId?: string
  removeMainImage?: boolean
  featured?: boolean
  readTime?: number
  seoTitle?: string
  seoDescription?: string
  canonicalUrl?: string
  ctaLabel?: string
  ctaUrl?: string
  source?: string
}

export interface UpsertBlogPostResult {
  id: string
  docId: string
  slug: string
  status: 'draft' | 'published'
  url: string
  editUrl: string
  readTime: number
  publishedAt: string
}

export interface UploadedImageResult {
  assetId: string
  url: string
  width?: number
  height?: number
}

interface RawSanityPostDoc {
  _id: string
  _updatedAt?: string
  title?: string
  slug?: { current?: string }
  excerpt?: string
  categories?: string[]
  tags?: string[]
  publishedAt?: string
  featured?: boolean
  readTime?: number
  seoTitle?: string
  seoDescription?: string
  canonicalUrl?: string
  ctaLabel?: string
  ctaUrl?: string
  source?: string
  body?: unknown[]
  author?: { _id?: string; _ref?: string; name?: string }
  mainImage?: {
    _type?: string
    asset?: { _id?: string; _ref?: string; url?: string }
  }
}

function getBaseId(id: string): string {
  return id.startsWith('drafts.') ? id.slice('drafts.'.length) : id
}

function sanitizePostId(rawId: string): string {
  const clean = getBaseId(rawId).replace(/[^A-Za-z0-9._-]/g, '-').replace(/^-+|-+$/g, '')
  if (!clean) {
    throw new Error('Invalid post ID')
  }
  return clean
}

function getSiteOrigin(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL || 'https://hexadigitall.com'
  return raw.replace(/\/+$/, '')
}

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const lower = hostname.toLowerCase()
  if (lower === 'localhost' || lower.endsWith('.local') || lower === '0.0.0.0' || lower === '::1') {
    return true
  }
  if (net.isIP(lower)) {
    const parts = lower.split('.').map((p) => Number(p))
    if (parts.length === 4) {
      if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true
      if (parts[0] === 169 && parts[1] === 254) return true
      if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true
      if (parts[0] === 192 && parts[1] === 168) return true
    } else if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) {
      return true
    }
  }
  return false
}

const RAW_POST_PROJECTION = `{
  _id,
  _updatedAt,
  title,
  slug,
  excerpt,
  categories,
  tags,
  publishedAt,
  featured,
  readTime,
  seoTitle,
  seoDescription,
  canonicalUrl,
  ctaLabel,
  ctaUrl,
  source,
  author->{ _id, name },
  mainImage{
    ...,
    asset->{ _id, url }
  },
  body[]{
    ...,
    _type == "image" => {
      ...,
      asset->{ _id, url }
    }
  }
}`

function toSummary(
  baseId: string,
  primary: RawSanityPostDoc,
  hasDraft: boolean,
  hasPublished: boolean
): AdminBlogPostSummary {
  const status: AdminBlogStatus =
    hasDraft && hasPublished
      ? 'published_with_draft'
      : hasPublished
        ? 'published'
        : 'draft'
  const markdown = portableTextToMarkdown(primary.body)
  return {
    id: baseId,
    status,
    hasDraft,
    hasPublished,
    title: primary.title || 'Untitled Post',
    slug: primary.slug?.current || slugifyTitle(primary.title || baseId),
    excerpt: primary.excerpt || '',
    categories: Array.isArray(primary.categories) ? primary.categories : [],
    tags: Array.isArray(primary.tags) ? primary.tags : [],
    publishedAt: primary.publishedAt || primary._updatedAt || new Date().toISOString(),
    updatedAt: primary._updatedAt || primary.publishedAt || new Date().toISOString(),
    readTime:
      typeof primary.readTime === 'number' && primary.readTime > 0
        ? primary.readTime
        : estimateReadTimeMinutes(markdown || primary.title || ''),
    featured: Boolean(primary.featured),
    authorId: primary.author?._id || primary.author?._ref,
    authorName: primary.author?.name,
    mainImageUrl: primary.mainImage?.asset?.url,
    mainImageAssetId: primary.mainImage?.asset?._id || primary.mainImage?.asset?._ref,
    source: primary.source,
  }
}

export async function listAdminPosts(filters?: {
  status?: string
  category?: string
  search?: string
}): Promise<AdminBlogPostSummary[]> {
  const docs = await blogAdminClient.fetch<RawSanityPostDoc[]>(
    groq`*[_type == "post"] | order(coalesce(publishedAt, _updatedAt) desc) ${RAW_POST_PROJECTION}`
  )

  const grouped = new Map<string, { draft?: RawSanityPostDoc; published?: RawSanityPostDoc }>()
  for (const doc of docs) {
    const baseId = getBaseId(doc._id)
    const entry = grouped.get(baseId) ?? {}
    if (doc._id.startsWith('drafts.')) {
      entry.draft = doc
    } else {
      entry.published = doc
    }
    grouped.set(baseId, entry)
  }

  let items: AdminBlogPostSummary[] = []
  for (const [baseId, pair] of grouped.entries()) {
    const primary = pair.draft || pair.published
    if (!primary) continue
    items.push(toSummary(baseId, primary, Boolean(pair.draft), Boolean(pair.published)))
  }

  items.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())

  if (filters?.status && filters.status !== 'all') {
    if (filters.status === 'draft') {
      items = items.filter((p) => p.hasDraft)
    } else if (filters.status === 'published') {
      items = items.filter((p) => p.hasPublished)
    }
  }

  if (filters?.category && filters.category !== 'all') {
    const cat = filters.category.toLowerCase()
    items = items.filter((p) => p.categories.some((c) => c.toLowerCase() === cat))
  }

  if (filters?.search?.trim()) {
    const q = filters.search.trim().toLowerCase()
    items = items.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        p.excerpt.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q))
    )
  }

  return items
}

export async function getAdminPost(rawId: string): Promise<AdminBlogPostDetail | null> {
  const baseId = sanitizePostId(rawId)
  const docs = await blogAdminClient.fetch<RawSanityPostDoc[]>(
    groq`*[_type == "post" && (_id == $pubId || _id == $draftId)] ${RAW_POST_PROJECTION}`,
    { pubId: baseId, draftId: `drafts.${baseId}` }
  )

  const draft = docs.find((d) => d._id === `drafts.${baseId}`)
  const published = docs.find((d) => d._id === baseId)
  const primary = draft || published
  if (!primary) return null

  const summary = toSummary(baseId, primary, Boolean(draft), Boolean(published))
  return {
    ...summary,
    bodyMarkdown: portableTextToMarkdown(primary.body),
    seoTitle: primary.seoTitle || '',
    seoDescription: primary.seoDescription || '',
    canonicalUrl: primary.canonicalUrl || '',
    ctaLabel: primary.ctaLabel || '',
    ctaUrl: primary.ctaUrl || '',
  }
}

export async function listAuthors(): Promise<BlogAuthorItem[]> {
  return blogAdminClient.fetch<BlogAuthorItem[]>(
    groq`*[_type == "author" && !(_id in path("drafts.**"))] | order(name asc){
      _id,
      name,
      "slug": slug.current,
      biography
    }`
  )
}

export async function createAuthor(input: { name: string; biography?: string }): Promise<BlogAuthorItem> {
  const name = (input.name || '').trim()
  if (!name) {
    throw new Error('Author name is required')
  }
  const slug = slugifyTitle(name)
  const docId = `author-${slug}`
  const created = await blogAdminClient.createIfNotExists({
    _id: docId,
    _type: 'author',
    name,
    slug: { _type: 'slug', current: slug },
    ...(input.biography?.trim() ? { biography: input.biography.trim() } : {}),
  })
  return {
    _id: created._id,
    name: created.name as string,
    slug,
    biography: input.biography?.trim(),
  }
}

async function resolveUniqueSlug(desiredSlug: string, baseId: string): Promise<string> {
  const candidate = slugifyTitle(desiredSlug)
  const existing = await blogAdminClient.fetch<Array<{ _id: string }>>(
    groq`*[_type == "post" && slug.current == $slug]{ _id }`,
    { slug: candidate }
  )
  const conflict = existing.some((d) => getBaseId(d._id) !== baseId)
  if (!conflict) return candidate
  return `${candidate.slice(0, 86)}-${crypto.randomBytes(3).toString('hex')}`
}

export async function upsertBlogPost(input: UpsertBlogPostInput): Promise<UpsertBlogPostResult> {
  const title = (input.title || '').trim()
  if (!title) {
    throw new Error('Post title is required')
  }

  const baseId = input.id?.trim()
    ? sanitizePostId(input.id.trim())
    : `post-${slugifyTitle(title).slice(0, 48)}-${crypto.randomBytes(3).toString('hex')}`

  const slug = await resolveUniqueSlug(input.slug?.trim() || title, baseId)
  const bodyMarkdown = (input.bodyMarkdown || '').trim()
  const body =
    Array.isArray(input.body) && input.body.length > 0
      ? input.body
      : markdownToPortableText(bodyMarkdown)

  const categories = normalizeCategories(input.categories)
  const tags = normalizeTags(input.tags)
  const publishedAt = input.publishedAt && !Number.isNaN(Date.parse(input.publishedAt))
    ? new Date(input.publishedAt).toISOString()
    : new Date().toISOString()
  const readTime =
    typeof input.readTime === 'number' && input.readTime > 0
      ? Math.round(input.readTime)
      : estimateReadTimeMinutes(bodyMarkdown || portableTextToMarkdown(body) || title)

  const existingPair = await blogAdminClient.fetch<RawSanityPostDoc[]>(
    groq`*[_type == "post" && (_id == $pubId || _id == $draftId)]{ _id, mainImage }`,
    { pubId: baseId, draftId: `drafts.${baseId}` }
  )
  const existingImg = (existingPair.find((d) => d._id === `drafts.${baseId}`) || existingPair[0])?.mainImage

  const status: 'draft' | 'published' = input.status === 'draft' ? 'draft' : 'published'
  const targetDocId = status === 'draft' ? `drafts.${baseId}` : baseId

  const doc: Record<string, unknown> & { _id: string; _type: string } = {
    _id: targetDocId,
    _type: 'post',
    title,
    slug: { _type: 'slug', current: slug },
    publishedAt,
    categories,
    tags,
    body,
    featured: Boolean(input.featured),
    readTime,
    source: input.source || 'admin',
  }

  if (input.excerpt?.trim()) doc.excerpt = input.excerpt.trim()
  if (input.seoTitle?.trim()) doc.seoTitle = input.seoTitle.trim()
  if (input.seoDescription?.trim()) doc.seoDescription = input.seoDescription.trim()
  if (input.canonicalUrl?.trim()) doc.canonicalUrl = input.canonicalUrl.trim()
  if (input.ctaLabel?.trim()) doc.ctaLabel = input.ctaLabel.trim()
  if (input.ctaUrl?.trim()) doc.ctaUrl = input.ctaUrl.trim()

  if (input.authorId?.trim()) {
    doc.author = { _type: 'reference', _ref: input.authorId.trim() }
  }

  if (!input.removeMainImage) {
    if (input.mainImageAssetId?.trim()) {
      doc.mainImage = {
        _type: 'image',
        asset: { _type: 'reference', _ref: input.mainImageAssetId.trim() },
      }
    } else if (existingImg?.asset?._ref) {
      doc.mainImage = existingImg
    }
  }

  await blogAdminClient.createOrReplace(doc)

  if (status === 'published') {
    await blogAdminClient.delete(`drafts.${baseId}`).catch(() => undefined)
  }

  const origin = getSiteOrigin()
  return {
    id: baseId,
    docId: targetDocId,
    slug,
    status,
    url: `${origin}/blog/${slug}`,
    editUrl: `${origin}/admin/blog?edit=${encodeURIComponent(baseId)}`,
    readTime,
    publishedAt,
  }
}

export async function publishDraftPost(rawId: string): Promise<UpsertBlogPostResult> {
  const existing = await getAdminPost(rawId)
  if (!existing) {
    throw new Error('Post not found')
  }
  return upsertBlogPost({
    id: existing.id,
    title: existing.title,
    slug: existing.slug,
    excerpt: existing.excerpt,
    bodyMarkdown: existing.bodyMarkdown,
    categories: existing.categories,
    tags: existing.tags,
    publishedAt: existing.publishedAt,
    status: 'published',
    authorId: existing.authorId,
    mainImageAssetId: existing.mainImageAssetId,
    featured: existing.featured,
    readTime: existing.readTime,
    seoTitle: existing.seoTitle,
    seoDescription: existing.seoDescription,
    canonicalUrl: existing.canonicalUrl,
    ctaLabel: existing.ctaLabel,
    ctaUrl: existing.ctaUrl,
    source: existing.source,
  })
}

export async function unpublishBlogPost(rawId: string): Promise<UpsertBlogPostResult> {
  const existing = await getAdminPost(rawId)
  if (!existing) {
    throw new Error('Post not found')
  }
  const result = await upsertBlogPost({
    id: existing.id,
    title: existing.title,
    slug: existing.slug,
    excerpt: existing.excerpt,
    bodyMarkdown: existing.bodyMarkdown,
    categories: existing.categories,
    tags: existing.tags,
    publishedAt: existing.publishedAt,
    status: 'draft',
    authorId: existing.authorId,
    mainImageAssetId: existing.mainImageAssetId,
    featured: existing.featured,
    readTime: existing.readTime,
    seoTitle: existing.seoTitle,
    seoDescription: existing.seoDescription,
    canonicalUrl: existing.canonicalUrl,
    ctaLabel: existing.ctaLabel,
    ctaUrl: existing.ctaUrl,
    source: existing.source,
  })
  await blogAdminClient.delete(existing.id).catch(() => undefined)
  return result
}

export async function deleteBlogPost(rawId: string): Promise<{ id: string; slug?: string }> {
  const baseId = sanitizePostId(rawId)
  const existing = await getAdminPost(baseId).catch(() => null)
  await Promise.all([
    blogAdminClient.delete(baseId).catch(() => undefined),
    blogAdminClient.delete(`drafts.${baseId}`).catch(() => undefined),
  ])
  return { id: baseId, slug: existing?.slug }
}

export async function uploadBlogImageFromBuffer(
  buffer: Buffer,
  filename: string,
  contentType: string
): Promise<UploadedImageResult> {
  if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
    throw new Error('Image size must be between 1 byte and 10 MB')
  }
  if (!contentType.startsWith('image/')) {
    throw new Error('Only image uploads are supported')
  }
  const safeName = (filename || 'blog-cover.png').replace(/[^A-Za-z0-9._-]/g, '-')
  const asset = await writeClient.assets.upload('image', buffer, {
    filename: safeName,
    contentType,
  })
  return {
    assetId: asset._id,
    url: asset.url,
    width: asset.metadata?.dimensions?.width,
    height: asset.metadata?.dimensions?.height,
  }
}

export async function uploadBlogImageFromUrl(rawUrl: string): Promise<UploadedImageResult> {
  let parsed: URL
  try {
    parsed = new URL(rawUrl.trim())
  } catch {
    throw new Error('Invalid image URL')
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Image URL must use http or https')
  }
  if (isPrivateOrLoopbackHost(parsed.hostname)) {
    throw new Error('Private or loopback image URLs are not allowed')
  }

  const response = await fetch(parsed.toString(), {
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) {
    throw new Error(`Failed to fetch image URL (${response.status})`)
  }
  const contentType = (response.headers.get('content-type') || 'image/png').split(';')[0].trim().toLowerCase()
  if (!contentType.startsWith('image/')) {
    throw new Error('Remote URL did not return an image content type')
  }
  const arrayBuffer = await response.arrayBuffer()
  const buffer = Buffer.from(arrayBuffer)
  const ext = contentType === 'image/jpeg' ? 'jpg' : contentType === 'image/webp' ? 'webp' : 'png'
  const baseName = parsed.pathname.split('/').pop() || `cover.${ext}`
  return uploadBlogImageFromBuffer(buffer, baseName, contentType)
}

export { BLOG_CATEGORIES }
