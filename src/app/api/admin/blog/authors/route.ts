import { NextRequest, NextResponse } from 'next/server'
import { requireAdminOrMakawKey } from '@/lib/adminAuth'
import { createAuthor, listAuthors } from '@/lib/blog-service'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const auth = await requireAdminOrMakawKey(request)
  if (!auth.ok) return auth.response

  try {
    const authors = await listAuthors()
    return NextResponse.json({ success: true, authors })
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Failed to list authors' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAdminOrMakawKey(request)
  if (!auth.ok) return auth.response

  try {
    const body = await request.json()
    const author = await createAuthor({
      name: String(body?.name || ''),
      biography: body?.biography ? String(body.biography) : undefined,
    })
    return NextResponse.json({ success: true, author }, { status: 201 })
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Failed to create author' },
      { status: 400 }
    )
  }
}
