import { HOLIDAY_SALE, saleOfferFor, activeOffersBySlug, saleEndsText } from '@/lib/membership-sale'
import { MEMBERSHIP_TIERS } from '@/lib/membership-tiers'

const during = new Date('2026-12-02T15:00:00Z')

describe('Holiday Membership Sale', () => {
  it('discounts exactly the three levels on the flyer', () => {
    expect(saleOfferFor('MEETING_MEMBER', during)).toMatchObject({ salePriceCents: 19900, listPriceCents: 35000 })
    expect(saleOfferFor('ACTION_MEMBER', during)).toMatchObject({ salePriceCents: 79900, listPriceCents: 95000 })
    expect(saleOfferFor('MIXER_MEMBER', during)).toMatchObject({ salePriceCents: 99900, listPriceCents: 199000 })
    expect(saleOfferFor('MARKET_MEMBER', during)).toBeNull()
    expect(saleOfferFor('SPONSORSHIP_MEMBER', during)).toBeNull()
  })

  it('keeps regular prices untouched (renewal is at list)', () => {
    expect(MEMBERSHIP_TIERS.MEETING_MEMBER.priceCents).toBe(35000)
    expect(MEMBERSHIP_TIERS.ACTION_MEMBER.priceCents).toBe(95000)
    expect(MEMBERSHIP_TIERS.MIXER_MEMBER.priceCents).toBe(199000)
  })

  it('ends at 8:00 pm Central on Saturday, December 5, 2026', () => {
    expect(saleOfferFor('MEETING_MEMBER', new Date('2026-12-06T01:59:59Z'))).not.toBeNull() // 7:59:59 pm CST
    expect(saleOfferFor('MEETING_MEMBER', new Date('2026-12-06T02:00:00Z'))).toBeNull() // 8:00:00 pm CST
    expect(Object.keys(activeOffersBySlug(new Date('2026-12-07T00:00:00Z')))).toHaveLength(0)
    expect(saleEndsText()).toMatch(/Saturday, December 5.*8\s?PM/)
    expect(HOLIDAY_SALE.endsAt.toISOString()).toBe('2026-12-06T02:00:00.000Z')
  })

  it('lists active offers by slug', () => {
    expect(Object.keys(activeOffersBySlug(during)).sort()).toEqual(['action', 'meeting', 'mixer'])
  })
})
