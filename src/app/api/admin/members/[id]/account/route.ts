import { NextRequest, NextResponse } from 'next/server'
import * as Sentry from '@sentry/nextjs'
import { requireAdmin, isResponse } from '@/lib/api-auth'
import { memberAccount, sendAccountLink } from '@/lib/member-account'

type Context = { params: Promise<{ id: string }> }

/** GET: the member's sign-in state and what has been emailed about it. `id` is the member id. */
export async function GET(_request: NextRequest, { params }: Context) {
  const session = await requireAdmin()
  if (isResponse(session)) return session
  const account = await memberAccount((await params).id)
  return account ? NextResponse.json(account) : NextResponse.json({ error: 'Member not found' }, { status: 404 })
}

/** POST: email the link this account needs (invitation or password reset). Returns what went out and the new state. */
export async function POST(_request: NextRequest, { params }: Context) {
  const session = await requireAdmin()
  if (isResponse(session)) return session
  const { id } = await params
  return Sentry.startSpan({ op: 'http.server', name: 'POST /api/admin/members/[id]/account' }, async span => {
    const result = await sendAccountLink(id, session.user.id)
    span.setAttribute('account.link', result.ok ? result.sent : 'not_sent')
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
    return NextResponse.json({ sent: result.sent, email: result.email, account: await memberAccount(id) })
  })
}
