import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { client } from '@/sanity/client'

export type AdminAuthSuccess = {
  ok: true
  via?: 'session' | 'api_key'
  user: {
    id?: string
    username: string
    role: string
  }
}

export type AdminAuthFailure = {
  ok: false
  response: NextResponse
}

type AuthResult = AdminAuthSuccess | AdminAuthFailure

type DecodedToken = {
  userId?: string
  username?: string
  role?: string
  timestamp?: number
}

function unauthorized(message = 'Unauthorized'): AdminAuthFailure {
  return {
    ok: false,
    response: NextResponse.json(
      { success: false, message },
      { status: 401 }
    ),
  }
}

function forbidden(message = 'Forbidden'): AdminAuthFailure {
  return {
    ok: false,
    response: NextResponse.json(
      { success: false, message },
      { status: 403 }
    ),
  }
}

function extractSessionToken(request: NextRequest): string | null {
  const authHeader = request.headers.get('authorization')
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.substring(7).trim()
  }
  const cookieVal = request.cookies.get('admin_token')?.value
  if (cookieVal) {
    try {
      return cookieVal.includes('%') ? decodeURIComponent(cookieVal) : cookieVal
    } catch {
      return cookieVal
    }
  }
  return null
}

function constantTimeMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8')
  const b = Buffer.from(expected, 'utf8')
  if (a.length === 0 || a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

export async function requireAdmin(request: NextRequest): Promise<AuthResult> {
  const token = extractSessionToken(request)
  if (!token) {
    return unauthorized()
  }

  let decoded: DecodedToken

  try {
    decoded = JSON.parse(Buffer.from(token, 'base64').toString())
  } catch {
    return unauthorized('Invalid token')
  }

  if (!decoded.timestamp) {
    return unauthorized('Invalid session')
  }

  const hoursSinceLogin = (Date.now() - decoded.timestamp) / (1000 * 60 * 60)
  if (hoursSinceLogin >= 24) {
    return unauthorized('Session expired')
  }

  if (decoded.userId) {
    const user = await client.fetch(
      '*[_type == "user" && _id == $id][0]{ _id, username, role, status }',
      { id: decoded.userId }
    )

    if (!user || user.status === 'suspended') {
      return unauthorized('User not found')
    }

    if (user.role !== 'admin') {
      return forbidden()
    }

    return {
      ok: true,
      via: 'session',
      user: {
        id: user._id as string,
        username: user.username as string,
        role: user.role as string,
      },
    }
  }

  if (decoded.role === 'admin') {
    return {
      ok: true,
      via: 'session',
      user: {
        username: decoded.username || 'admin',
        role: 'admin',
      },
    }
  }

  return forbidden()
}

export async function requireAdminOrMakawKey(request: NextRequest): Promise<AuthResult> {
  const expectedKey = (process.env.MAKAW_BLOG_API_KEY || process.env.SANITY_REVALIDATE_SECRET || '').trim()
  const headerKey = request.headers.get('x-makaw-api-key')?.trim() || ''
  const authHeader = request.headers.get('authorization') || ''
  const bearerKey = authHeader.startsWith('Bearer ') ? authHeader.substring(7).trim() : ''

  if (expectedKey && ((headerKey && constantTimeMatch(headerKey, expectedKey)) || (bearerKey && constantTimeMatch(bearerKey, expectedKey)))) {
    return {
      ok: true,
      via: 'api_key',
      user: {
        username: 'makaw-integration',
        role: 'admin',
      },
    }
  }

  return requireAdmin(request)
}
