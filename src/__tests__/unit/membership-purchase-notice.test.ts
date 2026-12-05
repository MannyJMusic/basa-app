/** @jest-environment node */
const notify = jest.fn()
jest.mock('@/lib/purchase-notice', () => ({ notifyOfficeOfPurchase: (...a: unknown[]) => notify(...a) }))
jest.mock('@/lib/basa-emails', () => ({ INVITATION_LINK_DAYS: 7, sendMembershipWelcomeEmail: jest.fn() }))
jest.mock('@sentry/nextjs', () => ({ logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), fmt: String.raw }, captureException: jest.fn(), captureMessage: jest.fn() }))
const stripe = { subscriptions: { retrieve: jest.fn() } }
jest.mock('@/lib/stripe', () => ({ getStripe: () => stripe }))
jest.mock('@/lib/db', () => ({
  prisma: {
    user: { findUnique: jest.fn(), findFirst: jest.fn(), create: jest.fn(), updateMany: jest.fn(), update: jest.fn() },
    member: { updateMany: jest.fn(), create: jest.fn(), update: jest.fn() },
    payment: { findFirst: jest.fn(), create: jest.fn() },
  },
}))

import { prisma as realPrisma } from '@/lib/db'
const prisma = realPrisma as any
import { activateMembershipFromCheckout } from '@/lib/membership-billing'

const session: any = {
  id: 'cs_1', mode: 'subscription', payment_status: 'paid', subscription: 'sub_1', customer: 'cus_1', amount_total: 19900, currency: 'usd', payment_intent: 'pi_1',
  metadata: { type: 'membership', tier: 'MEETING_MEMBER', email: 'New@Biz.co', firstName: 'Nia', lastName: 'Lopez', businessName: 'Biz Co', phone: '210', saleId: 'holiday-2026' },
  customer_details: { email: 'new@biz.co' },
}

beforeEach(() => {
  jest.resetAllMocks()
  stripe.subscriptions.retrieve.mockResolvedValue({ current_period_end: 1796000000 })
  prisma.user.findFirst.mockResolvedValue(null)
  prisma.user.create.mockResolvedValue({ id: 'u1', firstName: 'Nia', lastName: 'Lopez', member: null })
  prisma.user.findUnique.mockResolvedValue({ hashedPassword: 'x', accountStatus: 'ACTIVE' })
  prisma.payment.create.mockResolvedValue({})
})

describe('membership purchase notice', () => {
  it('tells the office once about a new paid membership, with the sale and the regular price', async () => {
    prisma.payment.findFirst.mockResolvedValue(null)
    await activateMembershipFromCheckout(session)
    expect(notify).toHaveBeenCalledTimes(1)
    expect(notify.mock.calls[0][0]).toMatchObject({
      kind: 'membership', name: 'Nia Lopez', businessName: 'Biz Co', email: 'new@biz.co', tierLabel: 'Meeting Member',
      paidCents: 19900, listPriceCents: 35000, saleLabel: 'Holiday Membership Sale', newAccount: true,
    })
  })

  it('says nothing when Stripe redelivers: the payment is already recorded', async () => {
    prisma.payment.findFirst.mockResolvedValue({ id: 'p1' })
    await activateMembershipFromCheckout(session)
    expect(notify).not.toHaveBeenCalled()
  })

  it('says nothing for an unpaid session', async () => {
    await activateMembershipFromCheckout({ ...session, payment_status: 'unpaid' })
    expect(notify).not.toHaveBeenCalled()
  })
})
