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

  it('runs through the end of Monday, January 4, 2027, Central', () => {
    expect(saleOfferFor('MEETING_MEMBER', new Date('2027-01-05T05:59:59Z'))).not.toBeNull() // 11:59:59 pm CST
    expect(saleOfferFor('MEETING_MEMBER', new Date('2027-01-05T06:00:00Z'))).toBeNull() // midnight CST
    expect(Object.keys(activeOffersBySlug(new Date('2027-01-06T00:00:00Z')))).toHaveLength(0)
    expect(saleEndsText()).toMatch(/^Monday, January 4 at 11:59\s?PM CST$/)
    expect(HOLIDAY_SALE.endsAt.toISOString()).toBe('2027-01-05T06:00:00.000Z')
  })

  it('lists active offers by slug', () => {
    expect(Object.keys(activeOffersBySlug(during)).sort()).toEqual(['action', 'meeting', 'mixer'])
  })
})
