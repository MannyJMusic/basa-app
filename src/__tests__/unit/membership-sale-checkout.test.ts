const coupons = { retrieve: jest.fn(), create: jest.fn() }
const sessions = { create: jest.fn() }
const prices = { list: jest.fn(), create: jest.fn() }
const customers = { list: jest.fn(), create: jest.fn() }
jest.mock('@/lib/stripe', () => ({ getStripe: () => ({ coupons, checkout: { sessions }, prices, customers }) }))
jest.mock('@sentry/nextjs', () => ({ logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), fmt: String.raw }, captureException: jest.fn() }))
jest.mock('@/lib/db', () => ({ prisma: {} }))
jest.mock('@/lib/basa-emails', () => ({ INVITATION_LINK_DAYS: 7, sendMembershipWelcomeEmail: jest.fn() }))

import { createMembershipCheckout } from '@/lib/membership-billing'

const applicant = (tier: any) => ({ tier, email: 'a@b.co', firstName: 'A', lastName: 'B', businessName: 'Co', showInDirectory: true, showAddress: false })

beforeEach(() => {
  jest.resetAllMocks()
  prices.list.mockResolvedValue({ data: [{ id: 'price_list' }] })
  customers.list.mockResolvedValue({ data: [{ id: 'cus_1' }] })
  sessions.create.mockResolvedValue({ url: 'https://stripe.test/c' })
  jest.useFakeTimers().setSystemTime(new Date('2026-12-02T15:00:00Z'))
})
afterEach(() => jest.useRealTimers())

describe('sale checkout', () => {
  it('uses the list price plus a once-only coupon for the difference', async () => {
    coupons.retrieve.mockRejectedValue({ code: 'resource_missing' })
    coupons.create.mockResolvedValue({ id: 'holiday-2026-meeting-15100-2026-12-06' })
    await createMembershipCheckout(applicant('MEETING_MEMBER') as any, null)
    expect(coupons.create).toHaveBeenCalledWith(expect.objectContaining({ id: 'holiday-2026-meeting-15100-2026-12-06', amount_off: 15100, currency: 'usd', duration: 'once' }))
    const args = sessions.create.mock.calls[0][0]
    expect(args.line_items).toEqual([{ price: 'price_list', quantity: 1 }])
    expect(args.discounts).toEqual([{ coupon: 'holiday-2026-meeting-15100-2026-12-06' }])
    expect(args.mode).toBe('subscription')
    // Stripe rejects discounts together with allow_promotion_codes (found against real Stripe test mode).
    expect('allow_promotion_codes' in args).toBe(false)
    expect(prices.list).toHaveBeenCalledWith(expect.objectContaining({ lookup_keys: ['basa_meeting_yearly_35000'] }))
  })

  it('reuses an existing coupon', async () => {
    coupons.retrieve.mockResolvedValue({ id: 'holiday-2026-mixer-99100-2026-12-06', valid: true })
    await createMembershipCheckout(applicant('MIXER_MEMBER') as any, null)
    expect(coupons.create).not.toHaveBeenCalled()
    expect(sessions.create.mock.calls[0][0].discounts).toEqual([{ coupon: 'holiday-2026-mixer-99100-2026-12-06' }])
  })

  it('gives no discount to a level that is not on sale', async () => {
    await createMembershipCheckout(applicant('MARKET_MEMBER') as any, null)
    expect(coupons.retrieve).not.toHaveBeenCalled()
    expect(sessions.create.mock.calls[0][0].discounts).toBeUndefined()
    expect(sessions.create.mock.calls[0][0].allow_promotion_codes).toBe(false)
  })

  it('gives no discount after the cutoff, even for a level that was on sale', async () => {
    jest.setSystemTime(new Date('2026-12-06T02:00:01Z'))
    await createMembershipCheckout(applicant('ACTION_MEMBER') as any, null)
    expect(coupons.retrieve).not.toHaveBeenCalled()
    expect(sessions.create.mock.calls[0][0].discounts).toBeUndefined()
  })
})
