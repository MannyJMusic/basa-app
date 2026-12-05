import * as Sentry from '@sentry/nextjs'
import { sendPurchaseNoticeEmail, type PurchaseNotice } from '@/lib/basa-emails'
import { digestRecipients } from '@/lib/office-digest'

/**
 * The office is emailed once for every purchase on the website (owner request,
 * 2026-12-04): a membership bought through Checkout, or an event registration the
 * moment its payment is confirmed. The daily digest stays as the roll-up.
 *
 * Recipients: PURCHASE_NOTICE_TO (comma separated), else wherever the daily digest
 * goes, so one setting moves both.
 */
export function purchaseNoticeRecipients(raw = process.env.PURCHASE_NOTICE_TO): string[] {
  const list = (raw ?? '').split(/[,;\s]+/).map(s => s.trim()).filter(Boolean)
  return list.length ? list : digestRecipients()
}

/**
 * Never throws and never blocks the payment webhook: the purchase is already
 * recorded, and a lost notice is not worth failing a Stripe delivery for.
 */
export async function notifyOfficeOfPurchase(notice: PurchaseNotice): Promise<void> {
  try {
    await sendPurchaseNoticeEmail(purchaseNoticeRecipients(), notice)
  } catch (error) {
    Sentry.captureException(error, { extra: { kind: notice.kind } })
  }
}
