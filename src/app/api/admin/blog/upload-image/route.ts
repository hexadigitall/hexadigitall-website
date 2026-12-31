import { NextRequest, NextResponse } from 'next/server'
import { requireAdminOrMakawKey } from '@/lib/adminAuth'
import { uploadBlogImageFromBuffer, uploadBlogImageFromUrl } from '@/lib/blog-service'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const auth = await requireAdminOrMakawKey(request)
  if (!auth.ok) return auth.response

  try {
    const contentType = request.headers.get('content-type') || ''

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData()
      const file = formData.get('file')
      if (!(file instanceof File)) {
        return NextResponse.json({ success: false, error: 'Missing file upload' }, { status: 400 })
      }
      const buffer = Buffer.from(await file.arrayBuffer())
      const uploaded = await uploadBlogImageFromBuffer(
        buffer,
        file.name || 'blog-image.png',
        file.type || 'image/png'
      )
      return NextResponse.json({ success: true, ...uploaded })
    }

    const body = await request.json()
    if (body?.base64) {
      const raw = String(body.base64)
      const dataUrlMatch = raw.match(/^data:(image\/[A-Za-z0-9.+-]+);base64,(.+)$/)
      const mime = dataUrlMatch ? dataUrlMatch[1] : String(body.contentType || 'image/png')
      const b64 = dataUrlMatch ? dataUrlMatch[2] : raw
      const buffer = Buffer.from(b64, 'base64')
      const uploaded = await uploadBlogImageFromBuffer(
        buffer,
        String(body.filename || 'makaw-cover.png'),
        mime
      )
      return NextResponse.json({ success: true, ...uploaded })
    }

    if (body?.imageUrl) {
      const uploaded = await uploadBlogImageFromUrl(String(body.imageUrl))
      return NextResponse.json({ success: true, ...uploaded })
    }

    return NextResponse.json(
      { success: false, error: 'Provide multipart file, base64 image, or imageUrl' },
      { status: 400 }
    )
  } catch (error) {
    console.error('Admin blog image upload error:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Image upload failed' },
      { status: 400 }
    )
  }
}
