'use client'

import React, { type ComponentProps, useMemo } from 'react'
import { PortableText } from '@portabletext/react'
import { markdownToPortableText } from '@/lib/blog-portable-text'
import { blogPortableTextComponents } from '@/components/blog/PortableTextComponents'

type PortableTextValue = ComponentProps<typeof PortableText>['value']

interface MarkdownPreviewProps {
  title?: string
  excerpt?: string
  markdown: string
  coverImageUrl?: string
  categories?: string[]
  tags?: string[]
  readTime?: number
}

export default function MarkdownPreview({
  title,
  excerpt,
  markdown,
  coverImageUrl,
  categories,
  tags,
  readTime,
}: MarkdownPreviewProps) {
  const blocks = useMemo(() => markdownToPortableText(markdown || ''), [markdown])

  return (
    <div className="prose prose-slate dark:prose-invert max-w-none bg-white dark:bg-slate-900 rounded-xl border border-gray-200 dark:border-slate-700 p-6 sm:p-8">
      {(categories?.length || readTime) && (
        <div className="flex flex-wrap items-center gap-2 mb-4 not-prose">
          {categories?.map((c) => (
            <span
              key={c}
              className="px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide rounded-full bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300"
            >
              {c}
            </span>
          ))}
          {typeof readTime === 'number' && readTime > 0 && (
            <span className="text-xs text-gray-500 dark:text-slate-400">
              {readTime} min read
            </span>
          )}
        </div>
      )}

      {title && (
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-slate-100 mb-3 not-prose">
          {title}
        </h1>
      )}

      {excerpt && (
        <p className="text-base text-gray-600 dark:text-slate-400 italic mb-5 not-prose">
          {excerpt}
        </p>
      )}

      {coverImageUrl && (
        <div className="mb-6 rounded-xl overflow-hidden border border-gray-200 dark:border-slate-700 aspect-[21/9] bg-gray-100 dark:bg-slate-800 not-prose">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={coverImageUrl}
            alt={title || 'Cover preview'}
            className="w-full h-full object-cover"
          />
        </div>
      )}

      {markdown?.trim() ? (
        <PortableText value={blocks as unknown as PortableTextValue} components={blogPortableTextComponents} />
      ) : (
        <p className="text-sm text-gray-400 dark:text-slate-500 italic">
          Start writing Markdown on the left to preview how the published post will render on hexadigitall.com/blog.
        </p>
      )}

      {tags && tags.length > 0 && (
        <div className="mt-8 pt-4 border-t border-gray-200 dark:border-slate-700 flex flex-wrap gap-2 not-prose">
          {tags.map((t) => (
            <span
              key={t}
              className="px-2.5 py-1 text-xs rounded-md bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300"
            >
              #{t}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
