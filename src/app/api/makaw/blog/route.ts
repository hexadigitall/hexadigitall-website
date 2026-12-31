import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath, revalidateTag } from 'next/cache'
import { requireAdminOrMakawKey } from '@/lib/adminAuth'
import {
  BLOG_CATEGORIES,
  listAdminPosts,
  listAuthors,
  uploadBlogImageFromBuffer,
  uploadBlogImageFromUrl,
  upsertBlogPost,
} from '@/lib/blog-service'

export const dynamic = 'force-dynamic'

function revalidateBlogRoutes(slug?: string) {
  revalidatePath('/blog')
  revalidateTag('blog', 'default')
  if (slug) {
    revalidatePath(`/blog/${slug}`)
  }
}

export async function GET(request: NextRequest) {
  const auth = await requireAdminOrMakawKey(request)
  if (!auth.ok) return auth.response

  try {
    const [posts, authors] = await Promise.all([listAdminPosts(), listAuthors()])
    return NextResponse.json({
      success: true,
      service: 'hexadigitall-makaw-blog-bridge',
      categories: BLOG_CATEGORIES,
      authors,
      recentPostsCount: posts.length,
    })
  } catch (error) {
    console.error('Makaw blog bridge GET error:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Failed to inspect blog bridge' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAdminOrMakawKey(request)
  if (!auth.ok) return auth.response

  try {
    const body = await request.json()
    const title = String(body?.title ?? body?.headline ?? '').trim()
    if (!title) {
      return NextResponse.json(
        { success: false, error: 'Missing required field: title (or headline)' },
        { status: 400 }
      )
    }

    const bodyMarkdown = String(body?.bodyMarkdown ?? body?.markdown ?? body?.bodyText ?? body?.body ?? '').trim()
    if (!bodyMarkdown && !Array.isArray(body?.body)) {
      return NextResponse.json(
        { success: false, error: 'Missing required field: bodyMarkdown (or body Portable Text)' },
        { status: 400 }
      )
    }

    let mainImageAssetId = typeof body?.mainImageAssetId === 'string' ? body.mainImageAssetId.trim() : ''
    let imageWarning: string | undefined

    if (!mainImageAssetId && typeof body?.imageBase64 === 'string' && body.imageBase64.trim()) {
      try {
        const raw = body.imageBase64.trim()
        const dataUrlMatch = raw.match(/^data:(image\/[A-Za-z0-9.+-]+);base64,(.+)$/)
        const mime = dataUrlMatch ? dataUrlMatch[1] : String(body?.imageContentType || 'image/png')
        const b64 = dataUrlMatch ? dataUrlMatch[2] : raw
        const uploaded = await uploadBlogImageFromBuffer(
          Buffer.from(b64, 'base64'),
          String(body?.imageFilename || `${body?.slug || 'makaw'}-cover.png`),
          mime
        )
        mainImageAssetId = uploaded.assetId
      } catch (err) {
        imageWarning = err instanceof Error ? err.message : 'Failed to upload imageBase64'
      }
    } else if (!mainImageAssetId && (typeof body?.imageUrl === 'string' || typeof body?.coverImageUrl === 'string')) {
      const candidateUrl = String(body.imageUrl || body.coverImageUrl || '').trim()
      if (candidateUrl) {
        try {
          const uploaded = await uploadBlogImageFromUrl(candidateUrl)
          mainImageAssetId = uploaded.assetId
        } catch (err) {
          imageWarning = err instanceof Error ? err.message : 'Failed to fetch cover image URL'
        }
      }
    }

    const isDraft =
      body?.mode === 'draft' ||
      body?.status === 'draft' ||
      body?.isDraft === true

    const result = await upsertBlogPost({
      id: typeof body?.id === 'string' ? body.id : undefined,
      title,
      slug: typeof body?.slug === 'string' ? body.slug : undefined,
      excerpt: typeof body?.excerpt === 'string' ? body.excerpt : undefined,
      bodyMarkdown,
      body: Array.isArray(body?.body) ? body.body : undefined,
      categories: body?.categories,
      tags: body?.tags ?? body?.hashtags,
      publishedAt: typeof body?.publishedAt === 'string' ? body.publishedAt : undefined,
      status: isDraft ? 'draft' : 'published',
      authorId: typeof body?.authorId === 'string' ? body.authorId : undefined,
      mainImageAssetId: mainImageAssetId || undefined,
      featured: Boolean(body?.featured),
      readTime: typeof body?.readTime === 'number' ? body.readTime : undefined,
      seoTitle: typeof body?.seoTitle === 'string' ? body.seoTitle : undefined,
      seoDescription: typeof body?.seoDescription === 'string' ? body.seoDescription : undefined,
      canonicalUrl: typeof body?.canonicalUrl === 'string' ? body.canonicalUrl : undefined,
      ctaLabel: typeof body?.ctaLabel === 'string' ? body.ctaLabel : typeof body?.cta === 'string' ? body.cta : undefined,
      ctaUrl: typeof body?.ctaUrl === 'string' ? body.ctaUrl : typeof body?.targetUrl === 'string' ? body.targetUrl : undefined,
      source: 'makaw',
    })

    revalidateBlogRoutes(result.slug)

    return NextResponse.json(
      {
        success: true,
        id: result.id,
        docId: result.docId,
        slug: result.slug,
        status: result.status,
        url: result.url,
        editUrl: result.editUrl,
        ...(imageWarning ? { imageWarning } : {}),
      },
      { status: 201 }
    )
  } catch (error) {
    console.error('Makaw blog bridge POST error:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Failed to publish via Makaw bridge' },
      { status: 500 }
    )
  }
}
