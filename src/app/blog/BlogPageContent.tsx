"use client"

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { urlFor } from '@/sanity/imageUrlBuilder';
import { BLOG_CATEGORIES, getCategoryLabel } from '@/lib/blog-portable-text';
import type { PublicBlogPost } from '@/lib/blog-service';

interface BlogPageContentProps {
  posts: PublicBlogPost[];
}

export default function BlogPageContent({ posts }: BlogPageContentProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [query, setQuery] = useState('');

  const availableCategories = useMemo(() => {
    const used = new Set<string>();
    for (const p of posts) {
      for (const c of p.categories || []) {
        if (c) used.add(c);
      }
    }
    return BLOG_CATEGORIES.filter((c) => used.has(c.value));
  }, [posts]);

  const filtered = useMemo(() => {
    return posts.filter((post) => {
      if (
        selectedCategory !== 'all' &&
        !(post.categories || []).some((c) => c.toLowerCase() === selectedCategory.toLowerCase())
      ) {
        return false;
      }
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const hay = `${post.title} ${post.excerpt || ''} ${(post.categories || []).join(' ')} ${(post.tags || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [posts, selectedCategory, query]);

  return (
    <section className="bg-white dark:bg-slate-900 py-12 md:py-20 min-h-screen">
      <div className="container mx-auto px-6 max-w-4xl">
        <div className="text-center mb-10">
          <h1 className="text-4xl md:text-5xl font-bold font-heading text-gray-900 dark:text-slate-100">Our Blog</h1>
          <p className="mt-4 text-lg text-darkText dark:text-slate-300">Insights on tech, business, marketing, and engineering.</p>
        </div>

        <div className="mb-8 space-y-4">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search articles..."
            className="w-full px-4 py-2.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800 text-gray-900 dark:text-slate-100 focus:ring-2 focus:ring-primary focus:outline-none"
          />

          {availableCategories.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                  selectedCategory === 'all'
                    ? 'bg-primary text-white'
                    : 'bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-700'
                }`}
              >
                All ({posts.length})
              </button>
              {availableCategories.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setSelectedCategory(c.value)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                    selectedCategory === c.value
                      ? 'bg-primary text-white'
                      : 'bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-8">
          {filtered.length > 0 ? (
            filtered.map((post) => {
              let coverSrc: string | null = post.mainImageUrl || null;
              let blurUrl: string | undefined;
              if (!coverSrc && post.mainImage) {
                try {
                  coverSrc = urlFor(post.mainImage as Record<string, unknown>).width(900).height(420).url();
                  blurUrl = urlFor(post.mainImage as Record<string, unknown>).width(20).blur(50).url();
                } catch {
                  coverSrc = null;
                }
              }

              return (
                <Link
                  key={post._id}
                  href={`/blog/${post.slug.current}`}
                  className="group block bg-gray-50 dark:bg-slate-800 rounded-xl shadow-md hover:shadow-lg transition-shadow duration-300 overflow-hidden border border-gray-100 dark:border-slate-700"
                >
                  {coverSrc && (
                    <div className="relative aspect-[16/9] w-full bg-gray-100 dark:bg-slate-700">
                      <Image
                        src={coverSrc}
                        alt={`Cover image for ${post.title}`}
                        fill
                        className="object-cover"
                        {...(blurUrl ? { placeholder: 'blur' as const, blurDataURL: blurUrl } : {})}
                      />
                    </div>
                  )}
                  <div className="p-7 sm:p-8">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-gray-600 dark:text-slate-400 mb-2">
                      {post.featured && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 font-semibold uppercase">
                          Featured
                        </span>
                      )}
                      <span>
                        {new Date(post.publishedAt).toLocaleDateString('en-US', {
                          year: 'numeric',
                          month: 'long',
                          day: 'numeric',
                        })}
                      </span>
                      {post.author?.name && <span>· {post.author.name}</span>}
                      {typeof post.readTime === 'number' && post.readTime > 0 && (
                        <span>· {post.readTime} min read</span>
                      )}
                    </div>
                    <h2 className="text-2xl font-bold font-heading mb-2.5 text-gray-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-cyan-400 transition-colors">
                      {post.title}
                    </h2>
                    {post.excerpt && (
                      <p className="text-sm sm:text-base text-gray-600 dark:text-slate-300 mb-4 line-clamp-2">
                        {post.excerpt}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {post.categories?.map((category) => (
                        <span
                          key={category}
                          className="bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-300 text-xs font-bold px-2.5 py-1 rounded-full"
                        >
                          {getCategoryLabel(category)}
                        </span>
                      ))}
                    </div>
                  </div>
                </Link>
              );
            })
          ) : (
            <div className="text-center py-12">
              <p className="text-lg text-darkText dark:text-slate-300">No blog posts match your filter. Check back soon!</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
