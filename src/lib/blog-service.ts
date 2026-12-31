import crypto from 'crypto'
import net from 'net'
import { groq } from 'next-sanity'
import { client, writeClient } from '@/sanity/client'
import { urlFor } from '@/sanity/imageUrlBuilder'
import {
  getBlobPost,
  isBlobBlogStorageEnabled,
  listBlobAuthors,
  listBlobPosts,
  removeBlobPost,
  saveBlobAuthor,
  saveBlobPost,
  uploadBlobMedia,
  type BlobStoredPost,
} from './blog-blob-store'
import {
  BLOG_CATEGORIES,
  estimateReadTimeMinutes,
  markdownToPortableText,
  normalizeCategories,
  normalizeMarkdownLineEndings,
  normalizeTags,
  portableTextToMarkdown,
  slugifyTitle,
  stripDuplicateLeadingH1,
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

export interface PublicBlogPost {
  _id: string
  title: string
  slug: { current: string }
  publishedAt: string
  excerpt?: string
  categories: string[]
  tags?: string[]
  readTime?: number
  featured?: boolean
  author?: { name?: string; image?: unknown }
  mainImage?: unknown
  mainImageUrl?: string
  ogImageUrl?: string
  seoTitle?: string
  seoDescription?: string
  canonicalUrl?: string
  ctaLabel?: string
  ctaUrl?: string
  body?: unknown[]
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
  mainImageUrl?: string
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
  author?: { _id?: string; _ref?: string; name?: string; image?: unknown }
  mainImage?: {
    _type?: string
    asset?: { _id?: string; _ref?: string; url?: string }
  }
  ogImage?: {
    asset?: { url?: string }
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
  author->{ _id, name, image },
  ogImage{
    asset->{ url }
  },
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

function sanityToSummary(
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

function blobToSummary(post: BlobStoredPost): AdminBlogPostSummary {
  return {
    id: post.id,
    status: post.status,
    hasDraft: post.status === 'draft',
    hasPublished: post.status === 'published',
    title: post.title || 'Untitled Post',
    slug: post.slug,
    excerpt: post.excerpt || '',
    categories: Array.isArray(post.categories) ? post.categories : [],
    tags: Array.isArray(post.tags) ? post.tags : [],
    publishedAt: post.publishedAt,
    updatedAt: post.updatedAt || post.publishedAt,
    readTime: post.readTime || estimateReadTimeMinutes(post.bodyMarkdown || post.title),
    featured: Boolean(post.featured),
    authorId: post.authorId,
    authorName: post.authorName,
    mainImageUrl: post.mainImageUrl,
    mainImageAssetId: post.mainImageAssetId,
    source: post.source,
  }
}

function blobToPublicPost(post: BlobStoredPost): PublicBlogPost {
  const cleanedMarkdown = stripDuplicateLeadingH1(
    normalizeMarkdownLineEndings(post.bodyMarkdown || ''),
    post.title
  )
  const shouldRebuildBody =
    !Array.isArray(post.body) ||
    post.body.length === 0 ||
    (post.bodyMarkdown && post.bodyMarkdown.includes('\r'))

  return {
    _id: post.id,
    title: post.title,
    slug: { current: post.slug },
    publishedAt: post.publishedAt,
    excerpt: post.excerpt || undefined,
    categories: post.categories || [],
    tags: post.tags || [],
    readTime: post.readTime,
    featured: post.featured,
    author: post.authorName ? { name: post.authorName } : undefined,
    mainImageUrl: post.mainImageUrl || undefined,
    ogImageUrl: post.mainImageUrl || undefined,
    seoTitle: post.seoTitle,
    seoDescription: post.seoDescription,
    canonicalUrl: post.canonicalUrl,
    ctaLabel: post.ctaLabel,
    ctaUrl: post.ctaUrl,
    body: shouldRebuildBody ? markdownToPortableText(cleanedMarkdown) : post.body,
  }
}

function sanityToPublicPost(doc: RawSanityPostDoc): PublicBlogPost {
  let imageUrl = doc.mainImage?.asset?.url
  if (!imageUrl && doc.mainImage?.asset?._ref) {
    try {
      imageUrl = urlFor(doc.mainImage).width(1200).auto('format').url()
    } catch {
      // Ignore builder fallback issues
    }
  }
  return {
    _id: doc._id,
    title: doc.title || 'Untitled Post',
    slug: { current: doc.slug?.current || slugifyTitle(doc.title || doc._id) },
    publishedAt: doc.publishedAt || doc._updatedAt || new Date().toISOString(),
    excerpt: doc.excerpt,
    categories: Array.isArray(doc.categories) ? doc.categories : [],
    tags: Array.isArray(doc.tags) ? doc.tags : [],
    readTime: doc.readTime,
    featured: Boolean(doc.featured),
    author: doc.author ? { name: doc.author.name, image: doc.author.image } : undefined,
    mainImage: doc.mainImage,
    mainImageUrl: imageUrl,
    ogImageUrl: doc.ogImage?.asset?.url || imageUrl,
    seoTitle: doc.seoTitle,
    seoDescription: doc.seoDescription,
    canonicalUrl: doc.canonicalUrl,
    ctaLabel: doc.ctaLabel,
    ctaUrl: doc.ctaUrl,
    body: Array.isArray(doc.body) ? doc.body : [],
  }
}

async function fetchSanityRawPosts(): Promise<RawSanityPostDoc[]> {
  try {
    return await blogAdminClient.fetch<RawSanityPostDoc[]>(
      groq`*[_type == "post"] | order(coalesce(publishedAt, _updatedAt) desc) ${RAW_POST_PROJECTION}`
    )
  } catch (err) {
    console.warn('Sanity blog query fallback:', err)
    return []
  }
}

export async function listPublicPosts(): Promise<PublicBlogPost[]> {
  const [sanityDocs, blobPosts] = await Promise.all([
    client
      .fetch<RawSanityPostDoc[]>(
        groq`*[_type == "post"] | order(featured desc, publishedAt desc) ${RAW_POST_PROJECTION}`
      )
      .catch(() => [] as RawSanityPostDoc[]),
    listBlobPosts().catch(() => [] as BlobStoredPost[]),
  ])

  const merged = new Map<string, PublicBlogPost>()
  for (const doc of sanityDocs) {
    merged.set(getBaseId(doc._id), sanityToPublicPost(doc))
  }

  for (const bp of blobPosts) {
    if (bp.deleted) {
      merged.delete(bp.id)
      continue
    }
    if (bp.status !== 'published') {
      merged.delete(bp.id)
      continue
    }
    merged.set(bp.id, blobToPublicPost(bp))
  }

  const list = Array.from(merged.values())
  list.sort((a, b) => {
    const featDiff = Number(Boolean(b.featured)) - Number(Boolean(a.featured))
    if (featDiff !== 0) return featDiff
    return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
  })
  return list
}

export async function getPublicPostBySlug(slug: string): Promise<PublicBlogPost | null> {
  const [blobPosts, sanityDoc] = await Promise.all([
    listBlobPosts().catch(() => [] as BlobStoredPost[]),
    client
      .fetch<RawSanityPostDoc | null>(
        groq`*[_type == "post" && slug.current == $slug][0] ${RAW_POST_PROJECTION}`,
        { slug }
      )
      .catch(() => null),
  ])

  const blobBySlug = blobPosts.find((p) => p.slug === slug)
  if (blobBySlug) {
    if (blobBySlug.deleted || blobBySlug.status !== 'published') return null
    return blobToPublicPost(blobBySlug)
  }

  if (sanityDoc) {
    const override = blobPosts.find((p) => p.id === getBaseId(sanityDoc._id))
    if (override) {
      if (override.deleted || override.status !== 'published') return null
      return blobToPublicPost(override)
    }
    return sanityToPublicPost(sanityDoc)
  }

  return null
}

export async function listAdminPosts(filters?: {
  status?: string
  category?: string
  search?: string
}): Promise<AdminBlogPostSummary[]> {
  const [docs, blobPosts] = await Promise.all([
    fetchSanityRawPosts(),
    listBlobPosts().catch(() => [] as BlobStoredPost[]),
  ])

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

  const byId = new Map<string, AdminBlogPostSummary>()
  for (const [baseId, pair] of grouped.entries()) {
    const primary = pair.draft || pair.published
    if (!primary) continue
    byId.set(baseId, sanityToSummary(baseId, primary, Boolean(pair.draft), Boolean(pair.published)))
  }

  for (const bp of blobPosts) {
    if (bp.deleted) {
      byId.delete(bp.id)
    } else {
      byId.set(bp.id, blobToSummary(bp))
    }
  }

  let items = Array.from(byId.values())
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

async function getSanityPostOnly(baseId: string): Promise<AdminBlogPostDetail | null> {
  const docs = await blogAdminClient
    .fetch<RawSanityPostDoc[]>(
      groq`*[_type == "post" && (_id == $pubId || _id == $draftId)] ${RAW_POST_PROJECTION}`,
      { pubId: baseId, draftId: `drafts.${baseId}` }
    )
    .catch(() => [] as RawSanityPostDoc[])

  const draft = docs.find((d) => d._id === `drafts.${baseId}`)
  const published = docs.find((d) => d._id === baseId)
  const primary = draft || published
  if (!primary) return null

  const summary = sanityToSummary(baseId, primary, Boolean(draft), Boolean(published))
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

export async function getAdminPost(rawId: string): Promise<AdminBlogPostDetail | null> {
  const baseId = sanitizePostId(rawId)
  const blobPost = await getBlobPost(baseId).catch(() => null)
  if (blobPost) {
    if (blobPost.deleted) return null
    return {
      ...blobToSummary(blobPost),
      bodyMarkdown: blobPost.bodyMarkdown || portableTextToMarkdown(blobPost.body),
      seoTitle: blobPost.seoTitle || '',
      seoDescription: blobPost.seoDescription || '',
      canonicalUrl: blobPost.canonicalUrl || '',
      ctaLabel: blobPost.ctaLabel || '',
      ctaUrl: blobPost.ctaUrl || '',
    }
  }

  return getSanityPostOnly(baseId)
}

export async function listAuthors(): Promise<BlogAuthorItem[]> {
  const [sanityAuthors, blobAuthors] = await Promise.all([
    blogAdminClient
      .fetch<BlogAuthorItem[]>(
        groq`*[_type == "author" && !(_id in path("drafts.**"))] | order(name asc){
          _id,
          name,
          "slug": slug.current,
          biography
        }`
      )
      .catch(() => [] as BlogAuthorItem[]),
    listBlobAuthors().catch(() => [] as BlogAuthorItem[]),
  ])

  const byId = new Map<string, BlogAuthorItem>()
  for (const a of sanityAuthors) byId.set(a._id, a)
  for (const a of blobAuthors) byId.set(a._id, a)
  return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name))
}

export async function createAuthor(input: { name: string; biography?: string }): Promise<BlogAuthorItem> {
  const name = (input.name || '').trim()
  if (!name) {
    throw new Error('Author name is required')
  }
  const slug = slugifyTitle(name)
  const docId = `author-${slug}`

  if (isBlobBlogStorageEnabled()) {
    return saveBlobAuthor({
      _id: docId,
      name,
      slug,
      biography: input.biography?.trim(),
    })
  }

  const created = await blogAdminClient.createIfNotExists({
    _id: docId,
    _type: 'author',
    name,
    slug: { _type: 'slug', current: slug },
    ...(input.biography?.trim() ? { biography: input.biography.trim() } : {}),
  })
  return {
    _id: created._id,
    name: (created.name as string) || name,
    slug,
    biography: input.biography?.trim(),
  }
}

async function resolveUniqueSlug(desiredSlug: string, baseId: string): Promise<string> {
  const candidate = slugifyTitle(desiredSlug)
  const allPosts = await listAdminPosts()
  const conflict = allPosts.some((p) => p.slug === candidate && p.id !== baseId)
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
  const bodyMarkdown = stripDuplicateLeadingH1(
    normalizeMarkdownLineEndings(input.bodyMarkdown || ''),
    title
  ).trim()
  const body =
    Array.isArray(input.body) && input.body.length > 0
      ? input.body
      : markdownToPortableText(bodyMarkdown)

  const categories = normalizeCategories(input.categories)
  const tags = normalizeTags(input.tags)
  const publishedAt =
    input.publishedAt && !Number.isNaN(Date.parse(input.publishedAt))
      ? new Date(input.publishedAt).toISOString()
      : new Date().toISOString()
  const readTime =
    typeof input.readTime === 'number' && input.readTime > 0
      ? Math.round(input.readTime)
      : estimateReadTimeMinutes(bodyMarkdown || portableTextToMarkdown(body) || title)
  const status: 'draft' | 'published' = input.status === 'draft' ? 'draft' : 'published'

  const origin = getSiteOrigin()

  if (isBlobBlogStorageEnabled()) {
    const existing = await getAdminPost(baseId).catch(() => null)
    const authors = await listAuthors().catch(() => [] as BlogAuthorItem[])
    const matchedAuthor = input.authorId?.trim()
      ? authors.find((a) => a._id === input.authorId?.trim())
      : undefined

    let resolvedImageUrl: string | undefined
    let resolvedAssetId: string | undefined
    if (!input.removeMainImage) {
      if (input.mainImageUrl?.trim()) {
        resolvedImageUrl = input.mainImageUrl.trim()
        resolvedAssetId = input.mainImageAssetId?.trim() || `blob:${resolvedImageUrl}`
      } else if (input.mainImageAssetId?.trim().startsWith('blob:')) {
        resolvedAssetId = input.mainImageAssetId.trim()
        resolvedImageUrl = resolvedAssetId.slice('blob:'.length)
      } else if (input.mainImageAssetId?.trim()) {
        resolvedAssetId = input.mainImageAssetId.trim()
        try {
          resolvedImageUrl = urlFor({ _type: 'image', asset: { _ref: resolvedAssetId } }).width(1200).auto('format').url()
        } catch {
          resolvedImageUrl = existing?.mainImageUrl
        }
      } else if (existing?.mainImageUrl || existing?.mainImageAssetId) {
        resolvedImageUrl = existing.mainImageUrl
        resolvedAssetId = existing.mainImageAssetId
      }
    }

    const storedPost: BlobStoredPost = {
      id: baseId,
      slug,
      title,
      excerpt: input.excerpt?.trim() || '',
      bodyMarkdown: bodyMarkdown || portableTextToMarkdown(body),
      body,
      categories,
      tags,
      publishedAt,
      updatedAt: new Date().toISOString(),
      readTime,
      featured: Boolean(input.featured),
      status,
      authorId: input.authorId?.trim() || undefined,
      authorName: matchedAuthor?.name || (input.authorId === existing?.authorId ? existing?.authorName : undefined),
      mainImageUrl: resolvedImageUrl,
      mainImageAssetId: resolvedAssetId,
      seoTitle: input.seoTitle?.trim() || undefined,
      seoDescription: input.seoDescription?.trim() || undefined,
      canonicalUrl: input.canonicalUrl?.trim() || undefined,
      ctaLabel: input.ctaLabel?.trim() || undefined,
      ctaUrl: input.ctaUrl?.trim() || undefined,
      source: input.source || existing?.source || 'admin',
    }

    await saveBlobPost(storedPost)
    return {
      id: baseId,
      docId: baseId,
      slug,
      status,
      url: `${origin}/blog/${slug}`,
      editUrl: `${origin}/admin/blog?edit=${encodeURIComponent(baseId)}`,
      readTime,
      publishedAt,
    }
  }

  const existingPair = await blogAdminClient.fetch<RawSanityPostDoc[]>(
    groq`*[_type == "post" && (_id == $pubId || _id == $draftId)]{ _id, mainImage }`,
    { pubId: baseId, draftId: `drafts.${baseId}` }
  )
  const existingImg = (existingPair.find((d) => d._id === `drafts.${baseId}`) || existingPair[0])?.mainImage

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
    mainImageUrl: existing.mainImageUrl,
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
    mainImageUrl: existing.mainImageUrl,
    featured: existing.featured,
    readTime: existing.readTime,
    seoTitle: existing.seoTitle,
    seoDescription: existing.seoDescription,
    canonicalUrl: existing.canonicalUrl,
    ctaLabel: existing.ctaLabel,
    ctaUrl: existing.ctaUrl,
    source: existing.source,
  })
  if (!isBlobBlogStorageEnabled()) {
    await blogAdminClient.delete(existing.id).catch(() => undefined)
  }
  return result
}

export async function deleteBlogPost(rawId: string): Promise<{ id: string; slug?: string }> {
  const baseId = sanitizePostId(rawId)
  const existing = await getAdminPost(baseId).catch(() => null)
  const existsInSanity = Boolean(await getSanityPostOnly(baseId).catch(() => null))

  if (isBlobBlogStorageEnabled()) {
    await removeBlobPost(baseId, existsInSanity)
  }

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

  if (isBlobBlogStorageEnabled()) {
    const uploaded = await uploadBlobMedia(buffer, filename, contentType)
    return {
      assetId: uploaded.assetId,
      url: uploaded.url,
    }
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
