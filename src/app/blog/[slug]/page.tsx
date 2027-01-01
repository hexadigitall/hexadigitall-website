import type { ComponentProps } from 'react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'
import { PortableText } from '@portabletext/react'
import Breadcrumb from '@/components/ui/Breadcrumb'
import BlogNewsletterCard from '@/components/blog/BlogNewsletterCard'
import { blogPortableTextComponents } from '@/components/blog/PortableTextComponents'
import { getCategoryLabel } from '@/lib/blog-portable-text'
import { getPublicPostBySlug } from '@/lib/blog-service'
import { urlFor } from '@/sanity/imageUrlBuilder'

export const dynamic = 'force-dynamic'

type Props = {
  params: Promise<{ slug: string }>
}

type PortableTextValue = ComponentProps<typeof PortableText>['value']

function getPostOgImage(slug: string): string {
  return `https://hexadigitall.com/og-images/post-${slug}.jpg`
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const params = await props.params
  const { slug } = params

  const post = await getPublicPostBySlug(slug)
  if (!post) return { title: 'Post Not Found' }

  const imageUrl = post.ogImageUrl || post.mainImageUrl || getPostOgImage(slug)
  const resolvedTitle = post.seoTitle || post.title
  const resolvedDesc = post.seoDescription || post.excerpt || `Read more about ${post.title}`

  return {
    title: resolvedTitle,
    description: resolvedDesc,
    ...(post.canonicalUrl ? { alternates: { canonical: post.canonicalUrl } } : {}),
    openGraph: {
      title: resolvedTitle,
      description: resolvedDesc,
      url: `https://hexadigitall.com/blog/${slug}`,
      images: [{ url: imageUrl, width: 1200, height: 630 }],
      type: 'article',
      publishedTime: post.publishedAt,
    },
    twitter: {
      card: 'summary_large_image',
      title: resolvedTitle,
      description: resolvedDesc,
      images: [imageUrl],
    },
  }
}

export default async function BlogPostPage(props: Props) {
  const params = await props.params
  const { slug } = params

  const post = await getPublicPostBySlug(slug)
  if (!post) notFound()

  let coverSrc = post.mainImageUrl || ''
  if (!coverSrc && post.mainImage) {
    try {
      coverSrc = urlFor(post.mainImage as Record<string, unknown>).url()
    } catch {
      coverSrc = ''
    }
  }

  let authorImgSrc = ''
  if (post.author?.image) {
    try {
      authorImgSrc = urlFor(post.author.image as Record<string, unknown>).url()
    } catch {
      authorImgSrc = ''
    }
  }

  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.excerpt || undefined,
    datePublished: post.publishedAt,
    ...(coverSrc ? { image: [coverSrc] } : {}),
    author: {
      '@type': 'Person',
      name: post.author?.name || 'Hexadigitall Team',
    },
    mainEntityOfPage: `https://hexadigitall.com/blog/${slug}`,
  }

  const rawCtaLabel = (post.ctaLabel || '').trim()
  const ctaHeading =
    rawCtaLabel
      .replace(/\s+at\s+https?:\/\/\S+/i, '')
      .replace(/https?:\/\/\S+/gi, '')
      .trim() || 'Ready to start your project?'
  const ctaButtonText = ctaHeading.length <= 32 ? ctaHeading : 'Get Started'

  return (
    <article className="bg-white dark:bg-slate-900 min-h-screen">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <div className="container mx-auto px-6 py-12 md:py-20 max-w-4xl">
        <Breadcrumb items={[{ label: 'Blog', href: '/blog' }, { label: post.title }]} />

        <header className="mb-10 mt-8">
          <div className="flex flex-wrap gap-2 mb-6">
            {post.categories?.map((category: string) => (
              <span
                key={category}
                className="px-3 py-1 bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-slate-300 rounded-full text-xs font-bold uppercase tracking-wide"
              >
                {getCategoryLabel(category)}
              </span>
            ))}
          </div>
          <h1 className="text-3xl md:text-5xl font-bold text-gray-900 dark:text-slate-100 mb-6 leading-tight">
            {post.title}
          </h1>

          {post.excerpt && (
            <p className="text-lg text-gray-600 dark:text-slate-300 mb-6 leading-relaxed">
              {post.excerpt}
            </p>
          )}

          <div className="flex items-center justify-between border-t border-b border-gray-100 dark:border-slate-700 py-4">
            <div className="flex items-center gap-3">
              {authorImgSrc && (
                <div className="relative w-10 h-10 rounded-full overflow-hidden">
                  <Image src={authorImgSrc} alt={post.author?.name || 'Author'} fill className="object-cover" />
                </div>
              )}
              <div>
                <p className="text-sm font-bold text-gray-900 dark:text-slate-100">
                  {post.author?.name || 'Hexadigitall Team'}
                </p>
                <p className="text-xs text-gray-500 dark:text-slate-400">
                  {new Date(post.publishedAt).toLocaleDateString('en-US', { dateStyle: 'long' })}
                  {typeof post.readTime === 'number' && post.readTime > 0 ? ` · ${post.readTime} min read` : ''}
                </p>
              </div>
            </div>
          </div>
        </header>

        {coverSrc && (
          <div className="relative w-full aspect-[16/9] rounded-2xl overflow-hidden shadow-lg mb-12 bg-gray-100 dark:bg-slate-800 border border-gray-100 dark:border-slate-800">
            <Image
              src={coverSrc}
              alt={post.title}
              fill
              className="object-cover"
              priority
            />
          </div>
        )}

        <div className="max-w-none text-gray-700 dark:text-slate-300">
          <PortableText
            value={(post.body || []) as PortableTextValue}
            components={blogPortableTextComponents}
          />
        </div>

        {Array.isArray(post.tags) && post.tags.length > 0 && (
          <div className="mt-10 flex flex-wrap gap-2">
            {post.tags.map((tag: string) => (
              <span
                key={tag}
                className="px-3 py-1 rounded-full text-xs bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}

        <BlogNewsletterCard slug={slug} />

        {post.ctaLabel && post.ctaUrl && (
          <div className="mt-12 p-6 sm:p-8 rounded-2xl bg-gradient-to-r from-primary/10 to-purple-500/10 border border-primary/20 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-primary dark:text-cyan-400">
                Ready for the next step?
              </p>
              <p className="text-lg font-bold text-gray-900 dark:text-slate-100 mt-1">
                {ctaHeading}
              </p>
            </div>
            <Link
              href={post.ctaUrl}
              className="px-5 py-2.5 rounded-xl bg-primary text-white font-semibold text-sm hover:opacity-90"
            >
              {ctaButtonText} →
            </Link>
          </div>
        )}

        <div className="mt-16 pt-8 border-t border-gray-200 dark:border-slate-700">
          <Link href="/blog" className="text-primary dark:text-cyan-400 font-semibold hover:underline">
            ← Back to All Posts
          </Link>
        </div>
      </div>
    </article>
  )
}
