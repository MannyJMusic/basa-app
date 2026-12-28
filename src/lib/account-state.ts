/**
 * What staff see about a member's sign-in, and how it is worded. No database or
 * server imports, so the admin pages and the API share it.
 */
export type AccountState = 'SET_UP' | 'NOT_SET_UP' | 'TURNED_OFF'

export interface AccountSummary {
  state: AccountState
  lastLogin: string | null
  /** When staff last emailed an invitation; null if never. */
  lastInvitedAt: string | null
  invitations: number
  /** When the setup or reset link now outstanding stops working; null if there is none. */
  linkExpiresAt: string | null
}

/** The account as the member's record shows it: the summary, what can be sent, and what happened. */
export interface AccountDetail extends AccountSummary {
  email: string | null
  /** Which email the Send button sends, or null when nothing can be sent (see `blocked`). */
  sends: 'invitation' | 'reset' | null
  blocked: string | null
  history: Array<{ id: string; at: string; text: string; by: string | null }>
}

const CENTRAL = 'America/Chicago'

export const shortDay = (iso: string) =>
  new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: CENTRAL }).format(new Date(iso))

export const dayAndTime = (iso: string) =>
  `${new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: CENTRAL }).format(new Date(iso))} Central`

/** One line for a list row, with the tone to show it in. */
export function accountLine(a: AccountSummary, now = Date.now()): { text: string; detail: string | null; tone: 'good' | 'waiting' | 'attention' | 'muted' } {
  if (a.state === 'SET_UP') return { text: 'Set up', detail: a.lastLogin ? `Last sign-in ${shortDay(a.lastLogin)}` : 'Has not signed in yet', tone: 'good' }
  if (a.state === 'TURNED_OFF') return { text: 'Sign-in turned off', detail: null, tone: 'muted' }
  if (!a.lastInvitedAt) return { text: 'Not invited', detail: null, tone: 'muted' }
  const live = a.linkExpiresAt !== null && new Date(a.linkExpiresAt).getTime() > now
  return live
    ? { text: 'Invited', detail: `Sent ${shortDay(a.lastInvitedAt)}`, tone: 'waiting' }
    : { text: 'Invitation expired', detail: `Sent ${shortDay(a.lastInvitedAt)}`, tone: 'attention' }
}
