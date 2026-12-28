import * as Sentry from '@sentry/nextjs'
import { prisma } from '@/lib/db'
import { loadTicket, ticketAttendees } from '@/lib/tickets'
import { notifyOfficeOfPurchase } from '@/lib/purchase-notice'
import { sendEventTicketEmail } from '@/lib/basa-emails'

const { logger } = Sentry

/**
 * What follows a registration becoming CONFIRMED: the buyer's ticket email (#159)
 * and the office notice (owner request, 2026-12-04). Shared by paid orders (the
 * Stripe webhook) and free ones (the checkout route). Never throws: the
 * registration stands, and its ticket page exists, whether or not an email lands.
 * Call it once, from whatever moved the registration to CONFIRMED.
 */
export async function announceConfirmedRegistration(registrationId: string): Promise<void> {
  let ticket: Awaited<ReturnType<typeof loadTicket>> = null
  try {
    ticket = await loadTicket((await prisma.eventRegistration.findUnique({ where: { id: registrationId }, select: { ticketToken: true } }))?.ticketToken ?? '')
    if (ticket?.ticketToken) {
      await sendEventTicketEmail(ticket)
    } else {
      logger.warn('Confirmed registration has no ticket token; no confirmation email sent', { registrationId })
    }
  } catch (error) {
    Sentry.captureException(error)
    logger.error('Failed to send the event ticket email', { registrationId })
  }

  if (ticket) {
    await notifyOfficeOfPurchase({
      kind: 'event',
      eventTitle: ticket.event.title,
      eventStart: ticket.event.startDate,
      name: ticket.name,
      company: ticket.company,
      email: ticket.email,
      phone: ticket.phone,
      tickets: ticket.items.map(i => ({ label: i.ticketTier.name, quantity: i.quantity, cents: Math.round(Number(i.unitPrice) * i.quantity * 100) })),
      totalCents: Math.round(Number(ticket.totalAmount) * 100),
      attendees: ticketAttendees(ticket).map(a => a.name),
    })
  }
}
