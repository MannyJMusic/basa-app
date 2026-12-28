import { accountLine, type AccountSummary } from '@/lib/account-state'

const NOW = Date.parse('2026-12-28T23:00:00Z')
const base: AccountSummary = { state: 'NOT_SET_UP', lastLogin: null, lastInvitedAt: null, invitations: 0, linkExpiresAt: null }
const invited = { ...base, lastInvitedAt: '2026-12-28T22:59:40Z', invitations: 1 }

describe('accountLine', () => {
  it.each([
    ['never invited', base, 'Not invited'],
    ['invited, link live', { ...invited, linkExpiresAt: '2027-01-04T22:59:40Z' }, 'Invited'],
    ['invited, link expired', { ...invited, linkExpiresAt: '2026-12-20T00:00:00Z' }, 'Invitation expired'],
    ['invited, no link left', invited, 'Invitation expired'],
    ['set up after an invitation', { ...invited, state: 'SET_UP' as const }, 'Set up'],
    ['turned off', { ...base, state: 'TURNED_OFF' as const }, 'Sign-in turned off'],
  ])('%s', (_name, account, text) => {
    expect(accountLine(account, NOW).text).toBe(text)
  })
})
