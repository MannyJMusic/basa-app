/** @jest-environment node */
// The Mailgun client is ESM-only and cannot load under jest's CJS transform; the templates are pure.
jest.mock('mailgun.js', () => jest.fn())
jest.mock('form-data', () => jest.fn())
const sent = jest.fn()
jest.mock('@sentry/nextjs', () => ({ captureException: jest.fn(), logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), fmt: String.raw } }))
jest.mock('@/lib/office-digest', () => ({ digestRecipients: () => ['jen@businessassociationsa.com'] }))
jest.mock('@/lib/basa-emails', () => ({ ...jest.requireActual('@/lib/basa-emails'), sendPurchaseNoticeEmail: (...a: unknown[]) => sent(...a) }))

import * as Sentry from '@sentry/nextjs'
import { generatePurchaseNoticeEmailHtml, generatePurchaseSummaryEmailHtml, purchaseNoticeSubject, type PurchaseNotice } from '@/lib/basa-emails'
import { notifyOfficeOfPurchase, purchaseNoticeRecipients } from '@/lib/purchase-notice'

const membership: PurchaseNotice = {
  kind: 'membership', name: 'Lupe Sanchez', businessName: 'LIME <Painting>', email: 'l@lime.co', phone: '210-555-0100',
  tierLabel: 'Mixer', paidCents: 99900, listPriceCents: 199000, saleLabel: 'Holiday Membership Sale',
  renewalDate: new Date('2027-12-04T20:00:00Z'), newAccount: true,
}
const event: PurchaseNotice = {
  kind: 'event', eventTitle: 'Networking Holiday Celebration', eventStart: new Date('2026-12-10T00:00:00Z'), name: 'Ashlynn Morales',
  company: 'Sideliners Grill', email: 'a@sl.co', phone: null, tickets: [{ label: 'Member ticket', quantity: 2, cents: 6000 }], totalCents: 6000, attendees: ['Ashlynn Morales', 'Guest'],
}

describe('purchase notice email', () => {
  it('subjects say who or what, and how much', () => {
    expect(purchaseNoticeSubject(membership)).toBe('New membership: LIME <Painting>, Mixer ($999.00)')
    expect(purchaseNoticeSubject(event)).toBe('New registration: Networking Holiday Celebration, 2 tickets ($60.00)')
  })

  it('a sale membership shows what was paid, the regular price and the renewal price; text is escaped', () => {
    const html = generatePurchaseNoticeEmailHtml(membership)
    expect(html).toContain('$999.00')
    expect(html).toContain('Holiday Membership Sale')
    expect(html).toContain('regular price $1990.00')
    expect(html).toContain('at $1990.00')
    expect(html).toContain('LIME &lt;Painting&gt;')
    expect(html).not.toContain('LIME <Painting>')
    expect(html).toContain('new account')
  })

  it('an event notice lists buyer, tickets, total and attendees', () => {
    const html = generatePurchaseNoticeEmailHtml(event)
    expect(html).toContain('Sideliners Grill')
    expect(html).toContain('2 × Member ticket')
    expect(html).toContain('$60.00')
    expect(html).toContain('Ashlynn Morales, Guest')
  })

  it('the one-off summary counts and totals the week, and says none when there is none', () => {
    const base = { since: new Date('2026-11-27T00:00:00Z'), until: new Date('2026-12-04T22:00:00Z') }
    const some = generatePurchaseSummaryEmailHtml({ ...base, memberships: [{ at: base.until, who: 'LIME', tierLabel: 'Mixer', paidCents: 99900, sale: true }], registrations: [] })
    expect(some).toContain('Memberships bought online: 1')
    expect(some).toContain('Event registrations: 0')
    expect(some).toContain('None.')
  })
})

describe('recipients and delivery', () => {
  beforeEach(() => { sent.mockReset(); (Sentry.captureException as jest.Mock).mockReset() })

  it('uses PURCHASE_NOTICE_TO, else the digest recipients', () => {
    expect(purchaseNoticeRecipients('a@x.co; b@x.co')).toEqual(['a@x.co', 'b@x.co'])
    expect(purchaseNoticeRecipients('')).toEqual(['jen@businessassociationsa.com'])
  })

  it('never throws when the email fails, and reports it', async () => {
    sent.mockRejectedValue(new Error('mailgun down'))
    await expect(notifyOfficeOfPurchase(event)).resolves.toBeUndefined()
    expect(Sentry.captureException).toHaveBeenCalled()
  })
})
