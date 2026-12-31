'use client'

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import Breadcrumbs from '@/components/admin/Breadcrumbs'
import AdminNavbar from '@/components/admin/AdminNavbar'
import MarkdownPreview from '@/components/admin/blog/MarkdownPreview'
import MakawIntegrationModal from '@/components/admin/blog/MakawIntegrationModal'
import {
  BLOG_CATEGORIES,
  estimateReadTimeMinutes,
  normalizeTags,
  slugifyTitle,
} from '@/lib/blog-portable-text'
import {
  ArrowRightOnRectangleIcon,
  ArrowTopRightOnSquareIcon,
  CloudArrowUpIcon,
  DocumentDuplicateIcon,
  EyeIcon,
  LinkIcon,
  PhotoIcon,
  PlusIcon,
  TrashIcon,
} from '@heroicons/react/24/outline'

interface AuthorItem {
  _id: string
  name: string
  slug?: string
  biography?: string
}

interface PostSummary {
  id: string
  status: 'published' | 'draft' | 'published_with_draft'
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

interface EditorState {
  id?: string
  title: string
  slug: string
  autoSlug: boolean
  excerpt: string
  bodyMarkdown: string
  categories: string[]
  tagsText: string
  publishedAtLocal: string
  authorId: string
  mainImageAssetId: string
  mainImageUrl: string
  removeMainImage: boolean
  featured: boolean
  seoTitle: string
  seoDescription: string
  canonicalUrl: string
  ctaLabel: string
  ctaUrl: string
}

const AUTOSAVE_STORAGE_KEY = 'hexadigitall_admin_blog_autosave_v1'

function toLocalDateTimeInput(iso?: string): string {
  const date = iso && !Number.isNaN(Date.parse(iso)) ? new Date(iso) : new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`
}

function emptyEditorState(defaultAuthorId = ''): EditorState {
  return {
    id: undefined,
    title: '',
    slug: '',
    autoSlug: true,
    excerpt: '',
    bodyMarkdown: '',
    categories: ['tech'],
    tagsText: '',
    publishedAtLocal: toLocalDateTimeInput(),
    authorId: defaultAuthorId,
    mainImageAssetId: '',
    mainImageUrl: '',
    removeMainImage: false,
    featured: false,
    seoTitle: '',
    seoDescription: '',
    canonicalUrl: '',
    ctaLabel: '',
    ctaUrl: '',
  }
}

function AdminBlogCreatorInner() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const editParam = searchParams.get('edit')

  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [authLoading, setAuthLoading] = useState(true)
  const [adminUser, setAdminUser] = useState('')

  const [posts, setPosts] = useState<PostSummary[]>([])
  const [authors, setAuthors] = useState<AuthorItem[]>([])
  const [makawKeyConfigured, setMakawKeyConfigured] = useState(false)
  const [loadingPosts, setLoadingPosts] = useState(false)
  const [savingMode, setSavingMode] = useState<'draft' | 'published' | null>(null)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [imageUrlInput, setImageUrlInput] = useState('')

  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [viewMode, setViewMode] = useState<'split' | 'write' | 'preview'>('split')
  const [showSeoPanel, setShowSeoPanel] = useState(false)
  const [showMakawModal, setShowMakawModal] = useState(false)

  const [newAuthorOpen, setNewAuthorOpen] = useState(false)
  const [newAuthorName, setNewAuthorName] = useState('')
  const [creatingAuthor, setCreatingAuthor] = useState(false)

  const [selectedSummary, setSelectedSummary] = useState<PostSummary | null>(null)
  const [editor, setEditor] = useState<EditorState>(() => emptyEditorState())
  const [dirty, setDirty] = useState(false)
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [recoverableDraft, setRecoverableDraft] = useState<EditorState | null>(null)

  const markdownRef = useRef<HTMLTextAreaElement | null>(null)
  const coverFileInputRef = useRef<HTMLInputElement | null>(null)
  const inlineImageInputRef = useRef<HTMLInputElement | null>(null)

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message })
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev))
    }, 4500)
  }, [])

  const getAuthHeaders = useCallback((extra?: Record<string, string>) => {
    const token = localStorage.getItem('admin_token') || ''
    return {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...extra,
    }
  }, [])

  const loadPostsAndAuthors = useCallback(async () => {
    setLoadingPosts(true)
    try {
      const res = await fetch('/api/admin/blog', {
        cache: 'no-store',
        headers: getAuthHeaders(),
      })
      if (res.status === 401) {
        router.push('/admin/login')
        return
      }
      const data = await res.json()
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Failed to load blog posts')
      }
      setPosts(data.posts || [])
      setAuthors(data.authors || [])
      setMakawKeyConfigured(Boolean(data.makawKeyConfigured))
      if (!editor.id && !editor.authorId && Array.isArray(data.authors) && data.authors[0]?._id) {
        setEditor((prev) => ({ ...prev, authorId: prev.authorId || data.authors[0]._id }))
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to load blog workspace')
    } finally {
      setLoadingPosts(false)
    }
  }, [editor.authorId, editor.id, getAuthHeaders, router, showToast])

  const openPostForEdit = useCallback(
    async (id: string) => {
      try {
        const res = await fetch(`/api/admin/blog/${encodeURIComponent(id)}`, {
          cache: 'no-store',
          headers: getAuthHeaders(),
        })
        const data = await res.json()
        if (!res.ok || !data?.success || !data.post) {
          throw new Error(data?.error || 'Could not load post')
        }
        const p = data.post
        setSelectedSummary({
          id: p.id,
          status: p.status,
          hasDraft: p.hasDraft,
          hasPublished: p.hasPublished,
          title: p.title,
          slug: p.slug,
          excerpt: p.excerpt || '',
          categories: p.categories || [],
          tags: p.tags || [],
          publishedAt: p.publishedAt,
          updatedAt: p.updatedAt,
          readTime: p.readTime,
          featured: Boolean(p.featured),
          authorId: p.authorId,
          authorName: p.authorName,
          mainImageUrl: p.mainImageUrl,
          mainImageAssetId: p.mainImageAssetId,
          source: p.source,
        })
        setEditor({
          id: p.id,
          title: p.title || '',
          slug: p.slug || '',
          autoSlug: false,
          excerpt: p.excerpt || '',
          bodyMarkdown: p.bodyMarkdown || '',
          categories: Array.isArray(p.categories) ? p.categories : [],
          tagsText: Array.isArray(p.tags) ? p.tags.join(', ') : '',
          publishedAtLocal: toLocalDateTimeInput(p.publishedAt),
          authorId: p.authorId || '',
          mainImageAssetId: p.mainImageAssetId || '',
          mainImageUrl: p.mainImageUrl || '',
          removeMainImage: false,
          featured: Boolean(p.featured),
          seoTitle: p.seoTitle || '',
          seoDescription: p.seoDescription || '',
          canonicalUrl: p.canonicalUrl || '',
          ctaLabel: p.ctaLabel || '',
          ctaUrl: p.ctaUrl || '',
        })
        setDirty(false)
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Failed to load article')
      }
    },
    [getAuthHeaders, showToast]
  )

  useEffect(() => {
    const verifyAuth = async () => {
      const token = localStorage.getItem('admin_token')
      const session = localStorage.getItem('admin_session')
      if (!token || !session) {
        router.push('/admin/login')
        return
      }
      try {
        const res = await fetch('/api/admin/auth', {
          headers: { Authorization: `Bearer ${token}` },
        })
        if (!res.ok) {
          router.push('/admin/login')
          return
        }
        const sessionData = JSON.parse(session)
        setAdminUser(sessionData.username || 'admin')
        setIsAuthenticated(true)
      } catch {
        router.push('/admin/login')
      } finally {
        setAuthLoading(false)
      }
    }
    verifyAuth()
  }, [router])

  useEffect(() => {
    if (!isAuthenticated) return
    loadPostsAndAuthors()
    try {
      const raw = localStorage.getItem(AUTOSAVE_STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as EditorState
        if (parsed?.title || parsed?.bodyMarkdown) {
          setRecoverableDraft(parsed)
        }
      }
    } catch {
      // Ignore corrupt backup
    }
  }, [isAuthenticated, loadPostsAndAuthors])

  useEffect(() => {
    if (isAuthenticated && editParam) {
      openPostForEdit(editParam)
    }
  }, [isAuthenticated, editParam, openPostForEdit])

  useEffect(() => {
    if (!dirty) return
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(AUTOSAVE_STORAGE_KEY, JSON.stringify(editor))
      } catch {
        // Ignore quota errors
      }
    }, 600)
    return () => clearTimeout(timer)
  }, [dirty, editor])

  const filteredPosts = useMemo(() => {
    return posts.filter((p) => {
      if (statusFilter === 'draft' && !p.hasDraft) return false
      if (statusFilter === 'published' && !p.hasPublished) return false
      if (
        categoryFilter !== 'all' &&
        !p.categories.some((c) => c.toLowerCase() === categoryFilter.toLowerCase())
      ) {
        return false
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase()
        const hay = `${p.title} ${p.slug} ${p.excerpt} ${p.tags.join(' ')}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [posts, statusFilter, categoryFilter, searchQuery])

  const wordCount = useMemo(
    () => editor.bodyMarkdown.trim().split(/\s+/).filter(Boolean).length,
    [editor.bodyMarkdown]
  )
  const readTime = useMemo(
    () => estimateReadTimeMinutes(editor.bodyMarkdown || editor.title),
    [editor.bodyMarkdown, editor.title]
  )
  const parsedTags = useMemo(() => normalizeTags(editor.tagsText), [editor.tagsText])

  const updateEditor = (patch: Partial<EditorState>) => {
    setEditor((prev) => {
      const next = { ...prev, ...patch }
      if (patch.title !== undefined && next.autoSlug) {
        next.slug = slugifyTitle(patch.title)
      }
      return next
    })
    setDirty(true)
  }

  const startNewPost = () => {
    setSelectedSummary(null)
    setEditor(emptyEditorState(authors[0]?._id || ''))
    setDirty(false)
  }

  const duplicateCurrentPost = () => {
    setSelectedSummary(null)
    setEditor((prev) => ({
      ...prev,
      id: undefined,
      title: prev.title ? `${prev.title} (Copy)` : 'Untitled Copy',
      slug: prev.slug ? `${prev.slug}-copy` : '',
      autoSlug: false,
      publishedAtLocal: toLocalDateTimeInput(),
    }))
    setDirty(true)
    showToast('success', 'Duplicated into a new unsaved draft.')
  }

  const insertMarkdownSnippet = (before: string, after = '', placeholder = 'text') => {
    const el = markdownRef.current
    if (!el) {
      updateEditor({ bodyMarkdown: `${editor.bodyMarkdown}\n${before}${placeholder}${after}`.trimStart() })
      return
    }
    const start = el.selectionStart
    const end = el.selectionEnd
    const value = editor.bodyMarkdown
    const selected = value.slice(start, end) || placeholder
    const nextValue = `${value.slice(0, start)}${before}${selected}${after}${value.slice(end)}`
    updateEditor({ bodyMarkdown: nextValue })
    requestAnimationFrame(() => {
      el.focus()
      const cursorStart = start + before.length
      el.setSelectionRange(cursorStart, cursorStart + selected.length)
    })
  }

  const uploadImageFile = async (file: File): Promise<{ assetId: string; url: string } | null> => {
    setUploadingImage(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const res = await fetch('/api/admin/blog/upload-image', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: formData,
      })
      const data = await res.json()
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Upload failed')
      }
      return { assetId: data.assetId, url: data.url }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Image upload failed')
      return null
    } finally {
      setUploadingImage(false)
    }
  }

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const uploaded = await uploadImageFile(file)
    if (uploaded) {
      updateEditor({
        mainImageAssetId: uploaded.assetId,
        mainImageUrl: uploaded.url,
        removeMainImage: false,
      })
      showToast('success', 'Cover image uploaded to CDN.')
    }
  }

  const handleImportCoverUrl = async () => {
    const url = imageUrlInput.trim()
    if (!url) return
    setUploadingImage(true)
    try {
      const res = await fetch('/api/admin/blog/upload-image', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ imageUrl: url }),
      })
      const data = await res.json()
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Failed to import image URL')
      }
      updateEditor({
        mainImageAssetId: data.assetId,
        mainImageUrl: data.url,
        removeMainImage: false,
      })
      setImageUrlInput('')
      showToast('success', 'Cover image imported and hosted.')
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to import image URL')
    } finally {
      setUploadingImage(false)
    }
  }

  const handleInlineImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const uploaded = await uploadImageFile(file)
    if (uploaded) {
      const alt = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ')
      insertMarkdownSnippet(`\n![${alt}](`, `)\n`, uploaded.url)
      showToast('success', 'Inline image uploaded and inserted.')
    }
  }

  const handleSave = async (targetStatus: 'draft' | 'published') => {
    if (!editor.title.trim()) {
      showToast('error', 'Please enter a post title first.')
      return
    }
    if (!editor.bodyMarkdown.trim()) {
      showToast('error', 'Please write article content before saving.')
      return
    }

    setSavingMode(targetStatus)
    try {
      const payload = {
        id: editor.id,
        title: editor.title.trim(),
        slug: editor.slug.trim() || slugifyTitle(editor.title),
        excerpt: editor.excerpt.trim(),
        bodyMarkdown: editor.bodyMarkdown,
        categories: editor.categories,
        tags: parsedTags,
        publishedAt: editor.publishedAtLocal
          ? new Date(editor.publishedAtLocal).toISOString()
          : new Date().toISOString(),
        status: targetStatus,
        authorId: editor.authorId || undefined,
        mainImageAssetId: editor.mainImageAssetId || undefined,
        mainImageUrl: editor.mainImageUrl || undefined,
        removeMainImage: editor.removeMainImage,
        featured: editor.featured,
        readTime,
        seoTitle: editor.seoTitle.trim() || undefined,
        seoDescription: editor.seoDescription.trim() || undefined,
        canonicalUrl: editor.canonicalUrl.trim() || undefined,
        ctaLabel: editor.ctaLabel.trim() || undefined,
        ctaUrl: editor.ctaUrl.trim() || undefined,
      }

      const res = await fetch('/api/admin/blog', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok || !data?.success || !data.post) {
        throw new Error(data?.error || 'Failed to save blog post')
      }

      localStorage.removeItem(AUTOSAVE_STORAGE_KEY)
      setRecoverableDraft(null)
      showToast(
        'success',
        targetStatus === 'published'
          ? `Published live at /blog/${data.post.slug}`
          : `Saved draft "${editor.title.trim()}"`
      )
      await loadPostsAndAuthors()
      await openPostForEdit(data.post.id)
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSavingMode(null)
    }
  }

  const handleUnpublish = async () => {
    if (!editor.id) return
    setSavingMode('draft')
    try {
      const res = await fetch(`/api/admin/blog/${encodeURIComponent(editor.id)}`, {
        method: 'PATCH',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ action: 'unpublish' }),
      })
      const data = await res.json()
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Failed to unpublish')
      }
      showToast('success', 'Moved post back to Drafts (removed from public /blog).')
      await loadPostsAndAuthors()
      await openPostForEdit(editor.id)
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unpublish failed')
    } finally {
      setSavingMode(null)
    }
  }

  const handleDelete = async (idToDelete?: string) => {
    const id = idToDelete || editor.id
    if (!id) return
    if (!window.confirm('Delete this post permanently (including published and draft copies)?')) {
      return
    }
    try {
      const res = await fetch(`/api/admin/blog/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      })
      const data = await res.json()
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Delete failed')
      }
      showToast('success', 'Post deleted.')
      if (editor.id === id) {
        startNewPost()
      }
      await loadPostsAndAuthors()
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Delete failed')
    }
  }

  const handleCreateAuthor = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newAuthorName.trim()) return
    setCreatingAuthor(true)
    try {
      const res = await fetch('/api/admin/blog/authors', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ name: newAuthorName.trim() }),
      })
      const data = await res.json()
      if (!res.ok || !data?.success || !data.author) {
        throw new Error(data?.error || 'Failed to add author')
      }
      setAuthors((prev) => [...prev, data.author])
      updateEditor({ authorId: data.author._id })
      setNewAuthorName('')
      setNewAuthorOpen(false)
      showToast('success', `Author "${data.author.name}" added.`)
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Author creation failed')
    } finally {
      setCreatingAuthor(false)
    }
  }

  const toggleCategory = (catValue: string) => {
    const exists = editor.categories.includes(catValue)
    updateEditor({
      categories: exists
        ? editor.categories.filter((c) => c !== catValue)
        : [...editor.categories, catValue],
    })
  }

  const handleLogout = () => {
    localStorage.removeItem('admin_token')
    localStorage.removeItem('admin_session')
    document.cookie = 'admin_token=; Path=/; Max-Age=0'
    router.push('/admin/login')
  }

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-slate-950">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary" />
      </div>
    )
  }

  if (!isAuthenticated) return null

  const siteOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://hexadigitall.com'

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-slate-950">
      <header className="bg-white dark:bg-slate-900 shadow-sm border-b border-gray-200 dark:border-slate-700 sticky top-0 z-20">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <div className="flex items-center gap-3">
                <h1 className="text-lg sm:text-2xl font-bold bg-gradient-to-r from-primary to-purple-600 bg-clip-text text-transparent truncate">
                  Hexadigitall Blog Studio
                </h1>
                <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 text-xs font-medium rounded-full bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300">
                  Direct CMS Sync
                </span>
              </div>
              <div className="hidden md:block text-xs">
                <Breadcrumbs
                  items={[
                    { label: 'Admin', href: '/admin/dashboard' },
                    { label: 'Blog Studio' },
                  ]}
                />
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
              <button
                onClick={() => setShowMakawModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-medium rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60"
              >
                <LinkIcon className="h-4 w-4" />
                <span>Makaw Bridge</span>
              </button>
              <Link
                href="/blog"
                target="_blank"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-medium rounded-lg border border-gray-300 dark:border-slate-600 text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800"
              >
                <span>Public Blog</span>
                <ArrowTopRightOnSquareIcon className="h-4 w-4" />
              </Link>
              <span className="hidden lg:inline text-xs text-gray-500 dark:text-slate-400">
                @{adminUser}
              </span>
              <button
                onClick={handleLogout}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs sm:text-sm rounded-lg text-gray-600 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-800"
              >
                <ArrowRightOnRectangleIcon className="h-4 w-4" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          </div>
        </div>
        <AdminNavbar />
      </header>

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5">
        {toast && (
          <div
            className={`mb-4 px-4 py-3 rounded-xl border text-sm font-medium flex items-center justify-between ${
              toast.type === 'success'
                ? 'bg-green-50 dark:bg-green-950/40 border-green-200 dark:border-green-800 text-green-800 dark:text-green-200'
                : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
            }`}
          >
            <span>{toast.message}</span>
            <button onClick={() => setToast(null)} className="text-xs underline ml-4">
              Dismiss
            </button>
          </div>
        )}

        {recoverableDraft && !dirty && (
          <div className="mb-4 px-4 py-3 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
            <span>
              Unsaved local draft found: <strong>{recoverableDraft.title || 'Untitled Post'}</strong>
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  setEditor(recoverableDraft)
                  setDirty(true)
                  setRecoverableDraft(null)
                }}
                className="px-3 py-1 rounded bg-amber-600 text-white font-medium hover:bg-amber-700"
              >
                Restore Draft
              </button>
              <button
                onClick={() => {
                  localStorage.removeItem(AUTOSAVE_STORAGE_KEY)
                  setRecoverableDraft(null)
                }}
                className="px-3 py-1 rounded border border-amber-300 dark:border-amber-700 hover:bg-amber-100 dark:hover:bg-amber-900/40"
              >
                Discard
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Post List Sidebar */}
          <aside className="lg:col-span-4 xl:col-span-3 bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-700 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-gray-200 dark:border-slate-700 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-semibold text-gray-900 dark:text-slate-100">
                  Posts ({filteredPosts.length})
                </h2>
                <button
                  onClick={startNewPost}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-primary text-white hover:opacity-90"
                >
                  <PlusIcon className="h-4 w-4" />
                  New Post
                </button>
              </div>

              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, slug, tag..."
                className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 focus:ring-2 focus:ring-primary focus:outline-none"
              />

              <div className="flex items-center gap-1.5">
                {(['all', 'published', 'draft'] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => setStatusFilter(s)}
                    className={`flex-1 py-1 text-xs font-medium rounded-md capitalize ${
                      statusFilter === s
                        ? 'bg-primary text-white'
                        : 'bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-gray-800 dark:text-slate-200"
              >
                <option value="all">All Categories</option>
                {BLOG_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="max-h-[70vh] overflow-y-auto divide-y divide-gray-100 dark:divide-slate-800">
              {loadingPosts ? (
                <div className="p-6 text-center text-xs text-gray-500">Loading posts...</div>
              ) : filteredPosts.length === 0 ? (
                <div className="p-6 text-center text-xs text-gray-500 dark:text-slate-400">
                  No posts match this filter yet.
                </div>
              ) : (
                filteredPosts.map((post) => {
                  const active = editor.id === post.id
                  return (
                    <div
                      key={post.id}
                      onClick={() => openPostForEdit(post.id)}
                      className={`p-3.5 cursor-pointer transition-colors ${
                        active
                          ? 'bg-blue-50/80 dark:bg-blue-950/30 border-l-4 border-primary'
                          : 'hover:bg-gray-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        {post.mainImageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={post.mainImageUrl}
                            alt=""
                            className="w-12 h-12 rounded-lg object-cover flex-shrink-0 bg-gray-100 dark:bg-slate-800"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-lg bg-gray-100 dark:bg-slate-800 flex items-center justify-center flex-shrink-0 text-gray-400">
                            <PhotoIcon className="h-5 w-5" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap mb-1">
                            <span
                              className={`px-1.5 py-0.5 text-[10px] font-semibold rounded uppercase ${
                                post.status === 'published'
                                  ? 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300'
                                  : post.status === 'published_with_draft'
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                                    : 'bg-gray-200 text-gray-700 dark:bg-slate-700 dark:text-slate-300'
                              }`}
                            >
                              {post.status === 'published_with_draft'
                                ? 'Live + Draft'
                                : post.status}
                            </span>
                            {post.source === 'makaw' && (
                              <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300">
                                Makaw
                              </span>
                            )}
                            <span className="text-[11px] text-gray-400 dark:text-slate-500">
                              {post.readTime}m
                            </span>
                          </div>
                          <h3 className="text-sm font-semibold text-gray-900 dark:text-slate-100 truncate">
                            {post.title}
                          </h3>
                          <p className="text-[11px] text-gray-500 dark:text-slate-400 truncate">
                            /{post.slug}
                          </p>
                        </div>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </aside>

          {/* Main Editor + Live Preview Workspace */}
          <main className="lg:col-span-8 xl:col-span-9 space-y-4">
            {/* Top Sticky Action Strip */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-700 shadow-sm p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-medium text-gray-500 dark:text-slate-400">
                  {editor.id ? `Editing ID: ${editor.id}` : 'New Unsaved Article'}
                </span>
                {dirty && (
                  <span className="px-2 py-0.5 text-[11px] rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                    Unsaved changes
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <div className="inline-flex rounded-lg border border-gray-200 dark:border-slate-700 p-0.5 bg-gray-100 dark:bg-slate-800">
                  {(['write', 'split', 'preview'] as const).map((m) => (
                    <button
                      key={m}
                      onClick={() => setViewMode(m)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize ${
                        viewMode === m
                          ? 'bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 shadow-sm'
                          : 'text-gray-600 dark:text-slate-400'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>

                {editor.id && (
                  <>
                    <button
                      onClick={duplicateCurrentPost}
                      title="Duplicate post"
                      className="p-2 rounded-lg border border-gray-200 dark:border-slate-700 text-gray-600 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-800"
                    >
                      <DocumentDuplicateIcon className="h-4 w-4" />
                    </button>
                    {selectedSummary?.hasPublished && (
                      <>
                        <Link
                          href={`/blog/${editor.slug}`}
                          target="_blank"
                          title="Open live article"
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-gray-300 dark:border-slate-600 text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800"
                        >
                          <EyeIcon className="h-4 w-4" />
                          View Live
                        </Link>
                        <button
                          onClick={handleUnpublish}
                          disabled={savingMode !== null}
                          className="px-3 py-1.5 text-xs font-medium rounded-lg border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 disabled:opacity-50"
                        >
                          Unpublish
                        </button>
                      </>
                    )}
                    <button
                      onClick={() => handleDelete()}
                      title="Delete post"
                      className="p-2 rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </>
                )}

                <button
                  onClick={() => handleSave('draft')}
                  disabled={savingMode !== null}
                  className="px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-gray-800 dark:text-slate-100 hover:bg-gray-100 dark:hover:bg-slate-700 disabled:opacity-50"
                >
                  {savingMode === 'draft' ? 'Saving...' : 'Save Draft'}
                </button>
                <button
                  onClick={() => handleSave('published')}
                  disabled={savingMode !== null}
                  className="px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg bg-gradient-to-r from-primary to-purple-600 text-white hover:opacity-95 shadow-sm disabled:opacity-50"
                >
                  {savingMode === 'published'
                    ? 'Publishing...'
                    : selectedSummary?.hasPublished
                      ? 'Update Live Post'
                      : 'Publish Live'}
                </button>
              </div>
            </div>

            {/* Title + Slug */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-700 shadow-sm p-4 sm:p-5 space-y-3">
              <input
                type="text"
                value={editor.title}
                onChange={(e) => updateEditor({ title: e.target.value })}
                placeholder="Article Headline (e.g., How to Architect Production Cloud Landing Zones in 2027)"
                className="w-full text-xl sm:text-2xl font-bold bg-transparent text-gray-900 dark:text-slate-100 placeholder-gray-400 focus:outline-none border-b border-gray-200 dark:border-slate-700 pb-2"
              />
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-gray-500 dark:text-slate-400 font-mono">
                  {siteOrigin}/blog/
                </span>
                <input
                  type="text"
                  value={editor.slug}
                  onChange={(e) =>
                    updateEditor({ slug: slugifyTitle(e.target.value), autoSlug: false })
                  }
                  placeholder="article-url-slug"
                  className="flex-1 min-w-[180px] px-2.5 py-1 font-mono text-xs rounded border border-gray-300 dark:border-slate-600 bg-gray-50 dark:bg-slate-800 text-gray-800 dark:text-slate-200"
                />
                <label className="inline-flex items-center gap-1.5 text-gray-600 dark:text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editor.autoSlug}
                    onChange={(e) =>
                      updateEditor({
                        autoSlug: e.target.checked,
                        slug: e.target.checked ? slugifyTitle(editor.title) : editor.slug,
                      })
                    }
                  />
                  <span>Auto-slug</span>
                </label>
                <span className="ml-auto text-gray-500 dark:text-slate-400">
                  {wordCount} words · {readTime} min read
                </span>
              </div>
            </div>

            {/* Cover Image + Categorization + Metadata Card */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
              <div className="xl:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-700 shadow-sm p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-gray-900 dark:text-slate-100">
                    Cover Image
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => coverFileInputRef.current?.click()}
                      disabled={uploadingImage}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg bg-primary text-white hover:opacity-90 disabled:opacity-50"
                    >
                      <CloudArrowUpIcon className="h-4 w-4" />
                      {uploadingImage ? 'Uploading...' : 'Upload File'}
                    </button>
                    {editor.mainImageUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          updateEditor({
                            mainImageAssetId: '',
                            mainImageUrl: '',
                            removeMainImage: true,
                          })
                        }
                        className="px-2 py-1 text-xs rounded-lg border border-gray-300 dark:border-slate-600 text-gray-600 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-800"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
                <input
                  ref={coverFileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleCoverUpload}
                  className="hidden"
                />

                {editor.mainImageUrl ? (
                  <div className="relative aspect-[21/9] rounded-xl overflow-hidden border border-gray-200 dark:border-slate-700 bg-gray-100 dark:bg-slate-800">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={editor.mainImageUrl}
                      alt="Cover"
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <div
                    onClick={() => coverFileInputRef.current?.click()}
                    className="aspect-[21/9] rounded-xl border-2 border-dashed border-gray-300 dark:border-slate-600 flex flex-col items-center justify-center text-xs text-gray-500 dark:text-slate-400 cursor-pointer hover:border-primary"
                  >
                    <PhotoIcon className="h-7 w-7 mb-1 text-gray-400" />
                    <span>Click to upload cover image (PNG, JPG, WebP)</span>
                  </div>
                )}

                <div className="flex items-center gap-1.5">
                  <input
                    type="url"
                    value={imageUrlInput}
                    onChange={(e) => setImageUrlInput(e.target.value)}
                    placeholder="Or paste cover image URL (https://...)"
                    className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={handleImportCoverUrl}
                    disabled={uploadingImage || !imageUrlInput.trim()}
                    className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-gray-300 dark:border-slate-600 hover:bg-gray-100 dark:hover:bg-slate-800 text-gray-700 dark:text-slate-200 disabled:opacity-50"
                  >
                    Import
                  </button>
                </div>
              </div>

              <div className="xl:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-700 shadow-sm p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-slate-300 mb-1">
                      Categories
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {BLOG_CATEGORIES.map((c) => {
                        const active = editor.categories.includes(c.value)
                        return (
                          <button
                            key={c.value}
                            type="button"
                            onClick={() => toggleCategory(c.value)}
                            className={`px-2.5 py-1 text-xs rounded-full font-medium border ${
                              active
                                ? 'bg-primary text-white border-primary'
                                : 'bg-gray-50 dark:bg-slate-800 text-gray-700 dark:text-slate-300 border-gray-300 dark:border-slate-600'
                            }`}
                          >
                            {c.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-gray-700 dark:text-slate-300">
                        Author
                      </label>
                      <button
                        type="button"
                        onClick={() => setNewAuthorOpen((v) => !v)}
                        className="text-[11px] text-primary dark:text-cyan-400 hover:underline"
                      >
                        + Add Author
                      </button>
                    </div>
                    <select
                      value={editor.authorId}
                      onChange={(e) => updateEditor({ authorId: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100"
                    >
                      <option value="">Hexadigitall Team (Default)</option>
                      {authors.map((a) => (
                        <option key={a._id} value={a._id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                    {newAuthorOpen && (
                      <form onSubmit={handleCreateAuthor} className="mt-2 flex items-center gap-1.5">
                        <input
                          type="text"
                          value={newAuthorName}
                          onChange={(e) => setNewAuthorName(e.target.value)}
                          placeholder="Author full name"
                          className="flex-1 px-2 py-1 text-xs rounded border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                        />
                        <button
                          type="submit"
                          disabled={creatingAuthor}
                          className="px-2.5 py-1 text-xs rounded bg-primary text-white"
                        >
                          Save
                        </button>
                      </form>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-slate-300 mb-1">
                      Tags (comma or #hashtag separated)
                    </label>
                    <input
                      type="text"
                      value={editor.tagsText}
                      onChange={(e) => updateEditor({ tagsText: e.target.value })}
                      placeholder="devops, landing-zones, cloud"
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="flex items-end gap-3">
                    <div className="flex-1">
                      <label className="block text-xs font-semibold text-gray-700 dark:text-slate-300 mb-1">
                        Publish Date &amp; Time
                      </label>
                      <input
                        type="datetime-local"
                        value={editor.publishedAtLocal}
                        onChange={(e) => updateEditor({ publishedAtLocal: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100"
                      />
                    </div>
                    <label className="inline-flex items-center gap-1.5 pb-1.5 text-xs font-medium text-gray-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editor.featured}
                        onChange={(e) => updateEditor({ featured: e.target.checked })}
                      />
                      <span>Featured</span>
                    </label>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-gray-700 dark:text-slate-300">
                      Excerpt / Summary
                    </label>
                    <span className="text-[11px] text-gray-400">
                      {editor.excerpt.length}/160 recommended
                    </span>
                  </div>
                  <textarea
                    rows={2}
                    value={editor.excerpt}
                    onChange={(e) => updateEditor({ excerpt: e.target.value })}
                    placeholder="Concise hook shown on /blog cards and social previews..."
                    className="w-full px-3 py-1.5 text-xs sm:text-sm rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => setShowSeoPanel((v) => !v)}
                    className="text-xs font-semibold text-primary dark:text-cyan-400 hover:underline"
                  >
                    {showSeoPanel ? '▾ Hide SEO & Campaign CTA Settings' : '▸ Show SEO & Campaign CTA Settings'}
                  </button>
                  {showSeoPanel && (
                    <div className="mt-2.5 pt-2.5 border-t border-gray-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        value={editor.seoTitle}
                        onChange={(e) => updateEditor({ seoTitle: e.target.value })}
                        placeholder="Custom SEO Title (optional)"
                        className="px-2.5 py-1.5 text-xs rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                      />
                      <input
                        type="url"
                        value={editor.canonicalUrl}
                        onChange={(e) => updateEditor({ canonicalUrl: e.target.value })}
                        placeholder="Canonical URL (optional)"
                        className="px-2.5 py-1.5 text-xs rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                      />
                      <input
                        type="text"
                        value={editor.seoDescription}
                        onChange={(e) => updateEditor({ seoDescription: e.target.value })}
                        placeholder="SEO Meta Description (optional)"
                        className="sm:col-span-2 px-2.5 py-1.5 text-xs rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                      />
                      <input
                        type="text"
                        value={editor.ctaLabel}
                        onChange={(e) => updateEditor({ ctaLabel: e.target.value })}
                        placeholder="Campaign CTA Button Label (e.g., Enroll in Course)"
                        className="px-2.5 py-1.5 text-xs rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                      />
                      <input
                        type="url"
                        value={editor.ctaUrl}
                        onChange={(e) => updateEditor({ ctaUrl: e.target.value })}
                        placeholder="Campaign CTA Destination URL (https://...)"
                        className="px-2.5 py-1.5 text-xs rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Editor + Live Preview Panes */}
            <div
              className={`grid gap-4 ${
                viewMode === 'split' ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'
              }`}
            >
              {viewMode !== 'preview' && (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-700 shadow-sm overflow-hidden flex flex-col">
                  {/* Markdown Formatting Toolbar */}
                  <div className="px-3 py-2 border-b border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/60 flex flex-wrap items-center gap-1">
                    {[
                      { label: 'H2', action: () => insertMarkdownSnippet('\n## ', '', 'Section Heading') },
                      { label: 'H3', action: () => insertMarkdownSnippet('\n### ', '', 'Subheading') },
                      { label: 'Bold', action: () => insertMarkdownSnippet('**', '**', 'bold text') },
                      { label: 'Italic', action: () => insertMarkdownSnippet('*', '*', 'italic text') },
                      { label: 'Quote', action: () => insertMarkdownSnippet('\n> ', '', 'Key takeaway quote') },
                      { label: 'Bullets', action: () => insertMarkdownSnippet('\n- ', '', 'List item') },
                      { label: '1. List', action: () => insertMarkdownSnippet('\n1. ', '', 'Step one') },
                      { label: 'Code', action: () => insertMarkdownSnippet('`', '`', 'code') },
                      {
                        label: 'Code Block',
                        action: () => insertMarkdownSnippet('\n```ts\n', '\n```\n', '// code here'),
                      },
                      {
                        label: 'Link',
                        action: () => insertMarkdownSnippet('[', '](https://hexadigitall.com)', 'anchor text'),
                      },
                      { label: 'HR', action: () => insertMarkdownSnippet('\n---\n', '', '') },
                    ].map((btn) => (
                      <button
                        key={btn.label}
                        type="button"
                        onClick={btn.action}
                        className="px-2 py-1 text-xs font-medium rounded border border-gray-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800"
                      >
                        {btn.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => inlineImageInputRef.current?.click()}
                      disabled={uploadingImage}
                      className="px-2 py-1 text-xs font-medium rounded border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 hover:bg-blue-100"
                    >
                      + Image
                    </button>
                    <input
                      ref={inlineImageInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleInlineImageUpload}
                      className="hidden"
                    />
                  </div>

                  <textarea
                    ref={markdownRef}
                    value={editor.bodyMarkdown}
                    onChange={(e) => updateEditor({ bodyMarkdown: e.target.value })}
                    rows={22}
                    placeholder={`Write your post in Markdown...\n\n## Why This Matters\nStart with concrete outcomes, add code blocks, links, or upload inline visuals above.`}
                    className="w-full flex-1 p-4 font-mono text-sm leading-relaxed bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 placeholder-gray-400 focus:outline-none resize-y min-h-[460px]"
                  />
                </div>
              )}

              {viewMode !== 'write' && (
                <div className="max-h-[680px] overflow-y-auto rounded-2xl">
                  <MarkdownPreview
                    title={editor.title}
                    excerpt={editor.excerpt}
                    markdown={editor.bodyMarkdown}
                    coverImageUrl={editor.mainImageUrl}
                    categories={editor.categories}
                    tags={parsedTags}
                    readTime={readTime}
                  />
                </div>
              )}
            </div>
          </main>
        </div>
      </div>

      <MakawIntegrationModal
        open={showMakawModal}
        onClose={() => setShowMakawModal(false)}
        siteOrigin={siteOrigin}
        makawKeyConfigured={makawKeyConfigured}
      />
    </div>
  )
}

export default function AdminBlogPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-slate-950">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary" />
        </div>
      }
    >
      <AdminBlogCreatorInner />
    </Suspense>
  )
}
