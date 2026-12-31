import { del, list, put } from '@vercel/blob'
import type { PortableTextBlock } from './blog-portable-text'

const POSTS_PREFIX = 'blog/posts/'
const AUTHORS_PREFIX = 'blog/authors/'
const MEDIA_PREFIX = 'blog/media/'

export interface BlobStoredPost {
  id: string
  slug: string
  title: string
  excerpt: string
  bodyMarkdown: string
  body: PortableTextBlock[]
  categories: string[]
  tags: string[]
  publishedAt: string
  updatedAt: string
  readTime: number
  featured: boolean
  status: 'draft' | 'published'
  authorId?: string
  authorName?: string
  mainImageUrl?: string
  mainImageAssetId?: string
  seoTitle?: string
  seoDescription?: string
  canonicalUrl?: string
  ctaLabel?: string
  ctaUrl?: string
  source?: string
  deleted?: boolean
}

export interface BlobStoredAuthor {
  _id: string
  name: string
  slug?: string
  biography?: string
}

export function isBlobBlogStorageEnabled(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim())
}

async function listAllBlobsByPrefix(prefix: string) {
  const blobs: Array<{ url: string; pathname: string; uploadedAt: Date }> = []
  let cursor: string | undefined
  do {
    const page = await list({ prefix, limit: 1000, cursor })
    blobs.push(...page.blobs)
    cursor = page.hasMore ? page.cursor : undefined
  } while (cursor)
  return blobs
}

async function fetchJsonBlob<T>(url: string): Promise<T | null> {
  try {
    const sep = url.includes('?') ? '&' : '?'
    const res = await fetch(`${url}${sep}t=${Date.now()}`, { cache: 'no-store' })
    if (!res.ok) return null
    return (await res.json()) as T
  } catch {
    return null
  }
}

export async function listBlobPosts(): Promise<BlobStoredPost[]> {
  if (!isBlobBlogStorageEnabled()) return []
  const blobs = await listAllBlobsByPrefix(POSTS_PREFIX)
  const jsonBlobs = blobs.filter((b) => b.pathname.endsWith('.json'))
  const loaded = await Promise.all(jsonBlobs.map((b) => fetchJsonBlob<BlobStoredPost>(b.url)))
  return loaded.filter((p): p is BlobStoredPost => Boolean(p && p.id))
}

export async function getBlobPost(baseId: string): Promise<BlobStoredPost | null> {
  if (!isBlobBlogStorageEnabled()) return null
  const exactPath = `${POSTS_PREFIX}${baseId}.json`
  const page = await list({ prefix: exactPath, limit: 10 })
  const hit = page.blobs.find((b) => b.pathname === exactPath)
  if (!hit) return null
  return fetchJsonBlob<BlobStoredPost>(hit.url)
}

export async function saveBlobPost(post: BlobStoredPost): Promise<void> {
  await put(`${POSTS_PREFIX}${post.id}.json`, JSON.stringify(post), {
    access: 'public',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json',
    cacheControlMaxAge: 0,
  })
}

export async function removeBlobPost(baseId: string, preserveTombstone: boolean): Promise<void> {
  const existing = await getBlobPost(baseId)
  if (preserveTombstone) {
    const tombstone: BlobStoredPost = {
      id: baseId,
      slug: existing?.slug || baseId,
      title: existing?.title || baseId,
      excerpt: '',
      bodyMarkdown: '',
      body: [],
      categories: [],
      tags: [],
      publishedAt: existing?.publishedAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      readTime: 1,
      featured: false,
      status: 'draft',
      deleted: true,
    }
    await saveBlobPost(tombstone)
    return
  }

  const exactPath = `${POSTS_PREFIX}${baseId}.json`
  const page = await list({ prefix: exactPath, limit: 10 })
  const urls = page.blobs.filter((b) => b.pathname === exactPath).map((b) => b.url)
  if (urls.length > 0) {
    await del(urls)
  }
}

export async function listBlobAuthors(): Promise<BlobStoredAuthor[]> {
  if (!isBlobBlogStorageEnabled()) return []
  const blobs = await listAllBlobsByPrefix(AUTHORS_PREFIX)
  const jsonBlobs = blobs.filter((b) => b.pathname.endsWith('.json'))
  const loaded = await Promise.all(jsonBlobs.map((b) => fetchJsonBlob<BlobStoredAuthor>(b.url)))
  return loaded.filter((a): a is BlobStoredAuthor => Boolean(a && a._id && a.name))
}

export async function saveBlobAuthor(author: BlobStoredAuthor): Promise<BlobStoredAuthor> {
  await put(`${AUTHORS_PREFIX}${author._id}.json`, JSON.stringify(author), {
    access: 'public',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json',
    cacheControlMaxAge: 0,
  })
  return author
}

export async function uploadBlobMedia(
  buffer: Buffer,
  filename: string,
  contentType: string
): Promise<{ assetId: string; url: string }> {
  const safeName = (filename || 'blog-cover.png').replace(/[^A-Za-z0-9._-]/g, '-')
  const res = await put(`${MEDIA_PREFIX}${Date.now()}-${safeName}`, buffer, {
    access: 'public',
    addRandomSuffix: true,
    contentType,
  })
  return {
    assetId: `blob:${res.url}`,
    url: res.url,
  }
}
