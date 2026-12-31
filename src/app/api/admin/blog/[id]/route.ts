import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath, revalidateTag } from 'next/cache'
import { requireAdminOrMakawKey } from '@/lib/adminAuth'
import {
  deleteBlogPost,
  getAdminPost,
  publishDraftPost,
  unpublishBlogPost,
  upsertBlogPost,
} from '@/lib/blog-service'

export const dynamic = 'force-dynamic'

type RouteContext = {
  params: Promise<{ id: string }>
}

function revalidateBlogRoutes(slug?: string) {
  revalidatePath('/blog')
  revalidateTag('blog', 'default')
  if (slug) {
    revalidatePath(`/blog/${slug}`)
  }
}

export async function GET(request: NextRequest, context: RouteContext) {
  const auth = await requireAdminOrMakawKey(request)
  if (!auth.ok) return auth.response

  try {
    const { id } = await context.params
    const post = await getAdminPost(id)
    if (!post) {
      return NextResponse.json({ success: false, error: 'Post not found' }, { status: 404 })
    }
    return NextResponse.json({ success: true, post })
  } catch (error) {
    console.error('Admin blog [id] GET error:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Failed to load post' },
      { status: 500 }
    )
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const auth = await requireAdminOrMakawKey(request)
  if (!auth.ok) return auth.response

  try {
    const { id } = await context.params
    const body = await request.json()

    if (body?.action === 'publish') {
      const result = await publishDraftPost(id)
      revalidateBlogRoutes(result.slug)
      return NextResponse.json({ success: true, post: result })
    }

    if (body?.action === 'unpublish') {
      const result = await unpublishBlogPost(id)
      revalidateBlogRoutes(result.slug)
      return NextResponse.json({ success: true, post: result })
    }

    const existing = await getAdminPost(id)
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Post not found' }, { status: 404 })
    }

    const result = await upsertBlogPost({
      id: existing.id,
      title: body.title ?? existing.title,
      slug: body.slug ?? existing.slug,
      excerpt: body.excerpt ?? existing.excerpt,
      bodyMarkdown: body.bodyMarkdown ?? body.markdown ?? existing.bodyMarkdown,
      body: body.body,
      categories: body.categories ?? existing.categories,
      tags: body.tags ?? existing.tags,
      publishedAt: body.publishedAt ?? existing.publishedAt,
      status: body.status === 'draft' ? 'draft' : body.status === 'published' ? 'published' : existing.hasPublished && !existing.hasDraft ? 'published' : 'draft',
      authorId: body.authorId !== undefined ? body.authorId : existing.authorId,
      mainImageAssetId: body.mainImageAssetId !== undefined ? body.mainImageAssetId : existing.mainImageAssetId,
      mainImageUrl: body.mainImageUrl !== undefined ? body.mainImageUrl : existing.mainImageUrl,
      removeMainImage: Boolean(body.removeMainImage),
      featured: body.featured !== undefined ? Boolean(body.featured) : existing.featured,
      readTime: typeof body.readTime === 'number' ? body.readTime : existing.readTime,
      seoTitle: body.seoTitle ?? existing.seoTitle,
      seoDescription: body.seoDescription ?? existing.seoDescription,
      canonicalUrl: body.canonicalUrl ?? existing.canonicalUrl,
      ctaLabel: body.ctaLabel ?? existing.ctaLabel,
      ctaUrl: body.ctaUrl ?? existing.ctaUrl,
      source: body.source ?? existing.source,
    })

    revalidateBlogRoutes(result.slug)
    return NextResponse.json({ success: true, post: result })
  } catch (error) {
    console.error('Admin blog [id] PATCH error:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Failed to update post' },
      { status: 500 }
    )
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const auth = await requireAdminOrMakawKey(request)
  if (!auth.ok) return auth.response

  try {
    const { id } = await context.params
    const deleted = await deleteBlogPost(id)
    revalidateBlogRoutes(deleted.slug)
    return NextResponse.json({ success: true, deleted })
  } catch (error) {
    console.error('Admin blog [id] DELETE error:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Failed to delete post' },
      { status: 500 }
    )
  }
}
