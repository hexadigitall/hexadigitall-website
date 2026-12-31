/**
 * @jest-environment node
 */
import { NextRequest, NextResponse } from 'next/server'

const mockRequireAdminOrMakawKey = jest.fn()
const mockUpsertBlogPost = jest.fn()
const mockUploadFromBuffer = jest.fn()
const mockUploadFromUrl = jest.fn()
const mockListAdminPosts = jest.fn()
const mockListAuthors = jest.fn()
const mockRevalidatePath = jest.fn()
const mockRevalidateTag = jest.fn()

jest.mock('@/lib/adminAuth', () => ({
  requireAdminOrMakawKey: (...args: unknown[]) => mockRequireAdminOrMakawKey(...args),
}))

jest.mock('@/lib/blog-service', () => ({
  BLOG_CATEGORIES: [
    { value: 'tech', label: 'Tech Teaching' },
    { value: 'business', label: 'Business Decisions' },
    { value: 'marketing', label: 'Marketing Tips' },
    { value: 'content', label: 'Content Strategy' },
  ],
  upsertBlogPost: (...args: unknown[]) => mockUpsertBlogPost(...args),
  uploadBlogImageFromBuffer: (...args: unknown[]) => mockUploadFromBuffer(...args),
  uploadBlogImageFromUrl: (...args: unknown[]) => mockUploadFromUrl(...args),
  listAdminPosts: (...args: unknown[]) => mockListAdminPosts(...args),
  listAuthors: (...args: unknown[]) => mockListAuthors(...args),
}))

jest.mock('next/cache', () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
  revalidateTag: (...args: unknown[]) => mockRevalidateTag(...args),
}))

import { GET, POST } from '@/app/api/makaw/blog/route'

describe('/api/makaw/blog bridge route', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('rejects unauthenticated requests with 401', async () => {
    mockRequireAdminOrMakawKey.mockResolvedValue({
      ok: false,
      response: NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 }),
    })

    const req = new NextRequest('http://localhost:3000/api/makaw/blog', {
      method: 'POST',
      body: JSON.stringify({ title: 'Test' }),
    })
    const res = await POST(req)
    expect(res.status).toBe(401)
    expect(mockUpsertBlogPost).not.toHaveBeenCalled()
  })

  it('accepts Makaw Creator Studio Webhook payload, uploads imageUrl, publishes live, and revalidates /blog', async () => {
    mockRequireAdminOrMakawKey.mockResolvedValue({
      ok: true,
      via: 'api_key',
      user: { username: 'makaw-integration', role: 'admin' },
    })
    mockUploadFromUrl.mockResolvedValue({
      assetId: 'image-makaw-123-1200x630-png',
      url: 'https://cdn.sanity.io/images/puzezel0/production/makaw-123.png',
    })
    mockUpsertBlogPost.mockResolvedValue({
      id: 'post-landing-zones-2027',
      docId: 'post-landing-zones-2027',
      slug: 'landing-zones-2027',
      status: 'published',
      url: 'https://hexadigitall.com/blog/landing-zones-2027',
      editUrl: 'https://hexadigitall.com/admin/blog?edit=post-landing-zones-2027',
      readTime: 2,
      publishedAt: '2026-12-31T16:00:00.000Z',
    })

    const req = new NextRequest('http://localhost:3000/api/makaw/blog', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer secret-key',
      },
      body: JSON.stringify({
        brand: 'Hexadigitall',
        channel: 'Webhook',
        mode: 'live',
        title: 'Landing Zones 2027',
        slug: 'landing-zones-2027',
        excerpt: 'Production cloud baseline guide.',
        bodyMarkdown: '## Overview\nStart building multi-account guardrails today.',
        hashtags: '#AWS #Cloud #DevOps',
        cta: 'Start Learning',
        targetUrl: 'https://hexadigitall.com/courses/cloud',
        categories: ['Tech Teaching', 'Business Decisions'],
        imageUrl: 'https://hexadigitall.com/assets/cover.png',
      }),
    })

    const res = await POST(req)
    const json = await res.json()

    expect(res.status).toBe(201)
    expect(json.success).toBe(true)
    expect(json.url).toBe('https://hexadigitall.com/blog/landing-zones-2027')
    expect(json.editUrl).toContain('/admin/blog?edit=post-landing-zones-2027')
    expect(mockUploadFromUrl).toHaveBeenCalledWith('https://hexadigitall.com/assets/cover.png')
    expect(mockUpsertBlogPost).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Landing Zones 2027',
        slug: 'landing-zones-2027',
        status: 'published',
        mainImageAssetId: 'image-makaw-123-1200x630-png',
        ctaLabel: 'Start Learning',
        ctaUrl: 'https://hexadigitall.com/courses/cloud',
        tags: '#AWS #Cloud #DevOps',
        source: 'makaw',
      })
    )
    expect(mockRevalidatePath).toHaveBeenCalledWith('/blog')
    expect(mockRevalidatePath).toHaveBeenCalledWith('/blog/landing-zones-2027')
  })

  it('supports draft mode with base64 cover upload and GET bridge inspection', async () => {
    mockRequireAdminOrMakawKey.mockResolvedValue({
      ok: true,
      via: 'api_key',
      user: { username: 'makaw-integration', role: 'admin' },
    })
    mockUploadFromBuffer.mockResolvedValue({
      assetId: 'image-b64-999',
      url: 'https://cdn.sanity.io/images/puzezel0/production/b64.png',
    })
    mockUpsertBlogPost.mockResolvedValue({
      id: 'post-draft-1',
      docId: 'drafts.post-draft-1',
      slug: 'draft-1',
      status: 'draft',
      url: 'https://hexadigitall.com/blog/draft-1',
      editUrl: 'https://hexadigitall.com/admin/blog?edit=post-draft-1',
      readTime: 1,
      publishedAt: '2026-12-31T16:00:00.000Z',
    })
    mockListAdminPosts.mockResolvedValue([{ id: 'p1' }, { id: 'p2' }])
    mockListAuthors.mockResolvedValue([{ _id: 'a1', name: 'Hexadigitall' }])

    const getRes = await GET(new NextRequest('http://localhost:3000/api/makaw/blog'))
    const getJson = await getRes.json()
    expect(getRes.status).toBe(200)
    expect(getJson.recentPostsCount).toBe(2)

    const postRes = await POST(
      new NextRequest('http://localhost:3000/api/makaw/blog', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'draft',
          headline: 'Draft Via Makaw',
          bodyMarkdown: 'Draft article content',
          imageBase64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        }),
      })
    )
    expect(postRes.status).toBe(201)
    expect(mockUploadFromBuffer).toHaveBeenCalledTimes(1)
    expect(mockUpsertBlogPost).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Draft Via Makaw',
        status: 'draft',
        mainImageAssetId: 'image-b64-999',
      })
    )
  })
})
