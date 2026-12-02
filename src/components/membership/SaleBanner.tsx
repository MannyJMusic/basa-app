import Link from "next/link"
import { MEMBERSHIP_SALES_ENABLED } from "@/lib/feature-flags"
import { HOLIDAY_SALE, saleIsActive, saleEndsText, activeOffersBySlug } from "@/lib/membership-sale"
import { MEMBERSHIP_TIERS, formatTierPrice } from "@/lib/membership-tiers"

/** Holiday sale banner. Renders nothing when no sale is running. Server component. */
export default function SaleBanner({ showJoinLink = true }: { showJoinLink?: boolean }) {
  // A sale needs online purchase; with sales off there is nothing to buy.
  if (!MEMBERSHIP_SALES_ENABLED || !saleIsActive()) return null
  const offers = activeOffersBySlug()
  const items = Object.entries(offers).map(([slug, o]) => {
    const name = Object.values(MEMBERSHIP_TIERS).find((t) => t.slug === slug)?.name ?? slug
    return `${name} ${formatTierPrice(o.salePriceCents)}`
  })
  return (
    <div role="region" aria-label={HOLIDAY_SALE.label} className="bg-red-700 text-white">
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-1 px-4 py-3 text-center sm:flex-row sm:justify-center sm:gap-4">
        <p className="text-sm sm:text-base">
          <strong className="font-bold">{HOLIDAY_SALE.label}:</strong> {items.join(" · ")} for your first year. Ends {saleEndsText()}.
        </p>
        {showJoinLink && (
          <Link href="/membership/join" className="shrink-0 rounded-md bg-amber-400 px-4 py-1.5 text-sm font-semibold text-red-900 hover:bg-amber-300">
            Join now
          </Link>
        )}
      </div>
    </div>
  )
}
