let testPrisma: any = null
jest.mock('@/lib/db', () => ({ get prisma() { return testPrisma }, get db() { return testPrisma } }))
const mockIntent = jest.fn()
jest.mock('@/lib/stripe', () => ({ stripe: { paymentIntents: { create: (...a: unknown[]) => mockIntent(...a) } } }))
const mockTicketEmail = jest.fn()
jest.mock('@/lib/basa-emails', () => ({ sendEventTicketEmail: (...a: unknown[]) => mockTicketEmail(...a) }))
const mockOffice = jest.fn()
jest.mock('@/lib/purchase-notice', () => ({ notifyOfficeOfPurchase: (...a: unknown[]) => mockOffice(...a) }))
jest.mock('@/lib/rate-limit', () => ({ hitRateLimit: () => false, clientIp: () => 'test' }))
let mockSession: any = null
jest.mock('@/lib/auth', () => ({ auth: async () => mockSession }))

import { withEmptyTestDatabase } from './helpers/test-utils'
import { POST } from '@/app/api/payments/events/route'

/** Free tickets skip Stripe, which refuses a $0 charge; a members-only one is refused to everyone else. */
describe('Free event tickets', () => {
  beforeEach(() => {
    mockSession = null
    mockIntent.mockReset().mockResolvedValue({ id: 'pi_1', client_secret: 'secret' })
    mockTicketEmail.mockReset().mockResolvedValue(undefined)
    mockOffice.mockReset().mockResolvedValue(undefined)
  })

  async function setup(prisma: any, price = 0) {
    testPrisma = prisma
    const event = await prisma.event.create({
      data: {
        title: 'Members Mixer', slug: `mixer-${Math.random()}`, description: 'x', location: 'Somewhere', category: 'Mixer', type: 'NETWORKING', status: 'PUBLISHED',
        startDate: new Date(Date.now() + 864e5), endDate: new Date(Date.now() + 9e7),
      },
    })
    const tier = await prisma.ticketTier.create({ data: { eventId: event.id, name: 'BASA Member', price, audience: 'MEMBER' } })
    const as = async (membershipStatus: string) => {
      const u = await prisma.user.create({ data: { email: `${Math.random()}@test.test`, role: 'MEMBER' } })
      const m = await prisma.member.create({ data: { userId: u.id, membershipStatus } })
      mockSession = { user: { id: u.id, role: 'MEMBER' } }
      return m
    }
    const register = (extra: object = {}) =>
      POST({ json: async () => ({ eventId: event.id, items: [{ ticketTierId: tier.id, quantity: 1 }], buyer: { name: 'Pat Doe', email: 'pat@test.test' }, ...extra }) } as any)
    return { event, as, register }
  }

  it('confirms a member at once, without Stripe, and sends the ticket', withEmptyTestDatabase(async ({ database: { prisma } }: any) => {
    const { event, as, register } = await setup(prisma)
    const member = await as('ACTIVE')
    const res = await register()
    const body = await res.json()
    expect(res.status).toBe(200)
    const reg = await prisma.eventRegistration.findFirst({ where: { eventId: event.id }, include: { items: true } })
    expect(reg).toMatchObject({ status: 'CONFIRMED', memberId: member.id, paymentIntentId: null, ticketCount: 1 })
    expect(reg.items).toHaveLength(1)
    expect(body.ticketPath).toBe(`/tickets/${reg.ticketToken}`)
    expect(mockIntent).not.toHaveBeenCalled()
    expect(mockTicketEmail).toHaveBeenCalledTimes(1)
    expect(mockOffice).toHaveBeenCalledWith(expect.objectContaining({ totalCents: 0 }))

    const again = await register()
    expect(again.status).toBe(409)
    expect(await prisma.eventRegistration.count()).toBe(1)
    expect(mockTicketEmail).toHaveBeenCalledTimes(1)
  }))

  it('refuses guests and lapsed members, even when they ask to be verified', withEmptyTestDatabase(async ({ database: { prisma } }: any) => {
    const { as, register } = await setup(prisma)
    expect((await register()).status).toBe(409)
    expect((await register({ memberRateRequest: true })).status).toBe(409)
    await as('EXPIRED')
    expect((await register()).status).toBe(409)
    expect(await prisma.eventRegistration.count()).toBe(0)
    expect(mockTicketEmail).not.toHaveBeenCalled()
  }))

  it('still sends a priced ticket through Stripe, unconfirmed', withEmptyTestDatabase(async ({ database: { prisma } }: any) => {
    const { as, register } = await setup(prisma, 25)
    await as('ACTIVE')
    const body = await (await register()).json()
    expect(body.clientSecret).toBe('secret')
    expect(body.ticketPath).toBeUndefined()
    expect(mockIntent).toHaveBeenCalledWith(expect.objectContaining({ amount: 2500 }), expect.anything())
    expect(await prisma.eventRegistration.findFirst()).toMatchObject({ status: 'PENDING' })
    expect(mockTicketEmail).not.toHaveBeenCalled()
  }))
})
