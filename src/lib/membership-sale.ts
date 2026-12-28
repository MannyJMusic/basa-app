import type { MembershipTier } from "@prisma/client"
import { MEMBERSHIP_TIERS } from "@/lib/membership-tiers"

/**
 * The Holiday Membership Sale (owner, 2026-12-01; flyer "2026 Flyer - Membership
 * Sale"): a one-time first-year price on three levels. It first ran through Saturday,
 * December 5, 2026 at 8:00 pm Central, and the owner brought it back on December 28
 * through the end of Monday, January 4, 2027 (midnight CST, UTC-6, so 06:00 UTC on January 5).
 *
 * It is a one-time offer: checkout charges the sale price for the first year only,
 * and the subscription then renews at the regular price (membership-billing.ts
 * applies the difference as a once-only Stripe coupon). Prices in
 * membership-tiers.ts stay the regular prices.
 *
 * To run another sale, change this file; the cutoff needs no deploy at the end.
 */
export const HOLIDAY_SALE = {
  /** Stable key, used in Stripe coupon ids and metadata. */
  id: "holiday-2026",
  label: "Holiday Membership Sale",
  endsAt: new Date("2027-01-05T06:00:00Z"),
  /** Sale price in cents, by level. Levels not listed are not on sale. */
  salePriceCents: {
    MEETING_MEMBER: 19900,
    ACTION_MEMBER: 79900,
    MIXER_MEMBER: 99900,
  } as Partial<Record<MembershipTier, number>>,
} as const

export interface SaleOffer {
  saleId: string
  label: string
  tier: MembershipTier
  /** What the first year costs. */
  salePriceCents: number
  /** The regular price, which the membership renews at. */
  listPriceCents: number
  endsAt: Date
}

/** The offer on a level right now, or null when it is not on sale or the sale is over. */
export function saleOfferFor(tier: MembershipTier, now: Date = new Date()): SaleOffer | null {
  if (now.getTime() >= HOLIDAY_SALE.endsAt.getTime()) return null
  const salePriceCents = HOLIDAY_SALE.salePriceCents[tier]
  const listPriceCents = MEMBERSHIP_TIERS[tier].priceCents
  if (salePriceCents == null || salePriceCents >= listPriceCents) return null
  return { saleId: HOLIDAY_SALE.id, label: HOLIDAY_SALE.label, tier, salePriceCents, listPriceCents, endsAt: HOLIDAY_SALE.endsAt }
}

/** Active offers keyed by level slug (serialisable, for client components). */
export function activeOffersBySlug(now: Date = new Date()): Record<string, { salePriceCents: number; listPriceCents: number }> {
  const out: Record<string, { salePriceCents: number; listPriceCents: number }> = {}
  for (const tier of Object.keys(MEMBERSHIP_TIERS) as MembershipTier[]) {
    const offer = saleOfferFor(tier, now)
    if (offer) out[MEMBERSHIP_TIERS[tier].slug] = { salePriceCents: offer.salePriceCents, listPriceCents: offer.listPriceCents }
  }
  return out
}

const endFmt = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Chicago", timeZoneName: "short" })

/** The last minute of the sale, "Monday, January 4 at 11:59 PM CST": a midnight cutoff would otherwise read as the next day. */
export function saleEndsText(): string {
  return endFmt.format(new Date(HOLIDAY_SALE.endsAt.getTime() - 60_000))
}

/** Whether any level is on sale right now. */
export function saleIsActive(now: Date = new Date()): boolean {
  return Object.keys(activeOffersBySlug(now)).length > 0
}
