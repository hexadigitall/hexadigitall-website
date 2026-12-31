import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath, revalidateTag } from 'next/cache'
import { requireAdminOrMakawKey } from '@/lib/adminAuth'
import { BLOG_CATEGORIES, listAdminPosts, listAuthors, upsertBlogPost } from '@/lib/blog-service'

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
    const { searchParams } = request.nextUrl
    const status = searchParams.get('status') || 'all'
    const category = searchParams.get('category') || 'all'
    const search = searchParams.get('search') || ''

    const [posts, authors] = await Promise.all([
      listAdminPosts({ status, category, search }),
      listAuthors(),
    ])

    return NextResponse.json({
      success: true,
      posts,
      authors,
      categories: BLOG_CATEGORIES,
      makawEndpoint: '/api/makaw/blog',
      makawKeyConfigured: Boolean(process.env.MAKAW_BLOG_API_KEY || process.env.SANITY_REVALIDATE_SECRET),
    })
  } catch (error) {
    console.error('Admin blog GET error:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Failed to list blog posts' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAdminOrMakawKey(request)
  if (!auth.ok) return auth.response

  try {
    const body = await request.json()
    if (!body?.title || !String(body.title).trim()) {
      return NextResponse.json({ success: false, error: 'Title is required' }, { status: 400 })
    }

    const result = await upsertBlogPost({
      id: body.id,
      title: String(body.title),
      slug: body.slug,
      excerpt: body.excerpt,
      bodyMarkdown: body.bodyMarkdown ?? body.markdown ?? '',
      body: body.body,
      categories: body.categories,
      tags: body.tags,
      publishedAt: body.publishedAt,
      status: body.status === 'draft' ? 'draft' : 'published',
      authorId: body.authorId,
      mainImageAssetId: body.mainImageAssetId,
      mainImageUrl: body.mainImageUrl,
      removeMainImage: Boolean(body.removeMainImage),
      featured: Boolean(body.featured),
      readTime: typeof body.readTime === 'number' ? body.readTime : undefined,
      seoTitle: body.seoTitle,
      seoDescription: body.seoDescription,
      canonicalUrl: body.canonicalUrl,
      ctaLabel: body.ctaLabel,
      ctaUrl: body.ctaUrl,
      source: body.source || (auth.via === 'api_key' ? 'makaw' : 'admin'),
    })

    revalidateBlogRoutes(result.slug)

    return NextResponse.json(
      { success: true, post: result },
      { status: body.id ? 200 : 201 }
    )
  } catch (error) {
    console.error('Admin blog POST error:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Failed to save blog post' },
      { status: 500 }
    )
  }
}
