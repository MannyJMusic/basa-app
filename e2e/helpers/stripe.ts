import type { APIRequestContext, Frame, Page } from '@playwright/test'
import Stripe from 'stripe'
import { assertStripeTestMode } from './env'

// Same pin as src/lib/stripe.ts (STRIPE_API_VERSION); see the note there.
const API_VERSION = '2023-10-16' as unknown as Stripe.LatestApiVersion

/** Stripe's documented test cards. */
export const CARDS = {
  ok: '4242424242424242',
  declined: '4000000000000002',
}

/**
 * Fill Stripe's PaymentElement. It lives in its own iframe; the fields are found
 * by the placeholders Stripe renders. Some Elements configurations also ask for a
 * postal code, so that is filled only when it is present.
 */
export async function fillStripeCard(page: Page, number = CARDS.ok): Promise<void> {
  const frame = page.frameLocator('iframe[title="Secure payment input frame"]').first()
  const cardNumber = frame.getByPlaceholder('1234 1234 1234 1234')
  await cardNumber.waitFor({ state: 'visible', timeout: 30_000 })
  await cardNumber.fill(number)
  await frame.getByPlaceholder('MM / YY').fill('12 / 34')
  await frame.getByPlaceholder('CVC').fill('123')
  // Stripe's US postal code field carries the placeholder "12345".
  const zip = frame.getByPlaceholder('12345')
  if (await zip.count()) await zip.first().fill('78201')
}

/**
 * Deliver the webhook Stripe would send for a PaymentIntent, signed with the
 * secret the app is configured with. Stripe cannot reach a laptop or a CI runner,
 * and the confirmation of a seat or a membership happens in the webhook handler,
 * not in the browser, so the spec plays postman: fetch the real PaymentIntent from
 * Stripe test mode, wrap it in an event, sign it, POST it.
 */
export async function deliverWebhook(
  request: APIRequestContext,
  baseURL: string,
  paymentIntentId: string,
  type: 'payment_intent.succeeded' | 'payment_intent.payment_failed' | 'payment_intent.canceled' | 'payment_intent.amount_capturable_updated' = 'payment_intent.succeeded',
): Promise<{ status: number; body: string }> {
  const { secretKey, webhookSecret } = assertStripeTestMode()
  const stripe = new Stripe(secretKey, { apiVersion: API_VERSION })
  const intent = await stripe.paymentIntents.retrieve(paymentIntentId)

  const payload = JSON.stringify({
    id: `evt_e2e_${Date.now()}`,
    object: 'event',
    api_version: '2023-10-16',
    created: Math.floor(Date.now() / 1000),
    type,
    livemode: false,
    pending_webhooks: 1,
    request: { id: null, idempotency_key: null },
    data: { object: intent },
  })
  const signature = stripe.webhooks.generateTestHeaderString({ payload, secret: webhookSecret })

  const res = await request.post(`${baseURL}/api/webhooks/stripe`, {
    data: payload,
    headers: { 'content-type': 'application/json', 'stripe-signature': signature },
  })
  return { status: res.status(), body: await res.text() }
}

/** A Stripe client on the test key, for reading back what the browser created. */
export function stripeTestClient(): Stripe {
  const { secretKey } = assertStripeTestMode()
  return new Stripe(secretKey, { apiVersion: API_VERSION })
}

/**
 * Deliver any Stripe event for an object the test fetched from Stripe test mode,
 * signed with the app's webhook secret (Stripe cannot reach a laptop or CI runner).
 */
export async function deliverEvent(
  request: APIRequestContext,
  baseURL: string,
  type: string,
  object: unknown,
): Promise<{ status: number; body: string }> {
  const { secretKey, webhookSecret } = assertStripeTestMode()
  const stripe = new Stripe(secretKey, { apiVersion: API_VERSION })
  const payload = JSON.stringify({
    id: `evt_e2e_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    object: 'event',
    api_version: '2023-10-16',
    created: Math.floor(Date.now() / 1000),
    type,
    livemode: false,
    pending_webhooks: 1,
    request: { id: null, idempotency_key: null },
    data: { object },
  })
  const signature = stripe.webhooks.generateTestHeaderString({ payload, secret: webhookSecret })
  const res = await request.post(`${baseURL}/api/webhooks/stripe`, {
    data: payload,
    headers: { 'content-type': 'application/json', 'stripe-signature': signature },
  })
  return { status: res.status(), body: await res.text() }
}

/**
 * Pay on Stripe's hosted Checkout page in test mode. Stripe has served this page in
 * two shapes: the card fields at the top level (ids #cardNumber, #cardExpiry, ...),
 * and, since late 2026, the whole form inside an iframe with labelled textboxes.
 * Checkout also sometimes puts the card form behind a "Card" accordion. All three
 * are handled by finding whichever frame holds the card number field.
 */
export async function payOnStripeCheckout(page: Page, number = CARDS.ok): Promise<void> {
  await page.waitForURL(/checkout\.stripe\.com/, { timeout: 60_000 })
  const cardField = (f: Page | Frame) => f.locator('#cardNumber').or(f.getByRole('textbox', { name: 'Card number' }))
  // The "Card" choice: a data-testid accordion button on older pages; on newer ones a button
  // named "Card" inside the Stripe iframe (or a radio, on some layouts).
  const cardChoice = (f: Page | Frame) =>
    f.locator('[data-testid="card-accordion-item-button"]')
      .or(f.getByRole('button', { name: /^Card$/ }))
      .or(f.getByRole('radio', { name: /^Card/ }))
      .first()

  let root: Page | Frame | null = null
  let choseCard = false
  const deadline = Date.now() + 45_000
  while (!root && Date.now() < deadline) {
    // Checkout adds and removes frames while it loads; a detached one just means look again.
    for (const f of [page, ...page.frames()]) {
      if (await cardField(f).count().catch(() => 0)) { root = f; break }
    }
    if (!root && !choseCard) {
      for (const f of [page, ...page.frames()]) {
        if (await cardChoice(f).count().catch(() => 0)) {
          await cardChoice(f).click().catch(() => {})
          choseCard = true
          break
        }
      }
    }
    if (!root) await page.waitForTimeout(500)
  }
  if (!root) throw new Error('Stripe Checkout: no card number field found in the page or any of its frames')

  await cardField(root).fill(number)
  await root.locator('#cardExpiry').or(root.getByRole('textbox', { name: /Expiration/ })).fill('12 / 34')
  await root.locator('#cardCvc').or(root.getByRole('textbox', { name: /Security code/ })).fill('123')
  const name = root.locator('#billingName').or(root.getByRole('textbox', { name: 'Name on card' }))
  if (await name.count()) await name.fill('E2E Member')
  const zip = root.locator('#billingPostalCode').or(root.getByRole('textbox', { name: /ZIP|Postal code/i }))
  if (await zip.count()) await zip.fill('78201')
  // Checkout pre-ticks "Save my information" (a Link sign-up that opens a popup and waits). Untick it.
  const saveInfo = root.getByRole('checkbox', { name: /Save my information/i })
  if (await saveInfo.count() && await saveInfo.first().isChecked()) await saveInfo.first().uncheck()
  await root.locator('button[type="submit"]').or(root.getByRole('button', { name: /Subscribe|Pay/i })).first().click()
}
