import { randomBytes } from 'crypto'
import * as Sentry from '@sentry/nextjs'
import type { AccountStatus } from '@prisma/client'
import { prisma } from '@/lib/db'
import { SITE_URL } from '@/lib/site-url'
import { sendPasswordResetEmail } from '@/lib/basa-emails'
import { isUnclaimedLegacyAccount } from '@/lib/account-claim'
import { INVITATION_ACTION, sendInvitations } from '@/lib/member-invitations'
import type { AccountDetail, AccountState, AccountSummary } from '@/lib/account-state'

/**
 * A member's sign-in, managed from their record in /admin/members: whether the
 * account is set up, what was emailed and when, and one Send button that sends the
 * right link. An account that never had a password gets an invitation; one that is
 * set up gets a password reset.
 */
export const STAFF_RESET_ACTION = 'PASSWORD_RESET_SENT'
/** Longer than a self-service reset (1 hour): the member is not waiting at their inbox for it. */
export const STAFF_RESET_LINK_HOURS = 24
const HISTORY_LIMIT = 20

const HISTORY_TEXT: Record<string, string> = {
  [INVITATION_ACTION]: 'Invitation emailed',
  [STAFF_RESET_ACTION]: 'Password reset link emailed',
  ACCOUNT_CLAIM_REQUESTED: 'Member asked for a setup link',
  ACCOUNT_CLAIMED: 'Member set a password; account is ready',
  PASSWORD_RESET_REQUESTED: 'Member asked for a password reset',
  PASSWORD_RESET_COMPLETED: 'Member set a new password',
}
const STAFF_ACTIONS = [INVITATION_ACTION, STAFF_RESET_ACTION]

const accountSelect = {
  id: true, email: true, hashedPassword: true, accountStatus: true, isActive: true,
  lastLogin: true, resetToken: true, resetTokenExpiry: true,
} as const

interface AccountRow {
  hashedPassword: string | null
  accountStatus: AccountStatus
  isActive: boolean
}

/** Mirrors the sign-in check in src/lib/auth.ts. */
export function accountStateOf(user: AccountRow): AccountState {
  if (isUnclaimedLegacyAccount(user)) return 'NOT_SET_UP'
  if (!user.isActive || user.accountStatus === 'INACTIVE' || user.accountStatus === 'SUSPENDED') return 'TURNED_OFF'
  return 'SET_UP'
}

/** Account summaries for a page of members, keyed by user id. Never includes the hash or the token. */
export async function accountSummaries(userIds: string[]): Promise<Map<string, AccountSummary>> {
  if (!userIds.length) return new Map()
  const [users, invited] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: userIds } }, select: accountSelect }),
    prisma.auditLog.groupBy({
      by: ['entityId'],
      where: { action: INVITATION_ACTION, entityType: 'USER', entityId: { in: userIds } },
      _max: { timestamp: true },
      _count: { _all: true },
    }),
  ])
  const byUser = new Map(invited.map(i => [i.entityId, i]))
  return new Map(users.map(u => [u.id, {
    state: accountStateOf(u),
    lastLogin: u.lastLogin?.toISOString() ?? null,
    lastInvitedAt: byUser.get(u.id)?._max.timestamp?.toISOString() ?? null,
    invitations: byUser.get(u.id)?._count._all ?? 0,
    linkExpiresAt: u.resetToken ? u.resetTokenExpiry?.toISOString() ?? null : null,
  }]))
}

/** Everything the record's account panel shows, or null when there is no such member. */
export async function memberAccount(memberId: string): Promise<AccountDetail | null> {
  const member = await prisma.member.findUnique({
    where: { id: memberId },
    select: { membershipStatus: true, userId: true, user: { select: { email: true } } },
  })
  if (!member) return null
  const [summaries, entries] = await Promise.all([
    accountSummaries([member.userId]),
    prisma.auditLog.findMany({
      where: { entityType: 'USER', entityId: member.userId, action: { in: Object.keys(HISTORY_TEXT) } },
      select: { id: true, action: true, timestamp: true, newValues: true, user: { select: { firstName: true, lastName: true, email: true } } },
      orderBy: { timestamp: 'desc' },
      take: HISTORY_LIMIT,
    }),
  ])
  const summary = summaries.get(member.userId)!

  let sends: AccountDetail['sends'] = null
  let blocked: string | null = null
  if (!member.user.email) blocked = 'There is no email address on this record.'
  else if (summary.state === 'SET_UP') sends = 'reset'
  else if (summary.state === 'TURNED_OFF') blocked = 'Sign-in is turned off for this account, so a link would not let them in.'
  else if (member.membershipStatus === 'ACTIVE') sends = 'invitation'
  else blocked = 'Invitations go to active members. Set the membership status to Active first.'

  return {
    ...summary,
    email: member.user.email,
    sends,
    blocked,
    history: entries.map(e => {
      const byStaff = STAFF_ACTIONS.includes(e.action)
      const to = (e.newValues as { email?: unknown } | null)?.email
      return {
        id: e.id,
        at: e.timestamp.toISOString(),
        text: HISTORY_TEXT[e.action] + (byStaff && typeof to === 'string' ? ` to ${to}` : ''),
        by: byStaff && e.user ? [e.user.firstName, e.user.lastName].filter(Boolean).join(' ') || e.user.email : null,
      }
    }),
  }
}

export type AccountLinkResult =
  | { ok: true; sent: 'invitation' | 'reset'; email: string }
  | { ok: false; status: 404 | 409 | 502; error: string }

/** Email the member the link their account needs. The account's own state decides which. */
export async function sendAccountLink(memberId: string, adminUserId: string): Promise<AccountLinkResult> {
  const account = await memberAccount(memberId)
  if (!account) return { ok: false, status: 404, error: 'Member not found' }
  if (!account.sends || !account.email) return { ok: false, status: 409, error: account.blocked ?? 'Nothing can be sent to this account' }

  const { user } = await prisma.member.findUniqueOrThrow({
    where: { id: memberId },
    select: { user: { select: { id: true, firstName: true } } },
  })
  const notSent = `The email to ${account.email} could not be sent. Try again in a few minutes.`

  if (account.sends === 'invitation') {
    const [result] = await sendInvitations([user.id], adminUserId)
    if (result.status === 'sent') return { ok: true, sent: 'invitation', email: result.email }
    return result.status === 'failed'
      ? { ok: false, status: 502, error: notSent }
      : { ok: false, status: 409, error: result.reason }
  }

  const token = randomBytes(32).toString('hex')
  const expiresAt = new Date(Date.now() + STAFF_RESET_LINK_HOURS * 60 * 60 * 1000)
  await prisma.user.update({ where: { id: user.id }, data: { resetToken: token, resetTokenExpiry: expiresAt } })
  const url = `${SITE_URL}/auth/reset-password?token=${token}&email=${encodeURIComponent(account.email)}`
  const delivery = await sendPasswordResetEmail(account.email, user.firstName || 'there', url, { expiresAt })
  if (!delivery.success) {
    Sentry.captureMessage('Staff password reset email could not be sent', { level: 'error', extra: { userId: user.id, error: delivery.error } })
    return { ok: false, status: 502, error: notSent }
  }
  await prisma.auditLog.create({
    data: {
      userId: adminUserId,
      action: STAFF_RESET_ACTION,
      entityType: 'USER',
      entityId: user.id,
      newValues: { email: account.email, linkHours: STAFF_RESET_LINK_HOURS },
    },
  })
  return { ok: true, sent: 'reset', email: account.email }
}
