import formData from 'form-data'
import type { MembershipTier } from '@prisma/client'
import { tierLabel, tierFromSlug, MEMBERSHIP_TIER_VALUES, TIERS_IN_ORDER } from '@/lib/membership-tiers'
import { saleOfferFor, saleEndsText } from '@/lib/membership-sale'
import { SITE_URL } from '@/lib/site-url'
import { MEMBERSHIP_SALES_ENABLED, OFFICE_CONTACT } from '@/lib/feature-flags'
import Mailgun from 'mailgun.js'
import * as Sentry from '@sentry/nextjs'
import type { OfficeDigest } from '@/lib/office-digest'

const { logger } = Sentry
// Mailgun client type

// Lazy initialization to avoid build-time errors when env vars are not set
let _mg: ReturnType<InstanceType<typeof Mailgun>['client']> | null = null

function getMailgunClient() {
  if (!_mg) {
    const apiKey = process.env.MAILGUN_API_KEY
    if (!apiKey) {
      throw new Error('Missing MAILGUN_API_KEY environment variable.')
    }
    const mailgun = new Mailgun(formData)
    _mg = mailgun.client({
      username: 'api',
      key: apiKey,
    })
  }
  return _mg
}

function getDomain(): string {
  const domain = process.env.MAILGUN_DOMAIN
  if (!domain) {
    throw new Error('Missing MAILGUN_DOMAIN environment variable.')
  }
  return domain
}

function getFromEmail(): string {
  return process.env.FROM_EMAIL || `noreply@${getDomain()}`
}

function getFromName(): string {
  return process.env.FROM_NAME || 'BASA'
}

function getSiteUrl(): string {
  return SITE_URL
}

// Base email sending function
async function sendEmail(to: string, subject: string, html: string, options: {
  from?: string
  fromName?: string
  replyTo?: string
  attachments?: Array<{ filename: string; data: Buffer; contentType: string }>
} = {}) {
  try {
    const mg = getMailgunClient()
    const domain = getDomain()
    const defaultFromEmail = getFromEmail()
    const defaultFromName = getFromName()
    const siteUrl = getSiteUrl()

    const fromName = options.fromName || defaultFromName
    const fromEmail = options.from || defaultFromEmail
    const from = fromName ? `${fromName} <${fromEmail}>` : fromEmail

    const messageData = {
      from: from,
      to: [to],
      subject: subject,
      html: html,
      'h:Reply-To': options.replyTo || 'info@businessassociationsa.com',
      'h:X-Mailgun-Variables': JSON.stringify({
        sent_at: new Date().toISOString(),
        template: 'basa'
      })
    }

    if (options.attachments) {
      (messageData as any).attachments = options.attachments
    }

    const response = await mg.messages.create(domain, messageData)
    return response
  } catch (error) {
    console.error(`Failed to send email to ${to}:`, error)
    throw error
  }
}

// BASA Welcome Email Template
export function generateWelcomeEmailHtml(firstName: string, activationUrl: string, options: { 
  siteUrl?: string
  logoUrl?: string
} = {}) {
  // Every caller-supplied value is escaped before it meets the markup (2026-09-22 audit, M-A2).
  firstName = escapeHtml(firstName)
  activationUrl = escapeHtml(activationUrl)
  const siteUrl = options.siteUrl || getSiteUrl()
  const logoUrl = options.logoUrl || `${siteUrl}/images/logos/BASA%20-%20LOGO%20-SIDE2%20-%20WHITE%20-PROOF.png`
  
  return `
<!DOCTYPE html>
<html xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8">
  <meta http-equiv="x-ua-compatible" content="ie=edge">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="x-apple-disable-message-reformatting">
  <title>Welcome to BASA - Activate Your Account</title>
  
  <style>
    /* BASA Email Styles */
    .basa-gradient-primary {
      background: linear-gradient(135deg, #1B365D 0%, #15294d 100%);
    }
    .basa-gradient-secondary {
      background: linear-gradient(135deg, #FFD700 0%, #FFC300 100%);
    }
    .basa-gradient-accent {
      background: linear-gradient(135deg, #17A2B8 0%, #1391a5 100%);
    }
    .basa-gradient-header {
      background: linear-gradient(135deg, #1B365D 0%, #2C5282 50%, #1B365D 100%);
    }
    .basa-text-navy {
      color: #1B365D;
    }
    .basa-text-gold {
      color: #FFD700;
    }
    .basa-text-teal {
      color: #17A2B8;
    }
    .basa-text-white {
      color: #ffffff;
    }
    .basa-bg-navy {
      background-color: #1B365D;
    }
    .basa-bg-gold {
      background-color: #FFD700;
    }
    .basa-bg-teal {
      background-color: #17A2B8;
    }
    .basa-bg-warm {
      background-color: #fefbf7;
    }
    .basa-bg-light-navy {
      background-color: #f8fafc;
    }
    .basa-border-navy {
      border-color: #1B365D;
    }
    .basa-border-gold {
      border-color: #FFD700;
    }
    .basa-border-teal {
      border-color: #17A2B8;
    }

    /* Logo container styles */
    .basa-logo-container {
      background: linear-gradient(135deg, #1B365D 0%, #2C5282 100%);
      border-radius: 12px;
      padding: 24px;
      margin-bottom: 32px;
      box-shadow: 0 4px 20px rgba(27, 54, 93, 0.15);
    }
    
    /* Responsive styles */
    @media screen {
      img {
        max-width: 100%;
      }
      .basa-font-sans {
        font-family: -apple-system, "Segoe UI", sans-serif !important;
      }
    }
    
    @media (max-width: 640px) {
      u ~ div .wrapper {
        min-width: 100vw;
      }
      .sm-block {
        display: block !important;
      }
      .sm-h-16 {
        height: 16px !important;
      }
      .sm-h-24 {
        height: 24px !important;
      }
      .sm-h-32 {
        height: 32px !important;
      }
      .sm-py-16 {
        padding-top: 16px !important;
        padding-bottom: 16px !important;
      }
      .sm-px-16 {
        padding-left: 16px !important;
        padding-right: 16px !important;
      }
      .sm-py-24 {
        padding-top: 24px !important;
        padding-bottom: 24px !important;
      }
      .sm-text-14 {
        font-size: 14px !important;
      }
      .sm-w-full {
        width: 100% !important;
      }
      .basa-logo-container {
        padding: 16px !important;
        margin-bottom: 24px !important;
      }
    }
    
    /* Hover effects */
    .basa-hover-underline:hover {
      text-decoration: underline !important;
    }
    .basa-hover-gold:hover {
      color: #FFC300 !important;
    }
    .basa-hover-teal:hover {
      color: #1391a5 !important;
    }
    .basa-hover-navy:hover {
      color: #15294d !important;
    }

    /* Button styles */
    .basa-btn-primary {
      background: linear-gradient(135deg, #17A2B8 0%, #1391a5 100%);
      color: #ffffff;
      padding: 16px 32px;
      border-radius: 8px;
      text-decoration: none;
      font-weight: 600;
      display: inline-block;
      box-shadow: 0 4px 15px rgba(23, 162, 184, 0.3);
    }
    .basa-btn-secondary {
      background: linear-gradient(135deg, #FFD700 0%, #FFC300 100%);
      color: #1B365D;
      padding: 16px 32px;
      border-radius: 8px;
      text-decoration: none;
      font-weight: 600;
      display: inline-block;
      box-shadow: 0 4px 15px rgba(255, 215, 0, 0.3);
    }
    .basa-btn-outline {
      background: #ffffff;
      color: #1B365D;
      padding: 14px 30px;
      border: 2px solid #1B365D;
      border-radius: 8px;
      text-decoration: none;
      font-weight: 600;
      display: inline-block;
    }
  </style>
</head>
<body class="basa-font-sans" lang="en" style="margin: 0; padding: 0; width: 100%; word-break: break-word; -webkit-font-smoothing: antialiased; background-color: #ffffff;">
  
  <table class="wrapper" style="width: 100%;" cellpadding="0" cellspacing="0" role="presentation">
    <tr>
      <td align="center" style="background-color: #ffffff;">
        <table class="sm-w-full" style="width: 640px;" cellpadding="0" cellspacing="0" role="presentation">
          <tr>
            <td class="sm-px-16 sm-py-24" style="padding-left: 40px; padding-right: 40px; padding-top: 48px; padding-bottom: 48px;" bgcolor="#ffffff">
              
              <!-- BASA Header with Logo -->
              <div class="basa-logo-container" style="text-align: center;">
                <a href="${siteUrl}" style="text-decoration: none;">
                  <img src="${logoUrl}" 
                       alt="Business Association of San Antonio" 
                       width="220" 
                       style="line-height: 100%; vertical-align: middle; border: 0; filter: brightness(1.1) contrast(1.1);">
                </a>
                <p style="margin: 12px 0 0 0; font-size: 14px; color: #ffffff; opacity: 0.9; font-weight: 500;">
                  Connecting, growing, and giving back to the San Antonio business community
                </p>
              </div>

              <!-- Welcome Header -->
              <div style="text-align: center; margin-bottom: 32px;">
                <h1 style="font-size: 32px; font-weight: 700; line-height: 1.2; margin: 0; color: #1B365D;">
                  Welcome to BASA! 👋
                </h1>
                <p style="font-size: 18px; line-height: 1.5; margin: 16px 0 0 0; color: #64748b;">
                  We're excited to have you join the Business Association of San Antonio
                </p>
              </div>

              <!-- Welcome Message -->
              <div style="background: linear-gradient(135deg, #fefbf7 0%, #ffffff 100%); border-radius: 12px; padding: 32px; margin-bottom: 32px; border: 1px solid #e2e8f0; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);">
                <p style="font-size: 16px; line-height: 1.6; margin: 0 0 16px 0; color: #334155;">
                  Hi ${firstName},
                </p>
                <p style="font-size: 16px; line-height: 1.6; margin: 0 0 16px 0; color: #334155;">
                  Thank you for joining BASA! You're now part of a community dedicated to connecting, growing, and giving back to the San Antonio business ecosystem.
                </p>
                <p style="font-size: 16px; line-height: 1.6; margin: 0; color: #334155;">
                  To complete your registration and access all member benefits, please activate your account by clicking the button below.
                </p>
              </div>

              <!-- Activation Button -->
              <div style="text-align: center; margin-bottom: 32px;">
                <table class="sm-w-full" cellpadding="0" cellspacing="0" role="presentation">
                  <tr>
                    <td align="center">
                      <a href="${activationUrl}"
                         class="basa-btn-primary sm-block sm-py-16"
                         style="display: inline-block; font-weight: 700; line-height: 1; padding: 20px 40px; color: #ffffff; font-size: 16px; text-decoration: none; border-radius: 8px; background: linear-gradient(135deg, #17A2B8 0%, #1391a5 100%); box-shadow: 0 4px 15px rgba(23, 162, 184, 0.3);">
                        Activate Your Account
                      </a>
                    </td>
                  </tr>
                </table>
              </div>

              <!-- What's Next Section -->
              <div style="margin-bottom: 32px;">
                <h2 style="font-size: 24px; font-weight: 600; line-height: 1.3; margin: 0 0 24px 0; color: #1B365D;">
                  What's Next?
                </h2>

                <div style="display: table; width: 100%;">
                  <div style="display: table-row;">
                    <div style="display: table-cell; vertical-align: top; padding-right: 16px; width: 50%;">
                      <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 24px; height: 100%; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);">
                        <div style="width: 48px; height: 48px; background: linear-gradient(135deg, #FFD700 0%, #FFC300 100%); border-radius: 50%; display: flex; align-items: center; justify-content: center; margin-bottom: 16px; box-shadow: 0 2px 8px rgba(255, 215, 0, 0.3);">
                          <span style="font-size: 24px;">🎯</span>
                        </div>
                        <h3 style="font-size: 18px; font-weight: 600; margin: 0 0 8px 0; color: #1B365D;">
                          Complete Your Profile
                        </h3>
                        <p style="font-size: 14px; line-height: 1.5; margin: 0; color: #64748b;">
                          Add your bio, skills, and experience to help other members discover you.
                        </p>
                      </div>
                    </div>

                    <div style="display: table-cell; vertical-align: top; padding-left: 16px; width: 50%;">
                      <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 24px; height: 100%; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);">
                        <div style="width: 48px; height: 48px; background: linear-gradient(135deg, #17A2B8 0%, #1391a5 100%); border-radius: 50%; display: flex; align-items: center; justify-content: center; margin-bottom: 16px; box-shadow: 0 2px 8px rgba(23, 162, 184, 0.3);">
                          <span style="font-size: 24px;">🤝</span>
                        </div>
                        <h3 style="font-size: 18px; font-weight: 600; margin: 0 0 8px 0; color: #1B365D;">
                          Connect & Network
                        </h3>
                        <p style="font-size: 14px; line-height: 1.5; margin: 0; color: #64748b;">
                          Browse our member directory and start building meaningful connections.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <!-- Member Benefits -->
              <div style="background: linear-gradient(135deg, #1B365D 0%, #15294d 100%); border-radius: 12px; padding: 32px; margin-bottom: 32px; box-shadow: 0 4px 20px rgba(27, 54, 93, 0.15);">
                <h2 style="font-size: 24px; font-weight: 600; line-height: 1.3; margin: 0 0 24px 0; color: #ffffff;">
                  Your Member Benefits
                </h2>

                <div style="display: table; width: 100%;">
                  <div style="display: table-row;">
                    <div style="display: table-cell; vertical-align: top; padding-right: 12px; width: 50%;">
                      <ul style="margin: 0; padding-left: 20px; color: #ffffff;">
                        <li style="margin-bottom: 8px; font-size: 14px; line-height: 1.5;">Access to exclusive networking events</li>
                        <li style="margin-bottom: 8px; font-size: 14px; line-height: 1.5;">Member directory and messaging</li>
                        <li style="margin-bottom: 8px; font-size: 14px; line-height: 1.5;">Job board and career resources</li>
                      </ul>
                    </div>
                    <div style="display: table-cell; vertical-align: top; padding-left: 12px; width: 50%;">
                      <ul style="margin: 0; padding-left: 20px; color: #ffffff;">
                        <li style="margin-bottom: 8px; font-size: 14px; line-height: 1.5;">Mentorship opportunities</li>
                        <li style="margin-bottom: 8px; font-size: 14px; line-height: 1.5;">Educational workshops and talks</li>
                        <li style="margin-bottom: 8px; font-size: 14px; line-height: 1.5;">Community service projects</li>
                      </ul>
                    </div>
                  </div>
                </div>
              </div>

              <!-- Quick Links -->
              <div style="text-align: center; margin-bottom: 32px;">
                <p style="font-size: 16px; line-height: 1.5; margin: 0 0 16px 0; color: #334155;">
                  Ready to get started? Here are some quick links:
                </p>

                <div style="display: inline-block; margin: 0 8px;">
                  <a href="${siteUrl}/events"
                     class="basa-text-teal basa-hover-underline"
                     style="display: inline-block; padding: 12px 24px; background: #ffffff; border: 2px solid #17A2B8; border-radius: 6px; text-decoration: none; font-weight: 600; font-size: 14px; box-shadow: 0 2px 8px rgba(23, 162, 184, 0.1);">
                    View Events
                  </a>
                </div>

                <div style="display: inline-block; margin: 0 8px;">
                  <a href="${siteUrl}/members"
                     class="basa-text-navy basa-hover-underline"
                     style="display: inline-block; padding: 12px 24px; background: #ffffff; border: 2px solid #1B365D; border-radius: 6px; text-decoration: none; font-weight: 600; font-size: 14px; box-shadow: 0 2px 8px rgba(27, 54, 93, 0.1);">
                    Browse Members
                  </a>
                </div>

                <div style="display: inline-block; margin: 0 8px;">
                  <a href="${siteUrl}/resources"
                     class="basa-text-gold basa-hover-underline"
                     style="display: inline-block; padding: 12px 24px; background: #ffffff; border: 2px solid #FFD700; border-radius: 6px; text-decoration: none; font-weight: 600; font-size: 14px; box-shadow: 0 2px 8px rgba(255, 215, 0, 0.1);">
                    Resources
                  </a>
                </div>
              </div>

              <!-- Security Note -->
              <div style="background: linear-gradient(135deg, #f8fafc 0%, #ffffff 100%); border-left: 4px solid #17A2B8; padding: 16px; border-radius: 0 8px 8px 0; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);">
                <p style="font-size: 14px; line-height: 1.5; margin: 0; color: #64748b;">
                  <strong>Security Note:</strong> This activation link will expire in 24 hours. If you didn't create this account, please ignore this email or contact us immediately.
                </p>
              </div>

              <!-- BASA Footer -->
              <div style="text-align: left; margin-top: 48px;">
                <table style="width: 100%;" cellpadding="0" cellspacing="0" role="presentation">
                  <tr>
                    <td style="padding-bottom: 16px; padding-top: 32px;">
                      <div style="background: linear-gradient(90deg, #1B365D 0%, #17A2B8 50%, #FFD700 100%); height: 2px; line-height: 1px; border-radius: 1px;">&nbsp;</div>
                    </td>
                  </tr>
                </table>

                <div style="background: linear-gradient(135deg, #f8fafc 0%, #ffffff 100%); border-radius: 8px; padding: 24px; margin-top: 16px;">
                  <p style="line-height: 16px; margin: 0; margin-bottom: 8px; color: #1B365D; font-size: 14px; font-weight: 600;">
                    Business Association of San Antonio
                  </p>
                  <p style="line-height: 16px; margin: 0; margin-bottom: 8px; color: #64748b; font-size: 12px;">
                    Connecting, growing, and giving back to the San Antonio business community
                  </p>
                  <p style="line-height: 16px; margin: 0; margin-bottom: 16px; color: #64748b; font-size: 12px;">
                    If you have any questions, reply to this email or contact us at
                    <a href="mailto:info@businessassociationsa.com" class="basa-text-teal basa-hover-underline" style="text-decoration: none;">info@businessassociationsa.com</a>
                  </p>
                  <p style="line-height: 16px; margin: 0; color: #64748b; font-size: 12px;">
                    &copy; ${new Date().getFullYear()} Business Association of San Antonio. All rights reserved.
                  </p>
                </div>
              </div>

            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`
}

// BASA Email Functions

export async function sendWelcomeEmail(
  email: string, 
  firstName: string, 
  activationUrl: string,
  options: { 
    siteUrl?: string
    logoUrl?: string
    fromName?: string
  } = {}
) {
  try {
    const html = generateWelcomeEmailHtml(firstName, activationUrl, options)
    const response = await sendEmail(email, 'Welcome to BASA - Activate Your Account', html, {
      fromName: options.fromName
    })
    return {
      success: true,
      messageId: response.id
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    }
  }
}

/**
 * How long a link stays valid, in words, from its real expiry. A forgot-password
 * request can re-send a 7-day invitation link, so "1 hour" is not always true.
 */
export function describeLinkLifetime(expiresAt?: Date, now = Date.now()): string {
  if (!expiresAt) return '1 hour'
  const ms = expiresAt.getTime() - now
  const hours = Math.round(ms / 3600000)
  if (hours <= 1) return '1 hour'
  if (hours < 48) return `${hours} hours`
  return `${Math.round(hours / 24)} days`
}

export async function sendPasswordResetEmail(
  email: string, 
  firstName: string, 
  resetUrl: string,
  options: { 
    siteUrl?: string
    logoUrl?: string
    fromName?: string
    expiresAt?: Date
  } = {}
) {
  try {
    const lifetime = describeLinkLifetime(options.expiresAt)
    const html = generatePasswordResetEmailHtml(firstName, resetUrl, {
      ...options,
      copy: {
        ...RESET_COPY,
        instruction: `To reset your password, click the button below. This link will expire in ${lifetime} for security reasons.`,
        notice: `This password reset link will expire in ${lifetime}. If you need a new link, please request another password reset from the sign-in page.`,
      },
    })
    const response = await sendEmail(email, 'Reset Your BASA Password', html, {
      fromName: options.fromName
    })
    return {
      success: true,
      messageId: response.id
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    }
  }
}

/**
 * Invite somebody to claim an account imported from WordPress (#104).
 *
 * Same token and same 1-hour expiry as a password reset - the mechanics are
 * identical, proving control of the address. The wording is not: telling a legacy
 * member to "reset" a password they never had is the dishonest answer this issue was
 * filed about.
 */
export async function sendAccountClaimEmail(
  email: string,
  firstName: string,
  claimUrl: string,
  options: {
    siteUrl?: string
    logoUrl?: string
    fromName?: string
    expiresAt?: Date
  } = {}
) {
  try {
    const lifetime = describeLinkLifetime(options.expiresAt)
    const html = generatePasswordResetEmailHtml(firstName, claimUrl, {
      ...options,
      copy: {
        title: 'Set Up Your BASA Account',
        heading: 'Set Up Your Account',
        intro:
          'Your BASA membership record came across from our previous website, but the account has never been set up with a password. ' +
          "If you didn't ask to set one up, you can safely ignore this email.",
        instruction:
          'Choose a password using the button below and your account is ready to use. ' +
          `This link will expire in ${lifetime} for security reasons.`,
        button: 'Set Up My Account',
        notice:
          `This link will expire in ${lifetime}. ` + 'Setting a password gets you into your account and your membership history; ' +
          'it does not renew a membership on its own.',
      },
    })
    const response = await sendEmail(email, 'Set Up Your BASA Account', html, {
      fromName: options.fromName
    })
    return {
      success: true,
      messageId: response.id
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    }
  }
}

export async function sendEventInvitationEmail(
  email: string,
  firstName: string,
  event: {
    title: string
    date: Date
    time: string
    location: string
    address: string
    capacity: number
    price: number
    nonMemberPrice?: number
    description?: string
    speakers?: Array<{ name: string; title: string }>
    rsvpUrl: string
    calendarUrl: string
    shareUrl: string
  },
  options: { 
    siteUrl?: string
    logoUrl?: string
    fromName?: string
  } = {}
) {
  try {
    const html = generateEventInvitationEmailHtml(firstName, event, options)
    const response = await sendEmail(email, `You're Invited: ${event.title}`, html, {
      fromName: options.fromName
    })
    return {
      success: true,
      messageId: response.id
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    }
  }
}

export async function sendPaymentReceiptEmail(
  email: string,
  firstName: string,
  paymentData: {
    paymentId: string
    amount: number
    currency: string
    cart: Array<{ tierId: string; quantity: number; price: number; name: string }>
    customerInfo: any
    businessInfo: any
    paymentDate: string
  },
  options: { 
    siteUrl?: string
    logoUrl?: string
    fromName?: string
  } = {}
) {
  try {
    const html = generatePaymentReceiptEmailHtml(firstName, paymentData, options)
    const response = await sendEmail(email, 'BASA Membership Payment Receipt', html, {
      fromName: options.fromName
    })
    return {
      success: true,
      messageId: response.id
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    }
  }
}

export async function sendMembershipInvitationEmail(
  email: string,
  name: string,
  tierId: string,
  options: { 
    siteUrl?: string
    logoUrl?: string
    fromName?: string
  } = {}
) {
  try {
    const html = generateMembershipInvitationEmailHtml(name, tierId, options)
    const response = await sendEmail(email, 'You\'re Invited to Join BASA', html, {
      fromName: options.fromName
    })
    return {
      success: true,
      messageId: response.id
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    }
  }
}

export async function sendContactFormEmail(
  to: string,
  contact: {
    firstName: string
    lastName: string
    email: string
    phone?: string
    company?: string
    subject: string
    message: string
    preferredContact: string
    membershipInterest: boolean
  },
  options: { 
    siteUrl?: string
    logoUrl?: string
    fromName?: string
    ipAddress?: string
    userAgent?: string
    referrer?: string
  } = {}
) {
  try {
    const html = generateContactFormEmailHtml(contact, options)
    const response = await sendEmail(to, `New Contact Form Submission - ${contact.subject}`, html, {
      fromName: options.fromName,
      replyTo: contact.email
    })
    return {
      success: true,
      messageId: response.id
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    }
  }
}

// Verification / newsletter emails (moved from the former src/lib/email.ts, #33)

export async function sendEmailVerification(email: string, firstName: string, verificationToken: string) {
  const verificationUrl = `${getSiteUrl()}/auth/verify-email?token=${verificationToken}`
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h1>Verify your email, ${escapeHtml(firstName)}</h1>
      <p>Please confirm your email address for your BASA account:</p>
      <p><a href="${escapeHtml(verificationUrl)}">Verify Email Address</a></p>
      <p>If you didn't request this, you can ignore this email.</p>
    </div>
  `
  return sendEmail(email, 'Verify Your BASA Email Address', html)
}

export async function sendNewsletter(email: string, firstName: string, content: string) {
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h1>BASA Newsletter</h1>
      <p>Hi ${escapeHtml(firstName)},</p>
      <div>${content}</div>
      <p>Best regards,<br>The BASA Team</p>
    </div>
  `
  return sendEmail(email, 'BASA Newsletter', html)
}

export async function sendBulkEmail(recipients: Array<{ email: string; firstName: string }>, subject: string, content: string) {
  const results = []
  for (const recipient of recipients) {
    try {
      const result = await sendNewsletter(recipient.email, recipient.firstName, content)
      results.push({ email: recipient.email, success: true, result })
    } catch (error) {
      results.push({ email: recipient.email, success: false, error })
    }
  }
  return results
}

// Fallback emails used when the primary Mailgun call throws (moved from
// the former src/lib/email-fallback.ts, #33). These do not send anything;
// they exist so a failed primary send doesn't also throw, and log to
// Sentry so a run of fallbacks is visible instead of silently swallowed.
export interface EmailFallbackResult {
  success: boolean
  messageId?: string
  error?: string
}

async function sendEmailFallback(
  to: string,
  subject: string,
  options: { logExtra?: Record<string, unknown> } = {}
): Promise<EmailFallbackResult> {
  logger.warn('Sending fallback (non-delivered) email', { to, subject, ...options.logExtra })
  return {
    success: true,
    messageId: `fallback_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`,
  }
}

export async function sendWelcomeEmailFallback(email: string, firstName: string, activationUrl: string) {
  return sendEmailFallback(email, 'Welcome to BASA - Activate Your Account', { logExtra: { firstName, activationUrl } })
}

export async function sendPaymentReceiptEmailFallback(
  email: string,
  firstName: string,
  paymentData: { paymentId: string; amount: number; currency: string }
) {
  return sendEmailFallback(email, 'BASA Membership Payment Receipt', {
    logExtra: { firstName, paymentId: paymentData.paymentId, amount: paymentData.amount, currency: paymentData.currency },
  })
}

export async function sendMembershipInvitationEmailFallback(email: string, name: string, tierId: string) {
  return sendEmailFallback(email, "You're Invited to Join BASA", { logExtra: { name, tierId } })
}

// Email validation and rate limiting
export function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  return emailRegex.test(email)
}

// Simple in-memory rate limiting (consider using Redis in production)
const emailRateLimit = new Map<string, { count: number; resetTime: number }>()

export function isRateLimited(email: string): boolean {
  const now = Date.now()
  const limit = emailRateLimit.get(email)
  
  if (!limit || now > limit.resetTime) {
    emailRateLimit.set(email, { count: 1, resetTime: now + 3600000 }) // 1 hour
    return false
  }
  
  if (limit.count >= 5) { // Max 5 emails per hour
    return true
  }
  
  limit.count++
  return false
}

// Export the base sendEmail function for custom emails
export { sendEmail }

// BASA Password Reset Email Template
/**
 * Copy that differs between resetting a password and claiming an imported account
 * (#104). Same layout, same token mechanics, honest wording for each.
 */
export interface ResetEmailCopy {
  title: string
  heading: string
  intro: string
  instruction: string
  button: string
  notice: string
}

const RESET_COPY: ResetEmailCopy = {
  title: 'Reset Your BASA Password',
  heading: 'Reset Your Password',
  intro: "We received a request to reset your password for your BASA account. If you didn't make this request, you can safely ignore this email.",
  instruction: 'To reset your password, click the button below. This link will expire in 1 hour for security reasons.',
  button: 'Reset Password',
  notice: 'This password reset link will expire in 1 hour. If you need a new link, please request another password reset from your account settings.',
}

export function generatePasswordResetEmailHtml(firstName: string, resetUrl: string, options: { 
  siteUrl?: string
  logoUrl?: string
  copy?: ResetEmailCopy
} = {}) {
  // Every caller-supplied value is escaped before it meets the markup (2026-09-22 audit, M-A2).
  firstName = escapeHtml(firstName)
  resetUrl = escapeHtml(resetUrl)
  const copy = options.copy || RESET_COPY
  const siteUrl = options.siteUrl || getSiteUrl()
  const logoUrl = options.logoUrl || `${siteUrl}/images/logos/BASA%20-%20LOGO%20-SIDE2%20-%20WHITE%20-PROOF.png`
  
  return `
<!DOCTYPE html>
<html xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8">
  <meta http-equiv="x-ua-compatible" content="ie=edge">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="x-apple-disable-message-reformatting">
  <title>${copy.title}</title>
  
  <style>
    /* BASA Email Styles */
    .basa-gradient-primary {
      background: linear-gradient(135deg, #1B365D 0%, #15294d 100%);
    }
    .basa-gradient-secondary {
      background: linear-gradient(135deg, #FFD700 0%, #FFC300 100%);
    }
    .basa-gradient-accent {
      background: linear-gradient(135deg, #17A2B8 0%, #1391a5 100%);
    }
    .basa-gradient-header {
      background: linear-gradient(135deg, #1B365D 0%, #2C5282 50%, #1B365D 100%);
    }
    .basa-text-navy {
      color: #1B365D;
    }
    .basa-text-gold {
      color: #FFD700;
    }
    .basa-text-teal {
      color: #17A2B8;
    }
    .basa-text-white {
      color: #ffffff;
    }
    .basa-bg-navy {
      background-color: #1B365D;
    }
    .basa-bg-gold {
      background-color: #FFD700;
    }
    .basa-bg-teal {
      background-color: #17A2B8;
    }
    .basa-bg-warm {
      background-color: #fefbf7;
    }
    .basa-bg-light-navy {
      background-color: #f8fafc;
    }
    .basa-border-navy {
      border-color: #1B365D;
    }
    .basa-border-gold {
      border-color: #FFD700;
    }
    .basa-border-teal {
      border-color: #17A2B8;
    }
    .basa-hover-underline:hover {
      text-decoration: underline !important;
    }
    .basa-button {
      display: inline-block;
      padding: 12px 24px;
      background: linear-gradient(135deg, #17A2B8 0%, #1391a5 100%);
      color: white;
      text-decoration: none;
      border-radius: 6px;
      font-weight: 600;
      text-align: center;
    }
    .basa-button:hover {
      background: linear-gradient(135deg, #1391a5 0%, #117a8a 100%);
    }
    .basa-card {
      background: white;
      border-radius: 8px;
      padding: 24px;
      box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
    }
    .basa-divider {
      height: 1px;
      background: linear-gradient(90deg, transparent 0%, #e2e8f0 50%, transparent 100%);
      margin: 24px 0;
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <table class="wrapper" style="width: 100%;" cellpadding="0" cellspacing="0" role="presentation">
    <tr>
      <td align="center" style="background-color: #f8fafc; padding: 20px 0;">
        <table class="sm-w-full" style="width: 600px; max-width: 100%;" cellpadding="0" cellspacing="0" role="presentation">
          <tr>
            <td class="basa-card" style="padding: 40px;">
              <!-- Header -->
              <div style="text-align: center; margin-bottom: 32px;">
                <img src="${logoUrl}" alt="BASA Logo" style="height: 60px; width: auto; margin-bottom: 16px;">
                <h1 class="basa-text-navy" style="margin: 0; font-size: 24px; font-weight: 700;">${copy.heading}</h1>
                <p class="basa-text-teal" style="margin: 8px 0 0 0; font-size: 16px;">Business Association of San Antonio</p>
              </div>

              <!-- Content -->
              <div style="margin-bottom: 32px;">
                <h2 class="basa-text-navy" style="margin: 0 0 16px 0; font-size: 20px;">Hello ${firstName},</h2>
                <p style="color: #64748b; line-height: 1.6; margin-bottom: 16px;">
                  ${copy.intro}
                </p>
                <p style="color: #64748b; line-height: 1.6; margin-bottom: 24px;">
                  ${copy.instruction}
                </p>
                
                <div style="text-align: center; margin: 32px 0;">
                  <a href="${resetUrl}" class="basa-button" style="display: inline-block; padding: 12px 24px; background: linear-gradient(135deg, #17A2B8 0%, #1391a5 100%); color: white; text-decoration: none; border-radius: 6px; font-weight: 600;">
                    ${copy.button}
                  </a>
                </div>
                
                <p style="color: #64748b; line-height: 1.6; margin-bottom: 16px; font-size: 14px;">
                  If the button doesn't work, copy and paste this link into your browser:
                </p>
                <p style="color: #17A2B8; line-height: 1.6; margin-bottom: 24px; font-size: 14px; word-break: break-all;">
                  ${resetUrl}
                </p>
              </div>

              <!-- Security Notice -->
              <div class="basa-card" style="background: #fefbf7; border-left: 4px solid #FFD700; padding: 16px; margin-bottom: 24px;">
                <h3 class="basa-text-navy" style="margin: 0 0 8px 0; font-size: 16px;">🔒 Security Notice</h3>
                <p style="color: #64748b; line-height: 1.6; margin: 0; font-size: 14px;">
                  ${copy.notice}
                </p>
              </div>

              <!-- Footer -->
              <div class="basa-divider"></div>
              <div style="text-align: center;">
                <p style="color: #64748b; line-height: 1.6; margin: 0 0 8px 0; font-size: 14px;">
                  Connecting, growing, and giving back to the San Antonio business community
                </p>
                <p style="color: #64748b; line-height: 1.6; margin: 0 0 8px 0; font-size: 12px;">
                  If you have any questions, reply to this email or contact us at
                  <a href="mailto:info@businessassociationsa.com" class="basa-text-teal basa-hover-underline" style="text-decoration: none;">info@businessassociationsa.com</a>
                </p>
                <p style="color: #64748b; line-height: 1.6; margin: 0; font-size: 12px;">
                  &copy; ${new Date().getFullYear()} Business Association of San Antonio. All rights reserved.
                </p>
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`
}

// BASA Event Invitation Email Template
export function generateEventInvitationEmailHtml(firstName: string, event: {
  title: string
  date: Date
  time: string
  location: string
  address: string
  capacity: number
  price: number
  nonMemberPrice?: number
  description?: string
  speakers?: Array<{ name: string; title: string }>
  rsvpUrl: string
  calendarUrl: string
  shareUrl: string
}, options: { 
  siteUrl?: string
  logoUrl?: string
} = {}) {
  // Every caller-supplied value is escaped before it meets the markup (2026-09-22 audit, M-A2).
  firstName = escapeHtml(firstName)
  event = {
    ...event,
    title: escapeHtml(event.title),
    time: escapeHtml(event.time),
    location: escapeHtml(event.location),
    address: escapeHtml(event.address),
    description: event.description === undefined ? undefined : escapeHtml(event.description),
    rsvpUrl: escapeHtml(event.rsvpUrl),
    calendarUrl: escapeHtml(event.calendarUrl),
    shareUrl: escapeHtml(event.shareUrl),
  }
  const siteUrl = options.siteUrl || getSiteUrl()
  const logoUrl = options.logoUrl || `${siteUrl}/images/logos/BASA%20-%20LOGO%20-SIDE2%20-%20WHITE%20-PROOF.png`
  
  return `
<!DOCTYPE html>
<html xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8">
  <meta http-equiv="x-ua-compatible" content="ie=edge">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="x-apple-disable-message-reformatting">
  <title>You're Invited: ${event.title}</title>
  
  <style>
    /* BASA Email Styles */
    .basa-gradient-primary {
      background: linear-gradient(135deg, #1B365D 0%, #15294d 100%);
    }
    .basa-gradient-secondary {
      background: linear-gradient(135deg, #FFD700 0%, #FFC300 100%);
    }
    .basa-gradient-accent {
      background: linear-gradient(135deg, #17A2B8 0%, #1391a5 100%);
    }
    .basa-gradient-header {
      background: linear-gradient(135deg, #1B365D 0%, #2C5282 50%, #1B365D 100%);
    }
    .basa-text-navy {
      color: #1B365D;
    }
    .basa-text-gold {
      color: #FFD700;
    }
    .basa-text-teal {
      color: #17A2B8;
    }
    .basa-text-white {
      color: #ffffff;
    }
    .basa-bg-navy {
      background-color: #1B365D;
    }
    .basa-bg-gold {
      background-color: #FFD700;
    }
    .basa-bg-teal {
      background-color: #17A2B8;
    }
    .basa-bg-warm {
      background-color: #fefbf7;
    }
    .basa-bg-light-navy {
      background-color: #f8fafc;
    }
    .basa-border-navy {
      border-color: #1B365D;
    }
    .basa-border-gold {
      border-color: #FFD700;
    }
    .basa-border-teal {
      border-color: #17A2B8;
    }

    /* Logo container styles */
    .basa-logo-container {
      background: linear-gradient(135deg, #1B365D 0%, #2C5282 100%);
      border-radius: 12px;
      padding: 24px;
      margin-bottom: 32px;
      box-shadow: 0 4px 20px rgba(27, 54, 93, 0.15);
    }
    
    /* Responsive styles */
    @media screen {
      img {
        max-width: 100%;
      }
      .basa-font-sans {
        font-family: -apple-system, "Segoe UI", sans-serif !important;
      }
    }
    
    @media (max-width: 640px) {
      u ~ div .wrapper {
        min-width: 100vw;
      }
      .sm-block {
        display: block !important;
      }
      .sm-h-16 {
        height: 16px !important;
      }
      .sm-h-24 {
        height: 24px !important;
      }
      .sm-h-32 {
        height: 32px !important;
      }
      .sm-py-16 {
        padding-top: 16px !important;
        padding-bottom: 16px !important;
      }
      .sm-px-16 {
        padding-left: 16px !important;
        padding-right: 16px !important;
      }
      .sm-py-24 {
        padding-top: 24px !important;
        padding-bottom: 24px !important;
      }
      .sm-text-14 {
        font-size: 14px !important;
      }
      .sm-w-full {
        width: 100% !important;
      }
      .basa-logo-container {
        padding: 16px !important;
        margin-bottom: 24px !important;
      }
    }
    
    /* Hover effects */
    .basa-hover-underline:hover {
      text-decoration: underline !important;
    }
    .basa-hover-gold:hover {
      color: #FFC300 !important;
    }
    .basa-hover-teal:hover {
      color: #1391a5 !important;
    }
    .basa-hover-navy:hover {
      color: #15294d !important;
    }

    /* Button styles */
    .basa-btn-primary {
      background: linear-gradient(135deg, #17A2B8 0%, #1391a5 100%);
      color: #ffffff;
      padding: 16px 32px;
      border-radius: 8px;
      text-decoration: none;
      font-weight: 600;
      display: inline-block;
      box-shadow: 0 4px 15px rgba(23, 162, 184, 0.3);
    }
    .basa-btn-secondary {
      background: linear-gradient(135deg, #FFD700 0%, #FFC300 100%);
      color: #1B365D;
      padding: 16px 32px;
      border-radius: 8px;
      text-decoration: none;
      font-weight: 600;
      display: inline-block;
      box-shadow: 0 4px 15px rgba(255, 215, 0, 0.3);
    }
    .basa-btn-outline {
      background: #ffffff;
      color: #1B365D;
      padding: 14px 30px;
      border: 2px solid #1B365D;
      border-radius: 8px;
      text-decoration: none;
      font-weight: 600;
      display: inline-block;
    }
  </style>
</head>
<body class="basa-font-sans" lang="en" style="margin: 0; padding: 0; width: 100%; word-break: break-word; -webkit-font-smoothing: antialiased; background-color: #ffffff;">
  
  <table class="wrapper" style="width: 100%;" cellpadding="0" cellspacing="0" role="presentation">
    <tr>
      <td align="center" style="background-color: #ffffff;">
        <table class="sm-w-full" style="width: 640px;" cellpadding="0" cellspacing="0" role="presentation">
          <tr>
            <td class="sm-px-16 sm-py-24" style="padding-left: 40px; padding-right: 40px; padding-top: 48px; padding-bottom: 48px;" bgcolor="#ffffff">
              
              <!-- BASA Header with Logo -->
              <div class="basa-logo-container" style="text-align: center;">
                <a href="${siteUrl}" style="text-decoration: none;">
                  <img src="${logoUrl}" 
                       alt="Business Association of San Antonio" 
                       width="220" 
                       style="line-height: 100%; vertical-align: middle; border: 0; filter: brightness(1.1) contrast(1.1);">
                </a>
                <p style="margin: 12px 0 0 0; font-size: 14px; color: #ffffff; opacity: 0.9; font-weight: 500;">
                  Connecting, growing, and giving back to the San Antonio business community
                </p>
              </div>

              <!-- Event Header -->
              <div style="text-align: center; margin-bottom: 32px;">
                <h1 style="font-size: 32px; font-weight: 700; line-height: 1.2; margin: 0; color: #1B365D;">
                  You're Invited! 🎉
                </h1>
                <p style="font-size: 18px; line-height: 1.5; margin: 16px 0 0 0; color: #64748b;">
                  Join us for an exciting BASA event
                </p>
              </div>

              <!-- Event Details Card -->
              <div style="background: linear-gradient(135deg, #fefbf7 0%, #ffffff 100%); border-radius: 12px; padding: 32px; margin-bottom: 32px; border: 1px solid #e2e8f0; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);">
                <h2 style="font-size: 24px; font-weight: 600; line-height: 1.3; margin: 0 0 24px 0; color: #1B365D; text-align: center;">
                  ${event.title}
                </h2>

                <div style="display: table; width: 100%; margin-bottom: 24px;">
                  <div style="display: table-row;">
                    <div style="display: table-cell; vertical-align: top; padding-right: 16px; width: 50%;">
                      <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 20px; height: 100%; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);">
                        <div style="width: 40px; height: 40px; background: linear-gradient(135deg, #17A2B8 0%, #1391a5 100%); border-radius: 50%; display: flex; align-items: center; justify-content: center; margin-bottom: 12px; box-shadow: 0 2px 8px rgba(23, 162, 184, 0.3);">
                          <span style="font-size: 20px;">📅</span>
                        </div>
                        <h3 style="font-size: 16px; font-weight: 600; margin: 0 0 8px 0; color: #1B365D;">
                          Date & Time
                        </h3>
                        <p style="font-size: 14px; line-height: 1.5; margin: 0; color: #64748b;">
                          ${event.date.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}<br>
                          ${event.time}
                        </p>
                      </div>
                    </div>

                    <div style="display: table-cell; vertical-align: top; padding-left: 16px; width: 50%;">
                      <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 20px; height: 100%; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);">
                        <div style="width: 40px; height: 40px; background: linear-gradient(135deg, #FFD700 0%, #FFC300 100%); border-radius: 50%; display: flex; align-items: center; justify-content: center; margin-bottom: 12px; box-shadow: 0 2px 8px rgba(255, 215, 0, 0.3);">
                          <span style="font-size: 20px;">📍</span>
                        </div>
                        <h3 style="font-size: 16px; font-weight: 600; margin: 0 0 8px 0; color: #1B365D;">
                          Location
                        </h3>
                        <p style="font-size: 14px; line-height: 1.5; margin: 0; color: #64748b;">
                          ${event.location}<br>
                          ${event.address}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                <div style="display: table; width: 100%; margin-bottom: 24px;">
                  <div style="display: table-row;">
                    <div style="display: table-cell; vertical-align: top; padding-right: 16px; width: 50%;">
                      <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 20px; height: 100%; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);">
                        <div style="width: 40px; height: 40px; background: linear-gradient(135deg, #1B365D 0%, #15294d 100%); border-radius: 50%; display: flex; align-items: center; justify-content: center; margin-bottom: 12px; box-shadow: 0 2px 8px rgba(27, 54, 93, 0.3);">
                          <span style="font-size: 20px;">👥</span>
                        </div>
                        <h3 style="font-size: 16px; font-weight: 600; margin: 0 0 8px 0; color: #1B365D;">
                          Capacity
                        </h3>
                        <p style="font-size: 14px; line-height: 1.5; margin: 0; color: #64748b;">
                          ${event.capacity} attendees
                        </p>
                      </div>
                    </div>

                    <div style="display: table-cell; vertical-align: top; padding-left: 16px; width: 50%;">
                      <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 20px; height: 100%; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);">
                        <div style="width: 40px; height: 40px; background: linear-gradient(135deg, #17A2B8 0%, #1391a5 100%); border-radius: 50%; display: flex; align-items: center; justify-content: center; margin-bottom: 12px; box-shadow: 0 2px 8px rgba(23, 162, 184, 0.3);">
                          <span style="font-size: 20px;">💰</span>
                        </div>
                        <h3 style="font-size: 16px; font-weight: 600; margin: 0 0 8px 0; color: #1B365D;">
                          Price
                        </h3>
                        <p style="font-size: 14px; line-height: 1.5; margin: 0; color: #64748b;">
                          $${event.price} per person
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                ${event.description ? `
                <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 20px; margin-bottom: 24px; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);">
                  <h3 style="font-size: 16px; font-weight: 600; margin: 0 0 12px 0; color: #1B365D;">
                    About This Event
                  </h3>
                  <p style="font-size: 14px; line-height: 1.6; margin: 0; color: #64748b;">
                    ${event.description}
                  </p>
                </div>
                ` : ''}
              </div>

              <!-- RSVP Button -->
              <div style="text-align: center; margin-bottom: 32px;">
                <table class="sm-w-full" cellpadding="0" cellspacing="0" role="presentation">
                  <tr>
                    <td align="center">
                      <a href="${event.rsvpUrl}"
                         class="basa-btn-primary sm-block sm-py-16"
                         style="display: inline-block; font-weight: 700; line-height: 1; padding: 20px 40px; color: #ffffff; font-size: 16px; text-decoration: none; border-radius: 8px; background: linear-gradient(135deg, #17A2B8 0%, #1391a5 100%); box-shadow: 0 4px 15px rgba(23, 162, 184, 0.3);">
                        RSVP Now
                      </a>
                    </td>
                  </tr>
                </table>
              </div>

              <!-- Event Actions -->
              <div style="background: linear-gradient(135deg, #1B365D 0%, #15294d 100%); border-radius: 12px; padding: 32px; margin-bottom: 32px; box-shadow: 0 4px 20px rgba(27, 54, 93, 0.15);">
                <h2 style="font-size: 20px; font-weight: 600; line-height: 1.3; margin: 0 0 24px 0; color: #ffffff; text-align: center;">
                  Event Actions
                </h2>

                <div style="text-align: center;">
                  <div style="display: inline-block; margin: 0 8px;">
                    <a href="${event.calendarUrl}"
                       class="basa-text-white basa-hover-underline"
                       style="display: inline-block; padding: 12px 24px; background: rgba(255, 255, 255, 0.1); border: 2px solid rgba(255, 255, 255, 0.3); border-radius: 6px; text-decoration: none; font-weight: 600; font-size: 14px; backdrop-filter: blur(10px);">
                      📅 Add to Calendar
                    </a>
                  </div>

                  <div style="display: inline-block; margin: 0 8px;">
                    <a href="${event.shareUrl}"
                       class="basa-text-white basa-hover-underline"
                       style="display: inline-block; padding: 12px 24px; background: rgba(255, 255, 255, 0.1); border: 2px solid rgba(255, 255, 255, 0.3); border-radius: 6px; text-decoration: none; font-weight: 600; font-size: 14px; backdrop-filter: blur(10px);">
                      📤 Share Event
                    </a>
                  </div>
                </div>
              </div>

              <!-- What to Expect -->
              <div style="margin-bottom: 32px;">
                <h2 style="font-size: 20px; font-weight: 600; line-height: 1.3; margin: 0 0 16px 0; color: #1B365D;">
                  What to Expect
                </h2>
                
                <div style="background: linear-gradient(135deg, #f8fafc 0%, #ffffff 100%); border-radius: 8px; padding: 24px; border: 1px solid #e2e8f0; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);">
                  <ul style="margin: 0; padding-left: 20px; color: #64748b;">
                    <li style="margin-bottom: 8px; font-size: 14px; line-height: 1.5;">Networking with fellow BASA members</li>
                    <li style="margin-bottom: 8px; font-size: 14px; line-height: 1.5;">Professional development opportunities</li>
                    <li style="margin-bottom: 8px; font-size: 14px; line-height: 1.5;">Refreshments and light snacks</li>
                    <li style="margin-bottom: 0; font-size: 14px; line-height: 1.5;">Valuable insights and connections</li>
                  </ul>
                </div>
              </div>

              <!-- Quick Links -->
              <div style="text-align: center; margin-bottom: 32px;">
                <p style="font-size: 16px; line-height: 1.5; margin: 0 0 16px 0; color: #334155;">
                  Explore more BASA events and resources:
                </p>

                <div style="display: inline-block; margin: 0 8px;">
                  <a href="${siteUrl}/events"
                     class="basa-text-teal basa-hover-underline"
                     style="display: inline-block; padding: 12px 24px; background: #ffffff; border: 2px solid #17A2B8; border-radius: 6px; text-decoration: none; font-weight: 600; font-size: 14px; box-shadow: 0 2px 8px rgba(23, 162, 184, 0.1);">
                    All Events
                  </a>
                </div>

                <div style="display: inline-block; margin: 0 8px;">
                  <a href="${siteUrl}/members"
                     class="basa-text-navy basa-hover-underline"
                     style="display: inline-block; padding: 12px 24px; background: #ffffff; border: 2px solid #1B365D; border-radius: 6px; text-decoration: none; font-weight: 600; font-size: 14px; box-shadow: 0 2px 8px rgba(27, 54, 93, 0.1);">
                    Member Directory
                  </a>
                </div>
              </div>

              <!-- Contact Info -->
              <div style="background: linear-gradient(135deg, #f8fafc 0%, #ffffff 100%); border-left: 4px solid #FFD700; padding: 16px; border-radius: 0 8px 8px 0; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);">
                <p style="font-size: 14px; line-height: 1.5; margin: 0; color: #64748b;">
                  <strong>Questions?</strong> Contact us at <a href="mailto:events@businessassociationsa.com" class="basa-text-teal basa-hover-underline" style="text-decoration: none;">events@businessassociationsa.com</a> or call (210) 549-7190.
                </p>
              </div>

              <!-- BASA Footer -->
              <div style="text-align: left; margin-top: 48px;">
                <table style="width: 100%;" cellpadding="0" cellspacing="0" role="presentation">
                  <tr>
                    <td style="padding-bottom: 16px; padding-top: 32px;">
                      <div style="background: linear-gradient(90deg, #1B365D 0%, #17A2B8 50%, #FFD700 100%); height: 2px; line-height: 1px; border-radius: 1px;">&nbsp;</div>
                    </td>
                  </tr>
                </table>

                <div style="background: linear-gradient(135deg, #f8fafc 0%, #ffffff 100%); border-radius: 8px; padding: 24px; margin-top: 16px;">
                  <p style="line-height: 16px; margin: 0; margin-bottom: 8px; color: #1B365D; font-size: 14px; font-weight: 600;">
                    Business Association of San Antonio
                  </p>
                  <p style="line-height: 16px; margin: 0; margin-bottom: 8px; color: #64748b; font-size: 12px;">
                    Connecting, growing, and giving back to the San Antonio business community
                  </p>
                  <p style="line-height: 16px; margin: 0; margin-bottom: 16px; color: #64748b; font-size: 12px;">
                    If you have any questions, reply to this email or contact us at
                    <a href="mailto:info@businessassociationsa.com" class="basa-text-teal basa-hover-underline" style="text-decoration: none;">info@businessassociationsa.com</a>
                  </p>
                  <p style="line-height: 16px; margin: 0; color: #64748b; font-size: 12px;">
                    &copy; ${new Date().getFullYear()} Business Association of San Antonio. All rights reserved.
                  </p>
                </div>
              </div>

            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`
}

// BASA Payment Receipt Email Template
export function generatePaymentReceiptEmailHtml(firstName: string, paymentData: {
  paymentId: string
  amount: number
  currency: string
  cart: Array<{ tierId: string; quantity: number; price: number; name: string }>
  customerInfo: any
  businessInfo: any
  paymentDate: string
}, options: { 
  siteUrl?: string
  logoUrl?: string
} = {}) {
  // Every caller-supplied value is escaped before it meets the markup (2026-09-22 audit, M-A2).
  firstName = escapeHtml(firstName)
  paymentData = {
    ...paymentData,
    paymentId: escapeHtml(String(paymentData.paymentId)),
    currency: escapeHtml(String(paymentData.currency)),
    // Item names come from PaymentIntent metadata, which the client's cart fed.
    cart: paymentData.cart.map(item => ({ ...item, name: escapeHtml(String(item.name ?? '')) })),
  }
  const siteUrl = options.siteUrl || getSiteUrl()
  const logoUrl = options.logoUrl || `${siteUrl}/images/BASA-LOGO.png`
  const paymentDate = new Date(paymentData.paymentDate).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  })
  
  return `
<!DOCTYPE html>
<html xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8">
  <meta http-equiv="x-ua-compatible" content="ie=edge">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="x-apple-disable-message-reformatting">
  <title>BASA Membership Payment Receipt</title>
  
  <style>
    /* BASA Email Styles */
    .basa-gradient-primary {
      background: linear-gradient(135deg, #1B365D 0%, #15294d 100%);
    }
    .basa-gradient-secondary {
      background: linear-gradient(135deg, #FFD700 0%, #FFC300 100%);
    }
    .basa-gradient-accent {
      background: linear-gradient(135deg, #17A2B8 0%, #1391a5 100%);
    }
    .basa-text-navy {
      color: #1B365D;
    }
    .basa-text-gold {
      color: #FFD700;
    }
    .basa-text-teal {
      color: #17A2B8;
    }
    .basa-text-white {
      color: #ffffff;
    }
    .basa-bg-navy {
      background-color: #1B365D;
    }
    .basa-bg-gold {
      background-color: #FFD700;
    }
    .basa-bg-teal {
      background-color: #17A2B8;
    }
    .basa-bg-warm {
      background-color: #fefbf7;
    }
    .basa-bg-light-navy {
      background-color: #f8fafc;
    }
    .basa-border-navy {
      border-color: #1B365D;
    }
    .basa-border-gold {
      border-color: #FFD700;
    }
    .basa-border-teal {
      border-color: #17A2B8;
    }
    .basa-hover-underline:hover {
      text-decoration: underline !important;
    }
    .basa-button {
      display: inline-block;
      padding: 12px 24px;
      background: linear-gradient(135deg, #17A2B8 0%, #1391a5 100%);
      color: white;
      text-decoration: none;
      border-radius: 6px;
      font-weight: 600;
      text-align: center;
    }
    .basa-button:hover {
      background: linear-gradient(135deg, #1391a5 0%, #117a8a 100%);
    }
    .basa-card {
      background: white;
      border-radius: 8px;
      padding: 24px;
      box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
    }
    .basa-divider {
      height: 1px;
      background: linear-gradient(90deg, transparent 0%, #e2e8f0 50%, transparent 100%);
      margin: 24px 0;
    }
    .receipt-table {
      width: 100%;
      border-collapse: collapse;
      margin: 16px 0;
    }
    .receipt-table th,
    .receipt-table td {
      padding: 12px;
      text-align: left;
      border-bottom: 1px solid #e2e8f0;
    }
    .receipt-table th {
      background-color: #f8fafc;
      font-weight: 600;
      color: #1B365D;
    }
    .receipt-table td {
      color: #64748b;
    }
    .total-row {
      font-weight: 600;
      color: #1B365D;
      font-size: 18px;
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <table class="wrapper" style="width: 100%;" cellpadding="0" cellspacing="0" role="presentation">
    <tr>
      <td align="center" style="background-color: #f8fafc; padding: 20px 0;">
        <table class="sm-w-full" style="width: 600px; max-width: 100%;" cellpadding="0" cellspacing="0" role="presentation">
          <tr>
            <td class="basa-card" style="padding: 40px;">
              <!-- Header -->
              <div style="text-align: center; margin-bottom: 32px;">
                <img src="${logoUrl}" alt="BASA Logo" style="height: 60px; width: auto; margin-bottom: 16px;">
                <h1 class="basa-text-navy" style="margin: 0; font-size: 24px; font-weight: 700;">Payment Receipt</h1>
                <p class="basa-text-teal" style="margin: 8px 0 0 0; font-size: 16px;">Business Association of San Antonio</p>
              </div>

              <!-- Success Message -->
              <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 16px; margin-bottom: 24px;">
                <h2 class="basa-text-navy" style="margin: 0 0 8px 0; font-size: 18px;">✅ Payment Successful!</h2>
                <p style="color: #64748b; line-height: 1.6; margin: 0;">
                  Thank you for your membership payment, ${firstName}! Your BASA membership is now active.
                </p>
              </div>

              <!-- Receipt Details -->
              <div style="margin-bottom: 24px;">
                <h3 class="basa-text-navy" style="margin: 0 0 16px 0; font-size: 18px;">Receipt Details</h3>
                <table class="receipt-table">
                  <tr>
                    <th>Payment ID</th>
                    <td>${paymentData.paymentId}</td>
                  </tr>
                  <tr>
                    <th>Date</th>
                    <td>${paymentDate}</td>
                  </tr>
                  <tr>
                    <th>Amount</th>
                    <td>$${paymentData.amount.toFixed(2)} ${paymentData.currency.toUpperCase()}</td>
                  </tr>
                  <tr>
                    <th>Status</th>
                    <td style="color: #059669; font-weight: 600;">Paid</td>
                  </tr>
                </table>
              </div>

              <!-- Membership Details -->
              <div style="margin-bottom: 24px;">
                <h3 class="basa-text-navy" style="margin: 0 0 16px 0; font-size: 18px;">Membership Details</h3>
                <table class="receipt-table">
                  <thead>
                    <tr>
                      <th>Membership Type</th>
                      <th>Quantity</th>
                      <th>Price</th>
                      <th>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${paymentData.cart.map(item => `
                      <tr>
                        <td>${item.name}</td>
                        <td>${item.quantity}</td>
                        <td>$${item.price.toFixed(2)}</td>
                        <td>$${(item.price * item.quantity).toFixed(2)}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                  <tfoot>
                    <tr class="total-row">
                      <td colspan="3" style="text-align: right;">Total:</td>
                      <td>$${paymentData.amount.toFixed(2)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <!-- Next Steps -->
              <div class="basa-card" style="background: #fefbf7; border-left: 4px solid #FFD700; padding: 16px; margin-bottom: 24px;">
                <h3 class="basa-text-navy" style="margin: 0 0 12px 0; font-size: 16px;">🎉 Welcome to BASA!</h3>
                <p style="color: #64748b; line-height: 1.6; margin: 0 0 12px 0; font-size: 14px;">
                  Your membership is now active. Here's what you can do next:
                </p>
                <ul style="color: #64748b; line-height: 1.6; margin: 0; font-size: 14px; padding-left: 20px;">
                  <li>Complete your member profile</li>
                  <li>Browse upcoming events and networking opportunities</li>
                  <li>Connect with other members in our directory</li>
                  <li>Access exclusive business resources</li>
                </ul>
              </div>

              <!-- Action Button -->
              <div style="text-align: center; margin: 32px 0;">
                <a href="${siteUrl}/dashboard" class="basa-button" style="display: inline-block; padding: 12px 24px; background: linear-gradient(135deg, #17A2B8 0%, #1391a5 100%); color: white; text-decoration: none; border-radius: 6px; font-weight: 600;">
                  Access Your Dashboard
                </a>
              </div>

              <!-- Footer -->
              <div class="basa-divider"></div>
              <div style="text-align: center;">
                <p style="color: #64748b; line-height: 1.6; margin: 0 0 8px 0; font-size: 14px;">
                  Connecting, growing, and giving back to the San Antonio business community
                </p>
                <p style="color: #64748b; line-height: 1.6; margin: 0 0 8px 0; font-size: 12px;">
                  If you have any questions, reply to this email or contact us at
                  <a href="mailto:info@businessassociationsa.com" class="basa-text-teal basa-hover-underline" style="text-decoration: none;">info@businessassociationsa.com</a>
                </p>
                <p style="color: #64748b; line-height: 1.6; margin: 0; font-size: 12px;">
                  &copy; ${new Date().getFullYear()} Business Association of San Antonio. All rights reserved.
                </p>
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`
}

// BASA Membership Invitation Email Template
export function generateMembershipInvitationEmailHtml(name: string, tierId: string, options: { 
  siteUrl?: string
  logoUrl?: string
} = {}) {
  // Every caller-supplied value is escaped before it meets the markup (2026-09-22 audit, M-A2).
  name = escapeHtml(name)
  const siteUrl = options.siteUrl || getSiteUrl()
  const logoUrl = options.logoUrl || `${siteUrl}/images/BASA-LOGO.png`
  
  const tierName = tierLabel(tierFromSlug(tierId) ?? (MEMBERSHIP_TIER_VALUES as readonly string[]).find(t => t === tierId) as MembershipTier | undefined)
  
  return `
<!DOCTYPE html>
<html xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8">
  <meta http-equiv="x-ua-compatible" content="ie=edge">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="x-apple-disable-message-reformatting">
  <title>You're Invited to Join BASA</title>
  
  <style>
    /* BASA Email Styles */
    .basa-gradient-primary {
      background: linear-gradient(135deg, #1B365D 0%, #15294d 100%);
    }
    .basa-gradient-secondary {
      background: linear-gradient(135deg, #FFD700 0%, #FFC300 100%);
    }
    .basa-gradient-accent {
      background: linear-gradient(135deg, #17A2B8 0%, #1391a5 100%);
    }
    .basa-text-navy {
      color: #1B365D;
    }
    .basa-text-gold {
      color: #FFD700;
    }
    .basa-text-teal {
      color: #17A2B8;
    }
    .basa-text-white {
      color: #ffffff;
    }
    .basa-bg-navy {
      background-color: #1B365D;
    }
    .basa-bg-gold {
      background-color: #FFD700;
    }
    .basa-bg-teal {
      background-color: #17A2B8;
    }
    .basa-bg-warm {
      background-color: #fefbf7;
    }
    .basa-bg-light-navy {
      background-color: #f8fafc;
    }
    .basa-border-navy {
      border-color: #1B365D;
    }
    .basa-border-gold {
      border-color: #FFD700;
    }
    .basa-border-teal {
      border-color: #17A2B8;
    }
    .basa-hover-underline:hover {
      text-decoration: underline !important;
    }
    .basa-button {
      display: inline-block;
      padding: 12px 24px;
      background: linear-gradient(135deg, #17A2B8 0%, #1391a5 100%);
      color: white;
      text-decoration: none;
      border-radius: 6px;
      font-weight: 600;
      text-align: center;
    }
    .basa-button:hover {
      background: linear-gradient(135deg, #1391a5 0%, #117a8a 100%);
    }
    .basa-card {
      background: white;
      border-radius: 8px;
      padding: 24px;
      box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
    }
    .basa-divider {
      height: 1px;
      background: linear-gradient(90deg, transparent 0%, #e2e8f0 50%, transparent 100%);
      margin: 24px 0;
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <table class="wrapper" style="width: 100%;" cellpadding="0" cellspacing="0" role="presentation">
    <tr>
      <td align="center" style="background-color: #f8fafc; padding: 20px 0;">
        <table class="sm-w-full" style="width: 600px; max-width: 100%;" cellpadding="0" cellspacing="0" role="presentation">
          <tr>
            <td class="basa-card" style="padding: 40px;">
              <!-- Header -->
              <div style="text-align: center; margin-bottom: 32px;">
                <img src="${logoUrl}" alt="BASA Logo" style="height: 60px; width: auto; margin-bottom: 16px;">
                <h1 class="basa-text-navy" style="margin: 0; font-size: 24px; font-weight: 700;">You're Invited!</h1>
                <p class="basa-text-teal" style="margin: 8px 0 0 0; font-size: 16px;">Business Association of San Antonio</p>
              </div>

              <!-- Content -->
              <div style="margin-bottom: 32px;">
                <h2 class="basa-text-navy" style="margin: 0 0 16px 0; font-size: 20px;">Hello ${name},</h2>
                <p style="color: #64748b; line-height: 1.6; margin-bottom: 16px;">
                  You've been invited to join the Business Association of San Antonio (BASA) as a <strong>${tierName}</strong>!
                </p>
                <p style="color: #64748b; line-height: 1.6; margin-bottom: 24px;">
                  BASA is the premier business association in San Antonio, connecting entrepreneurs and business leaders for growth and success. As a member, you'll have access to exclusive networking opportunities, business resources, and a supportive community of professionals.
                </p>
                
                <div style="text-align: center; margin: 32px 0;">
                  <a href="${siteUrl}/membership/join" class="basa-button" style="display: inline-block; padding: 12px 24px; background: linear-gradient(135deg, #17A2B8 0%, #1391a5 100%); color: white; text-decoration: none; border-radius: 6px; font-weight: 600;">
                    Accept Invitation
                  </a>
                </div>
              </div>

              <!-- Benefits -->
              <div class="basa-card" style="background: #fefbf7; border-left: 4px solid #FFD700; padding: 16px; margin-bottom: 24px;">
                <h3 class="basa-text-navy" style="margin: 0 0 12px 0; font-size: 16px;">🌟 Member Benefits</h3>
                <ul style="color: #64748b; line-height: 1.6; margin: 0; font-size: 14px; padding-left: 20px;">
                  <li>Exclusive networking events and mixers</li>
                  <li>Business directory listing</li>
                  <li>Access to member-only resources</li>
                  <li>Professional development opportunities</li>
                  <li>Community service and giving back</li>
                </ul>
              </div>

              <!-- Footer -->
              <div class="basa-divider"></div>
              <div style="text-align: center;">
                <p style="color: #64748b; line-height: 1.6; margin: 0 0 8px 0; font-size: 14px;">
                  Connecting, growing, and giving back to the San Antonio business community
                </p>
                <p style="color: #64748b; line-height: 1.6; margin: 0 0 8px 0; font-size: 12px;">
                  If you have any questions, reply to this email or contact us at
                  <a href="mailto:info@businessassociationsa.com" class="basa-text-teal basa-hover-underline" style="text-decoration: none;">info@businessassociationsa.com</a>
                </p>
                <p style="color: #64748b; line-height: 1.6; margin: 0; font-size: 12px;">
                  &copy; ${new Date().getFullYear()} Business Association of San Antonio. All rights reserved.
                </p>
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`
} 

// BASA Contact Form Email Template
export function generateContactFormEmailHtml(contact: {
  firstName: string
  lastName: string
  email: string
  phone?: string
  company?: string
  subject: string
  message: string
  preferredContact: string
  membershipInterest: boolean
}, options: { 
  siteUrl?: string
  logoUrl?: string
  ipAddress?: string
  userAgent?: string
  referrer?: string
} = {}) {
  // Every caller-supplied value is escaped before it meets the markup (2026-09-22 audit, M-A2).
  // The contact form is public, and this lands in the staff inbox.
  contact = {
    ...contact,
    firstName: escapeHtml(contact.firstName),
    lastName: escapeHtml(contact.lastName),
    email: escapeHtml(contact.email),
    phone: contact.phone === undefined ? undefined : escapeHtml(contact.phone),
    company: contact.company === undefined ? undefined : escapeHtml(contact.company),
    subject: escapeHtml(contact.subject),
    message: escapeHtml(contact.message),
    preferredContact: escapeHtml(contact.preferredContact),
  }
  options = {
    ...options,
    ipAddress: options.ipAddress && escapeHtml(options.ipAddress),
    userAgent: options.userAgent && escapeHtml(options.userAgent),
    referrer: options.referrer && escapeHtml(options.referrer),
  }
  const siteUrl = options.siteUrl || getSiteUrl()
  const logoUrl = options.logoUrl || `${siteUrl}/images/BASA-LOGO.png`
  const submissionDate = new Date()
  
  return `
<!DOCTYPE html>
<html xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8">
  <meta http-equiv="x-ua-compatible" content="ie=edge">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="x-apple-disable-message-reformatting">
  <title>New Contact Form Submission - ${contact.subject}</title>
  
  <style>
    /* BASA Email Styles */
    .basa-gradient-primary {
      background: linear-gradient(135deg, #1B365D 0%, #15294d 100%);
    }
    .basa-gradient-secondary {
      background: linear-gradient(135deg, #FFD700 0%, #FFC300 100%);
    }
    .basa-gradient-accent {
      background: linear-gradient(135deg, #17A2B8 0%, #1391a5 100%);
    }
    .basa-text-navy {
      color: #1B365D;
    }
    .basa-text-gold {
      color: #FFD700;
    }
    .basa-text-teal {
      color: #17A2B8;
    }
    .basa-text-white {
      color: #ffffff;
    }
    .basa-bg-navy {
      background-color: #1B365D;
    }
    .basa-bg-gold {
      background-color: #FFD700;
    }
    .basa-bg-teal {
      background-color: #17A2B8;
    }
    .basa-bg-warm {
      background-color: #fefbf7;
    }
    .basa-bg-light-navy {
      background-color: #f8fafc;
    }
    .basa-border-navy {
      border-color: #1B365D;
    }
    .basa-border-gold {
      border-color: #FFD700;
    }
    .basa-border-teal {
      border-color: #17A2B8;
    }
    .basa-hover-underline:hover {
      text-decoration: underline !important;
    }
    .basa-button {
      display: inline-block;
      padding: 12px 24px;
      background: linear-gradient(135deg, #17A2B8 0%, #1391a5 100%);
      color: white;
      text-decoration: none;
      border-radius: 6px;
      font-weight: 600;
      text-align: center;
    }
    .basa-button:hover {
      background: linear-gradient(135deg, #1391a5 0%, #117a8a 100%);
    }
    .basa-card {
      background: white;
      border-radius: 8px;
      padding: 24px;
      box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
    }
    .basa-divider {
      height: 1px;
      background: linear-gradient(90deg, transparent 0%, #e2e8f0 50%, transparent 100%);
      margin: 24px 0;
    }
    .contact-info {
      background: #f8fafc;
      border-radius: 8px;
      padding: 16px;
      margin: 16px 0;
    }
    .contact-field {
      margin-bottom: 12px;
    }
    .contact-label {
      font-weight: 600;
      color: #1B365D;
      font-size: 14px;
    }
    .contact-value {
      color: #64748b;
      font-size: 14px;
      margin-top: 4px;
    }
    .message-content {
      background: #fefbf7;
      border-left: 4px solid #FFD700;
      padding: 16px;
      margin: 16px 0;
      border-radius: 0 8px 8px 0;
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <table class="wrapper" style="width: 100%;" cellpadding="0" cellspacing="0" role="presentation">
    <tr>
      <td align="center" style="background-color: #f8fafc; padding: 20px 0;">
        <table class="sm-w-full" style="width: 600px; max-width: 100%;" cellpadding="0" cellspacing="0" role="presentation">
          <tr>
            <td class="basa-card" style="padding: 40px;">
              <!-- Header -->
              <div style="text-align: center; margin-bottom: 32px;">
                <img src="${logoUrl}" alt="BASA Logo" style="height: 60px; width: auto; margin-bottom: 16px;">
                <h1 class="basa-text-navy" style="margin: 0; font-size: 24px; font-weight: 700;">New Contact Form Submission</h1>
                <p class="basa-text-teal" style="margin: 8px 0 0 0; font-size: 16px;">Business Association of San Antonio</p>
              </div>

              <!-- Subject -->
              <div style="margin-bottom: 24px;">
                <h2 class="basa-text-navy" style="margin: 0 0 16px 0; font-size: 20px;">Subject: ${contact.subject}</h2>
                <p style="color: #64748b; line-height: 1.6; margin: 0; font-size: 14px;">
                  Submitted on ${submissionDate.toLocaleDateString()} at ${submissionDate.toLocaleTimeString()}
                </p>
              </div>

              <!-- Contact Information -->
              <div class="contact-info">
                <h3 class="basa-text-navy" style="margin: 0 0 16px 0; font-size: 16px;">Contact Information</h3>
                
                <div class="contact-field">
                  <div class="contact-label">Name:</div>
                  <div class="contact-value">${contact.firstName} ${contact.lastName}</div>
                </div>
                
                <div class="contact-field">
                  <div class="contact-label">Email:</div>
                  <div class="contact-value">
                    <a href="mailto:${contact.email}" class="basa-text-teal basa-hover-underline" style="text-decoration: none;">${contact.email}</a>
                  </div>
                </div>
                
                ${contact.phone ? `
                <div class="contact-field">
                  <div class="contact-label">Phone:</div>
                  <div class="contact-value">
                    <a href="tel:${contact.phone}" class="basa-text-teal basa-hover-underline" style="text-decoration: none;">${contact.phone}</a>
                  </div>
                </div>
                ` : ''}
                
                ${contact.company ? `
                <div class="contact-field">
                  <div class="contact-label">Company:</div>
                  <div class="contact-value">${contact.company}</div>
                </div>
                ` : ''}
                
                <div class="contact-field">
                  <div class="contact-label">Preferred Contact Method:</div>
                  <div class="contact-value">${contact.preferredContact === 'email' ? 'Email' : 'Phone'}</div>
                </div>
                
                <div class="contact-field">
                  <div class="contact-label">Membership Interest:</div>
                  <div class="contact-value">${contact.membershipInterest ? 'Yes' : 'No'}</div>
                </div>
              </div>

              <!-- Message -->
              <div class="message-content">
                <h3 class="basa-text-navy" style="margin: 0 0 12px 0; font-size: 16px;">Message:</h3>
                <p style="color: #64748b; line-height: 1.6; margin: 0; font-size: 14px; white-space: pre-wrap;">${contact.message}</p>
              </div>

              <!-- Technical Details -->
              ${options.ipAddress || options.userAgent || options.referrer ? `
              <div class="basa-card" style="background: #f1f5f9; border-left: 4px solid #17A2B8; padding: 16px; margin-top: 24px;">
                <h3 class="basa-text-navy" style="margin: 0 0 12px 0; font-size: 14px;">Technical Details</h3>
                ${options.ipAddress ? `<p style="color: #64748b; line-height: 1.6; margin: 0 0 8px 0; font-size: 12px;"><strong>IP Address:</strong> ${options.ipAddress}</p>` : ''}
                ${options.userAgent ? `<p style="color: #64748b; line-height: 1.6; margin: 0 0 8px 0; font-size: 12px;"><strong>User Agent:</strong> ${options.userAgent}</p>` : ''}
                ${options.referrer ? `<p style="color: #64748b; line-height: 1.6; margin: 0; font-size: 12px;"><strong>Referrer:</strong> ${options.referrer}</p>` : ''}
              </div>
              ` : ''}

              <!-- Action Buttons -->
              <div style="text-align: center; margin: 32px 0;">
                <a href="mailto:${contact.email}" class="basa-button" style="display: inline-block; padding: 12px 24px; background: linear-gradient(135deg, #17A2B8 0%, #1391a5 100%); color: white; text-decoration: none; border-radius: 6px; font-weight: 600; margin-right: 12px;">
                  Reply to ${contact.firstName}
                </a>
                ${contact.phone ? `
                <a href="tel:${contact.phone}" class="basa-button" style="display: inline-block; padding: 12px 24px; background: linear-gradient(135deg, #1B365D 0%, #15294d 100%); color: white; text-decoration: none; border-radius: 6px; font-weight: 600;">
                  Call ${contact.firstName}
                </a>
                ` : ''}
              </div>

              <!-- Footer -->
              <div class="basa-divider"></div>
              <div style="text-align: center;">
                <p style="color: #64748b; line-height: 1.6; margin: 0 0 8px 0; font-size: 14px;">
                  Connecting, growing, and giving back to the San Antonio business community
                </p>
                <p style="color: #64748b; line-height: 1.6; margin: 0 0 8px 0; font-size: 12px;">
                  This email was sent from the BASA contact form. Reply directly to respond to the sender.
                </p>
                <p style="color: #64748b; line-height: 1.6; margin: 0; font-size: 12px;">
                  &copy; ${new Date().getFullYear()} Business Association of San Antonio. All rights reserved.
                </p>
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`
}

// BASA Admin Created Welcome Email Template
/**
 * A shared shell for the renewal notices.
 *
 * Every generator above this point carries its own copy of the full document -
 * doctype, head, the same inline style block, header, footer - which is why the
 * module is 2,200 lines. Two more copies would have added another 340. These two
 * share one shell instead. The older templates are left alone deliberately:
 * rewriting eleven live emails is a different change from adding two, and it
 * belongs with whoever is willing to re-test all of them.
 */
function renderNoticeEmail(options: {
  title: string
  preheader: string
  heading: string
  bodyHtml: string
  ctaLabel: string
  ctaUrl: string
  accent: string
  siteUrl: string
  logoUrl: string
}): string {
  const year = new Date().getFullYear()
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="color-scheme" content="light only">
  <meta name="supported-color-schemes" content="light only">
  <title>${escapeHtml(options.title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <!-- Preview text: shown in the inbox list beside the subject. -->
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(options.preheader)}</div>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f5f7;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background-color:#ffffff;border-radius:8px;overflow:hidden;">
          <tr>
            <!-- Plain white header, no gradient: the logo has dark text, so it must never sit on a background a mail client could drop. -->
            <td bgcolor="#ffffff" style="background-color:#ffffff;padding:24px 32px 20px;text-align:center;">
              <img src="${options.logoUrl}" alt="BASA - Business Association of San Antonio" width="130" style="display:block;margin:0 auto;width:130px;max-width:130px;height:auto;border:0;">
            </td>
          </tr>
          <tr>
            <td bgcolor="${options.accent}" style="height:6px;background-color:${options.accent};font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#1B365D;">${escapeHtml(options.heading)}</h1>
              ${options.bodyHtml}
              <table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px 0 8px;">
                <tr>
                  <td style="background-color:#1B365D;border-radius:6px;">
                    <a href="${options.ctaUrl}" style="display:inline-block;padding:13px 28px;color:#ffffff;font-weight:600;font-size:15px;text-decoration:none;">${escapeHtml(options.ctaLabel)}</a>
                  </td>
                </tr>
              </table>
              <p style="margin:16px 0 0;font-size:13px;color:#6b7280;">
                If the button does not work, copy this link into your browser:<br>
                <a href="${options.ctaUrl}" style="color:#17A2B8;word-break:break-all;">${options.ctaUrl}</a>
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px;background-color:#f9fafb;border-top:1px solid #e5e7eb;text-align:center;">
              <p style="margin:0 0 6px;font-size:13px;color:#6b7280;">Business Association of San Antonio</p>
              <p style="margin:0;font-size:12px;color:#9ca3af;">
                <a href="${options.siteUrl}" style="color:#17A2B8;text-decoration:none;">${options.siteUrl.replace(/^https?:\/\//, '')}</a>
                &nbsp;&middot;&nbsp; &copy; ${year} BASA
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

/** Member names and business names reach these templates unescaped otherwise. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function formatRenewalDate(date: Date): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago', weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
  }).format(date)
}

export function generateMembershipRenewalReminderEmailHtml(
  firstName: string,
  renewalDate: Date,
  daysRemaining: number,
  options: { siteUrl?: string; logoUrl?: string } = {}
): string {
  const siteUrl = options.siteUrl || getSiteUrl()
  const logoUrl = options.logoUrl || `${siteUrl}/images/BASA-LOGO.png`
  const when = daysRemaining <= 1
    ? (daysRemaining === 1 ? 'tomorrow' : 'today')
    : `in ${daysRemaining} days`

  return renderNoticeEmail({
    title: 'Your BASA membership is due for renewal',
    preheader: `Your membership renews ${when}, on ${formatRenewalDate(renewalDate)}.`,
    heading: `Your BASA membership renews ${when}`,
    accent: '#FFD700',
    siteUrl,
    logoUrl,
    // While online sales are off, the button reaches the office instead of a wizard that would only say the same.
    ctaLabel: MEMBERSHIP_SALES_ENABLED ? 'Renew my membership' : `Email the office to renew`,
    ctaUrl: MEMBERSHIP_SALES_ENABLED ? `${siteUrl}/membership/join` : `mailto:${OFFICE_CONTACT.email}?subject=BASA%20membership%20renewal`,
    bodyHtml: `
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151;">Hi ${escapeHtml(firstName)},</p>
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151;">
                Your BASA membership ends on <strong style="color:#1B365D;">${formatRenewalDate(renewalDate)}</strong>.
                Renewing keeps your member rate on every event, your place in the member directory, and your member benefits running without a gap.
              </p>${MEMBERSHIP_SALES_ENABLED ? '' : `
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151;">
                Renewals are handled by the BASA office for now: call ${OFFICE_CONTACT.name} at <strong>${OFFICE_CONTACT.phone}</strong> or email <a href="mailto:${OFFICE_CONTACT.email}" style="color:#1B365D;">${OFFICE_CONTACT.email}</a>. Digital membership purchase and account management are coming soon.
              </p>`}
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151;">
                There is no automatic charge - BASA memberships are renewed by hand each year, so nothing happens unless you renew.
              </p>`,
  })
}

export function generateMembershipExpiredEmailHtml(
  firstName: string,
  renewalDate: Date,
  options: { siteUrl?: string; logoUrl?: string } = {}
): string {
  const siteUrl = options.siteUrl || getSiteUrl()
  const logoUrl = options.logoUrl || `${siteUrl}/images/BASA-LOGO.png`

  return renderNoticeEmail({
    title: 'Your BASA membership has ended',
    preheader: `Your membership ended on ${formatRenewalDate(renewalDate)}. You can pick it back up any time.`,
    heading: 'Your BASA membership has ended',
    accent: '#17A2B8',
    siteUrl,
    logoUrl,
    ctaLabel: MEMBERSHIP_SALES_ENABLED ? 'Rejoin BASA' : 'Email the office to rejoin',
    ctaUrl: MEMBERSHIP_SALES_ENABLED ? `${siteUrl}/membership/join` : `mailto:${OFFICE_CONTACT.email}?subject=BASA%20membership`,
    bodyHtml: `
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151;">Hi ${escapeHtml(firstName)},</p>
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151;">
                Your BASA membership ended on <strong style="color:#1B365D;">${formatRenewalDate(renewalDate)}</strong>.
                You are always welcome at BASA events - tickets are now at the non-member rate, and your listing has come out of the member directory.
              </p>
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151;">
                Rejoining takes a couple of minutes and puts everything back as it was.
                If you meant to renew and something got in the way, reply to this email and we will sort it out.${MEMBERSHIP_SALES_ENABLED ? '' : ` You can also call ${OFFICE_CONTACT.name} at <strong>${OFFICE_CONTACT.phone}</strong> or email <a href="mailto:${OFFICE_CONTACT.email}" style="color:#1B365D;">${OFFICE_CONTACT.email}</a>; memberships are handled by the office for now.`}
              </p>`,
  })
}

export interface MembershipWelcomeDetails {
  tierLabel: string
  amountCents: number
  renewalDate: Date
  /** Set-password link for an account that has never been signed in to; null otherwise. */
  setupUrl: string | null
}

export function generateMembershipWelcomeEmailHtml(
  firstName: string,
  email: string,
  details: MembershipWelcomeDetails,
  options: { siteUrl?: string; logoUrl?: string } = {}
): string {
  const siteUrl = options.siteUrl || getSiteUrl()
  const logoUrl = options.logoUrl || `${siteUrl}/images/BASA-LOGO.png`
  const amount = `$${(details.amountCents / 100).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`
  const renews = formatRenewalDate(details.renewalDate)

  return renderNoticeEmail({
    title: 'Welcome to BASA',
    preheader: `Your ${details.tierLabel} membership is active. It renews on ${renews}.`,
    heading: `Welcome to BASA${firstName ? `, ${firstName}` : ''}!`,
    accent: '#FFD700',
    siteUrl,
    logoUrl,
    ctaLabel: details.setupUrl ? 'Set up my account' : 'Go to my dashboard',
    ctaUrl: details.setupUrl ?? `${siteUrl}/dashboard/membership`,
    bodyHtml: `
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151;">Hi ${escapeHtml(firstName || 'there')},</p>
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151;">
                Thank you for joining the Business Association of San Antonio. Your <strong style="color:#1B365D;">${escapeHtml(details.tierLabel)}</strong> membership is active now.
              </p>
              <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px;font-size:14px;color:#374151;">
                <tr><td style="padding:2px 16px 2px 0;color:#6b7280;">Paid today</td><td><strong>${amount}</strong></td></tr>
                <tr><td style="padding:2px 16px 2px 0;color:#6b7280;">Renews on</td><td><strong>${renews}</strong> at the same price</td></tr>
              </table>
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151;">
                Your membership renews automatically each year until you cancel. You can update your card or cancel any time from your member dashboard, and a cancelled membership stays active until the end of the year you paid for.
              </p>${details.setupUrl ? `
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151;">
                Your sign-in email is <strong>${escapeHtml(email)}</strong>. Use the button below to choose a password; the link works for ${INVITATION_LINK_DAYS} days. After that, use <em>Forgot password</em> on the sign-in page to get a new one.
              </p>` : ''}
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151;">
                ${OFFICE_CONTACT.name} from the BASA office will be in touch about your Bundle Bag, name badge and directory listing. Questions? Call <strong>${OFFICE_CONTACT.phone}</strong> or email <a href="mailto:${OFFICE_CONTACT.email}" style="color:#1B365D;">${OFFICE_CONTACT.email}</a>.
              </p>`,
  })
}

export async function sendMembershipWelcomeEmail(email: string, firstName: string, details: MembershipWelcomeDetails): Promise<void> {
  await sendEmail(email, `Welcome to BASA: your ${details.tierLabel} membership is active`, generateMembershipWelcomeEmailHtml(firstName, email, details))
}

export async function sendMembershipRenewalReminderEmail(
  email: string,
  firstName: string,
  renewalDate: Date,
  daysRemaining: number,
  options: { siteUrl?: string; logoUrl?: string; fromName?: string } = {}
) {
  try {
    const html = generateMembershipRenewalReminderEmailHtml(firstName, renewalDate, daysRemaining, options)
    const subject = daysRemaining <= 1
      ? 'Your BASA membership renews tomorrow'
      : `Your BASA membership renews in ${daysRemaining} days`
    const response = await sendEmail(email, subject, html, { fromName: options.fromName })
    return { success: true, messageId: response.id }
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' }
  }
}

export async function sendMembershipExpiredEmail(
  email: string,
  firstName: string,
  renewalDate: Date,
  options: { siteUrl?: string; logoUrl?: string; fromName?: string } = {}
) {
  try {
    const html = generateMembershipExpiredEmailHtml(firstName, renewalDate, options)
    const response = await sendEmail(email, 'Your BASA membership has ended', html, { fromName: options.fromName })
    return { success: true, messageId: response.id }
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' }
  }
}

// ---------------------------------------------------------------------------
// Event ticket confirmation (#159)
// ---------------------------------------------------------------------------

import type { Ticket } from '@/lib/tickets'
import { formatEventWhen, formatEventWhere, ticketAttendees, ticketUrl } from '@/lib/tickets'

/**
 * Sent once, from the Stripe webhook, when an event payment succeeds. Carries the
 * ticket link, the QR code (as a hosted PNG - mail clients drop inline SVG and
 * data: URIs), what was bought, and the event as an .ics attachment.
 */
export interface PendingMemberRate {
  heldCents: number
  memberCents: number
  deadlineAt: Date
}

const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`
const decisionDate = (d: Date) =>
  new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'America/Chicago' }).format(d)

export async function sendEventTicketEmail(t: Ticket, options: { pendingMemberRate?: PendingMemberRate } = {}): Promise<void> {
  const pending = options.pendingMemberRate
  const siteUrl = getSiteUrl()
  const when = formatEventWhen(t.event.startDate, t.event.endDate)
  const where = formatEventWhere(t.event)
  const link = ticketUrl(t.ticketToken!)
  const attendees = ticketAttendees(t)
  const lines = t.items.map(i => `<tr><td style="padding:4px 0;color:#374151;">${i.quantity} × ${escapeHtml(i.ticketTier.name)}</td><td style="padding:4px 0;text-align:right;color:#374151;">$${(Number(i.unitPrice) * i.quantity).toFixed(2)}</td></tr>`).join('')

  const html = renderNoticeEmail({
    title: `Your ticket: ${t.event.title}`,
    preheader: `${when.date}, ${when.time} · ${t.ticketCount} ticket${t.ticketCount === 1 ? '' : 's'}`,
    heading: `You're registered for ${t.event.title}`,
    accent: '#17A2B8',
    siteUrl,
    logoUrl: `${siteUrl}/images/logos/basa-logo-email.png`,
    ctaLabel: 'View and print your ticket',
    ctaUrl: link,
    bodyHtml: `
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151;">Hi ${escapeHtml(t.name.split(' ')[0] || t.name)},</p>
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151;">Thanks for registering. Here is everything you need for the day.</p>
              <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 14px;font-size:15px;">
                <tr><td style="padding:4px 0;color:#6b7280;width:90px;">When</td><td style="padding:4px 0;color:#111827;"><strong>${when.date}</strong><br>${when.time}</td></tr>
                <tr><td style="padding:4px 0;color:#6b7280;">Where</td><td style="padding:4px 0;color:#111827;">${escapeHtml(where)}</td></tr>
              </table>
              <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 6px;font-size:15px;border-top:1px solid #e5e7eb;padding-top:8px;">
                ${lines}
                <tr><td style="padding:6px 0;color:#111827;font-weight:700;border-top:1px solid #e5e7eb;">${pending ? 'Card hold' : 'Total'}</td><td style="padding:6px 0;text-align:right;color:#111827;font-weight:700;border-top:1px solid #e5e7eb;">$${Number(t.totalAmount).toFixed(2)}</td></tr>
              </table>
              ${pending ? `<p style="margin:0 0 14px;padding:12px 14px;background:#fff7e6;border:1px solid #f5d38a;border-radius:6px;font-size:14px;line-height:1.6;color:#374151;"><strong>Member rate pending.</strong> Your card has a hold of ${dollars(pending.heldCents)}, not a charge. We are verifying your BASA membership: once we do, you will be charged only ${dollars(pending.memberCents)} and the rest of the hold is released. If we cannot verify your membership by ${decisionDate(pending.deadlineAt)}, you will be charged the non-member rate of ${dollars(pending.heldCents)}. Your ticket is valid either way.</p>` : ''}
              ${attendees.length ? `<p style="margin:0 0 14px;font-size:14px;color:#374151;"><strong>Attendees:</strong> ${attendees.map(a => escapeHtml(a.name)).join(', ')}</p>` : ''}
              <p style="margin:18px 0 6px;font-size:15px;line-height:1.6;color:#374151;">Show this code at the door, or print the ticket from the link below:</p>
              <p style="margin:0 0 14px;text-align:center;"><a href="${link}"><img src="${link}/qr.png" width="180" height="180" alt="Your ticket QR code" style="display:inline-block;border:1px solid #e5e7eb;border-radius:8px;"></a></p>
              <p style="margin:0 0 14px;font-size:13px;line-height:1.6;color:#6b7280;">A calendar file is attached. Questions: reply to this email or call (210) 549-7190.</p>`,
  })

  // Loaded here rather than at the top: @/lib/ics pulls in sanitize-html, which is
  // ESM-only and would stop this whole module from loading under jest's CJS transform
  // (the webhook integration suite imports this file).
  const { buildCalendar, icsFilename } = await import('@/lib/ics')
  const ics = buildCalendar([{
    id: t.event.id, slug: t.event.slug, title: t.event.title, description: t.event.description,
    startDate: t.event.startDate, endDate: t.event.endDate, location: t.event.location,
    address: t.event.address, city: t.event.city, state: t.event.state, zipCode: t.event.zipCode,
    category: t.event.category, status: t.event.status, updatedAt: t.event.updatedAt,
  }], { origin: siteUrl, calendarName: 'BASA Events' })

  await sendEmail(t.email, `Your ticket: ${t.event.title}`, html, {
    attachments: [{ filename: icsFilename(t.event.slug), data: Buffer.from(ics, 'utf8'), contentType: 'text/calendar; charset=utf-8; method=PUBLISH' }],
  })
}

// ---------------------------------------------------------------------------
// Member-rate verification
// ---------------------------------------------------------------------------

export interface MemberRateRequestEmail {
  requestId: string
  buyerName: string
  buyerEmail: string
  company: string | null
  phone: string | null
  eventTitle: string
  tickets: number
  heldCents: number
  memberCents: number
  deadlineAt: Date
}

/** To every active admin, when a guest's card is authorized for a member-rate request. */
export async function sendMemberRateRequestAdminEmail(to: string[], r: MemberRateRequestEmail): Promise<void> {
  const siteUrl = getSiteUrl()
  const url = `${siteUrl}/admin/member-rate-requests/${r.requestId}`
  const row = (label: string, value: string) =>
    `<tr><td style="padding:4px 0;color:#6b7280;width:130px;vertical-align:top;">${label}</td><td style="padding:4px 0;color:#111827;">${value}</td></tr>`
  const html = renderNoticeEmail({
    title: `Verify a member: ${r.buyerName}`,
    preheader: `${r.buyerName} asked for the member rate for ${r.eventTitle}`,
    heading: 'Is this person a BASA member?',
    accent: '#F5B400',
    siteUrl,
    logoUrl: `${siteUrl}/images/logos/basa-logo-email.png`,
    ctaLabel: 'Review and approve or deny',
    ctaUrl: url,
    bodyHtml: `
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151;">Someone bought tickets at the member rate without signing in as a member. Their card is on hold for the non-member price until one of you decides.</p>
              <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 14px;font-size:15px;">
                ${row('Name', `<strong>${escapeHtml(r.buyerName)}</strong>`)}
                ${row('Email', escapeHtml(r.buyerEmail))}
                ${r.company ? row('Company', escapeHtml(r.company)) : ''}
                ${r.phone ? row('Phone', escapeHtml(r.phone)) : ''}
                ${row('Event', escapeHtml(r.eventTitle))}
                ${row('Tickets', String(r.tickets))}
                ${row('If approved', `charged <strong>${dollars(r.memberCents)}</strong> (member rate)`)}
                ${row('If denied', `charged <strong>${dollars(r.heldCents)}</strong> (non-member rate)`)}
              </table>
              <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#374151;">If nobody decides by <strong>${decisionDate(r.deadlineAt)}</strong>, they are charged the non-member rate automatically, before the card hold expires. You will need to sign in.</p>`,
  })
  // One message per admin: sendEmail takes a single recipient, and each admin
  // should be able to reply without copying the other.
  for (const address of to) {
    await sendEmail(address, `Verify a member: ${r.buyerName} (${r.eventTitle})`, html)
  }
}

/** To the buyer, once an admin decides or the deadline passes. */
export async function sendMemberRateDecisionEmail(
  to: string,
  d: { buyerName: string; eventTitle: string; outcome: 'APPROVED' | 'DENIED' | 'EXPIRED'; chargedCents: number; ticketLink: string | null }
): Promise<void> {
  const siteUrl = getSiteUrl()
  const first = escapeHtml(d.buyerName.split(' ')[0] || d.buyerName)
  const approved = d.outcome === 'APPROVED'
  const body = approved
    ? `We verified your BASA membership. You have been charged the member rate of <strong>${dollars(d.chargedCents)}</strong>, and the rest of the hold on your card has been released.`
    : d.outcome === 'DENIED'
      ? `We were not able to verify a BASA membership for you, so you have been charged the non-member rate of <strong>${dollars(d.chargedCents)}</strong>. If you think this is a mistake, reply to this email or call (210) 549-7190.`
      : `We were not able to verify your membership in time, so you have been charged the non-member rate of <strong>${dollars(d.chargedCents)}</strong>. If you are a member, reply to this email or call (210) 549-7190 and we will sort it out.`
  const html = renderNoticeEmail({
    title: approved ? 'Member rate confirmed' : 'About your member rate request',
    preheader: approved ? `Charged ${dollars(d.chargedCents)} for ${d.eventTitle}` : `Charged the non-member rate for ${d.eventTitle}`,
    heading: approved ? 'Your member rate is confirmed' : 'About your member rate request',
    accent: approved ? '#10b981' : '#17A2B8',
    siteUrl,
    logoUrl: `${siteUrl}/images/logos/basa-logo-email.png`,
    ctaLabel: 'View your ticket',
    ctaUrl: d.ticketLink ?? `${siteUrl}/events`,
    bodyHtml: `
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151;">Hi ${first},</p>
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151;">${body}</p>
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151;">Your ticket for <strong>${escapeHtml(d.eventTitle)}</strong> is unchanged.</p>`,
  })
  await sendEmail(to, approved ? `Member rate confirmed: ${d.eventTitle}` : `Your ticket for ${d.eventTitle}`, html)
}

// ---------------------------------------------------------------------------
// Member account invitation
// ---------------------------------------------------------------------------

/** How long an invitation link works. A claim link from "Forgot password" lasts an hour. */
export const INVITATION_LINK_DAYS = 7

/**
 * Sent by an admin to an active member whose account has never had a password
 * (imported from WordPress, or created by staff). Same token mechanics as an
 * account claim, but a week to act on it, and wording for someone who did not ask.
 */
export function generateMemberInvitationEmailHtml(firstName: string, email: string, setupUrl: string): string {
  const siteUrl = getSiteUrl()
  const first = escapeHtml(firstName || 'there')
  return renderNoticeEmail({
    title: 'Your BASA member account is ready',
    preheader: 'Set a password to register for events at the member rate.',
    heading: 'Your BASA member account is ready',
    accent: '#17A2B8',
    siteUrl,
    logoUrl: `${siteUrl}/images/logos/basa-logo-email.png`,
    ctaLabel: 'Set my password',
    ctaUrl: setupUrl,
    bodyHtml: `
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151;">Hi ${first},</p>
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151;">BASA has moved to a new website at <a href="${siteUrl}" style="color:#17A2B8;">${siteUrl.replace(/^https?:\/\//, '')}</a>, and as a BASA member you have an account there.</p>
              <p style="margin:0 0 8px;font-size:15px;line-height:1.6;color:#374151;">Once you set a password and sign in, you can:</p>
              <ul style="margin:0 0 14px;padding-left:20px;font-size:15px;line-height:1.7;color:#374151;">
                <li>register for BASA events at the <strong>member rate</strong>, with no extra steps</li>
                <li>see your tickets and your membership in one place</li>
              </ul>
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151;">Your sign-in email is <strong>${escapeHtml(email)}</strong>. The button below lets you choose a password; it works for ${INVITATION_LINK_DAYS} days. After that, use <em>Forgot password</em> on the sign-in page to get a new link.</p>
              <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#6b7280;">Not expecting this, or think it reached the wrong person? Reply to this email or call (210) 549-7190.</p>`,
  })
}

export async function sendMemberInvitationEmail(email: string, firstName: string, setupUrl: string): Promise<void> {
  await sendEmail(email, 'Your BASA member account is ready', generateMemberInvitationEmailHtml(firstName, email, setupUrl))
}

// ---------------------------------------------------------------------------
// Email change (2026-09-22 audit, M-A8)
// ---------------------------------------------------------------------------

export const EMAIL_CHANGE_LINK_HOURS = 24

/** To the NEW address: the change happens only when this link is used. */
export async function sendEmailChangeConfirmationEmail(newEmail: string, firstName: string, confirmUrl: string): Promise<void> {
  const siteUrl = getSiteUrl()
  const html = renderNoticeEmail({
    title: 'Confirm your new email address',
    preheader: 'Confirm this address for your BASA account.',
    heading: 'Confirm your new email address',
    accent: '#17A2B8',
    siteUrl,
    logoUrl: `${siteUrl}/images/logos/basa-logo-email.png`,
    ctaLabel: 'Confirm this email address',
    ctaUrl: confirmUrl,
    bodyHtml: `
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151;">Hi ${escapeHtml(firstName || 'there')},</p>
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151;">Someone asked to change the email address on a BASA account to <strong>${escapeHtml(newEmail)}</strong>. If that was you, confirm it with the button below. The link works for ${EMAIL_CHANGE_LINK_HOURS} hours. After confirming, you sign in with this address.</p>
              <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#6b7280;">If you did not ask for this, ignore this email: nothing changes unless the link is used.</p>`,
  })
  await sendEmail(newEmail, 'Confirm your new email address for BASA', html)
}

/** To the CURRENT address: a heads-up, so a change nobody asked for is noticed. */
export async function sendEmailChangeNoticeEmail(currentEmail: string, firstName: string, newEmail: string): Promise<void> {
  const siteUrl = getSiteUrl()
  const html = renderNoticeEmail({
    title: 'Email change requested on your BASA account',
    preheader: `A change to ${newEmail} is waiting for confirmation.`,
    heading: 'An email change was requested',
    accent: '#F5B400',
    siteUrl,
    logoUrl: `${siteUrl}/images/logos/basa-logo-email.png`,
    ctaLabel: 'Sign in to your account',
    ctaUrl: `${siteUrl}/auth/sign-in`,
    bodyHtml: `
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151;">Hi ${escapeHtml(firstName || 'there')},</p>
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151;">Someone signed in to your BASA account asked to change its email address to <strong>${escapeHtml(newEmail)}</strong>. It changes only when a link sent to that address is used.</p>
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151;">If this was not you, reply to this email or call (210) 549-7190, and change your password.</p>`,
  })
  await sendEmail(currentEmail, 'Email change requested on your BASA account', html)
}


// ---------------------------------------------------------------------------
// Office daily digest
// ---------------------------------------------------------------------------

const digestDay = (d: Date) =>
  new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'America/Chicago' }).format(d)
const digestWhen = (d: Date) =>
  new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' }).format(d)
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export function officeDigestSubject(d: OfficeDigest): string {
  const bits: string[] = []
  if (d.newRegistrationCount) bits.push(`${plural(d.newRegistrationCount, 'new registration')}`)
  if (d.pendingRequests.length) bits.push(`${d.pendingRequests.length} to verify`)
  if (d.failedPayments.length) bits.push(`${plural(d.failedPayments.length, 'declined payment')}`)
  return `BASA daily digest, ${digestDay(d.until)}${bits.length ? `: ${bits.join(', ')}` : ''}`
}

export function generateOfficeDigestEmailHtml(d: OfficeDigest, options: { nameCap?: number } = {}): string {
  const siteUrl = getSiteUrl()
  const cap = options.nameCap ?? 10
  const p = 'margin:0 0 10px;font-size:15px;line-height:1.6;color:#374151;'
  const h2 = (text: string) => `<h2 style="margin:26px 0 8px;font-size:16px;line-height:1.3;color:#1B365D;border-bottom:1px solid #e5e7eb;padding-bottom:6px;">${text}</h2>`
  const ul = (items: string[]) => `<ul style="margin:0 0 6px;padding-left:20px;font-size:15px;line-height:1.6;color:#374151;">${items.map(i => `<li style="margin-bottom:3px;">${i}</li>`).join('')}</ul>`
  const link = (href: string, text: string) => `<a href="${href}" style="color:#17A2B8;">${text}</a>`
  const more = (shown: number, total: number) => (total > shown ? `<li style="margin-bottom:3px;color:#6b7280;">and ${total - shown} more</li>` : '')
  const sections: string[] = []

  // 1. Things the office has to act on come first.
  if (d.pendingRequests.length) {
    sections.push(h2(`Needs you: ${plural(d.pendingRequests.length, 'member rate request')} waiting`))
    sections.push(`<p style="${p}">These guests asked for the member price. Their cards are on hold; each needs a yes or no.</p>`)
    sections.push(ul(d.pendingRequests.map(r =>
      `${link(`${siteUrl}/admin/member-rate-requests/${r.id}`, `<strong>${escapeHtml(r.buyerName)}</strong>`)} for ${escapeHtml(r.eventTitle)} (${plural(r.tickets, 'ticket')})` +
      (r.deadlineAt ? `, decide by ${digestWhen(r.deadlineAt)}` : ''))))
  }
  if (d.failedPayments.length) {
    sections.push(h2(`${plural(d.failedPayments.length, 'declined payment')}`))
    sections.push(ul(d.failedPayments.slice(0, cap).map(f =>
      `${escapeHtml(f.customerName)}: ${escapeHtml(f.title)}, ${dollars(f.amountCents)}${f.reason ? ` (${escapeHtml(f.reason)})` : ''}`)))
  }

  // 2. What happened in the last day.
  if (d.newRegistrationCount) {
    sections.push(h2(`New registrations: ${d.newRegistrationCount} (${plural(d.newTicketCount, 'ticket')})`))
    for (const e of d.newRegistrations) {
      const shown = e.registrations.slice(0, cap)
      sections.push(`<p style="margin:0 0 4px;font-size:15px;color:#111827;"><strong>${escapeHtml(e.title)}</strong> <span style="color:#6b7280;">· ${digestWhen(e.startDate)}</span></p>`)
      sections.push(`<ul style="margin:0 0 10px;padding-left:20px;font-size:15px;line-height:1.6;color:#374151;">${
        shown.map(r => `<li style="margin-bottom:3px;">${escapeHtml(r.name)}${r.company ? `, ${escapeHtml(r.company)}` : ''}${r.tickets > 1 ? ` (${r.tickets} tickets)` : ''}${r.memberRatePending ? ' <span style="color:#92400e;">· member rate pending</span>' : ''}</li>`).join('')
      }${more(shown.length, e.registrations.length)}</ul>`)
    }
  }
  if (d.payments.completedCount) {
    sections.push(h2('Payments'))
    sections.push(`<p style="${p}">${plural(d.payments.completedCount, 'payment')} came in, <strong>${dollars(d.payments.completedCents)}</strong> in total. ${link(`${siteUrl}/admin/payments`, 'See the transaction list')}.</p>`)
  }
  if (d.lapsedMembers.length) {
    sections.push(h2(`Memberships that lapsed: ${d.lapsedMembers.length}`))
    sections.push(`<ul style="margin:0 0 6px;padding-left:20px;font-size:15px;line-height:1.6;color:#374151;">${
      d.lapsedMembers.slice(0, cap).map(m => `<li style="margin-bottom:3px;">${escapeHtml(m.name)} <span style="color:#6b7280;">· ended ${digestDay(m.renewalDate)}</span></li>`).join('')
    }${more(Math.min(cap, d.lapsedMembers.length), d.lapsedMembers.length)}</ul>`)
  }

  // 3. A look ahead, so the digest is useful even on a day with little news.
  if (d.upcomingEvents.length) {
    sections.push(h2('Coming up in the next 2 weeks'))
    sections.push(ul(d.upcomingEvents.map(e =>
      `${link(`${siteUrl}/admin/events`, escapeHtml(e.title))} <span style="color:#6b7280;">· ${digestWhen(e.startDate)}</span> · ` +
      `<strong>${e.confirmedTickets}</strong>${e.capacity ? ` of ${e.capacity}` : ''} ${e.confirmedTickets === 1 ? 'ticket' : 'tickets'}`)))
  }
  if (d.renewingSoon.length) {
    sections.push(h2(`Renewing in the next 2 weeks: ${d.renewingSoon.length}`))
    sections.push(`<ul style="margin:0 0 6px;padding-left:20px;font-size:15px;line-height:1.6;color:#374151;">${
      d.renewingSoon.slice(0, cap).map(m => `<li style="margin-bottom:3px;">${escapeHtml(m.name)} <span style="color:#6b7280;">· ${digestDay(m.renewalDate)}</span></li>`).join('')
    }${more(Math.min(cap, d.renewingSoon.length), d.renewingSoon.length)}</ul>`)
  }

  return renderNoticeEmail({
    title: officeDigestSubject(d),
    preheader: `Covers the 24 hours up to ${digestWhen(d.until)}.`,
    heading: `BASA daily digest, ${digestDay(d.until)}`,
    accent: '#17A2B8',
    siteUrl,
    logoUrl: `${siteUrl}/images/logos/basa-logo-email.png`,
    ctaLabel: 'Open the admin portal',
    ctaUrl: `${siteUrl}/admin`,
    bodyHtml: `
              <p style="${p}">Here is what happened since ${digestWhen(d.since)}.</p>
              ${sections.join('\n              ')}
              <p style="margin:24px 0 0;font-size:12px;line-height:1.6;color:#9ca3af;">This arrives once a day, and only on days when something happened or something is waiting for you. The admin portal is separate from the member portal; sign in with your staff account.</p>`,
  })
}

/** To one office address. One message per recipient so replies are not copied to the rest. */
export async function sendOfficeDigestEmail(to: string, d: OfficeDigest): Promise<void> {
  await sendEmail(to, officeDigestSubject(d), generateOfficeDigestEmailHtml(d))
}

/** What the office briefing about the Holiday sale reports. Counts come from the database at send time. */
export interface SaleBriefing {
  activeByLevel: Array<{ label: string; count: number }>
  activeTotal: number
  activeNoLevel: number
  expiredTotal: number
  expiredNoLevel: number
  pending: number
  renewingIn60Days: number
  activeNoRenewalDate: number
  onlineSubscriptions: number
  accountsLoggedIn: number
  invitationsSent: number
  asOf: Date
}

/**
 * One-off briefing to the office before the Holiday Membership Sale: the levels and
 * prices, where membership stands, and how the sale works. Prices come from
 * membership-tiers.ts and membership-sale.ts, so the email cannot disagree with the site.
 */
export function generateSaleBriefingEmailHtml(b: SaleBriefing): string {
  const siteUrl = getSiteUrl()
  const money = (cents: number) => `$${(cents / 100).toLocaleString('en-US', { maximumFractionDigits: 0 })}`
  const p = 'margin:0 0 10px;font-size:15px;line-height:1.6;color:#374151;'
  const h2 = (text: string) => `<h2 style="margin:26px 0 8px;font-size:16px;line-height:1.3;color:#1B365D;border-bottom:1px solid #e5e7eb;padding-bottom:6px;">${text}</h2>`
  const ul = (items: string[]) => `<ul style="margin:0 0 6px;padding-left:20px;font-size:15px;line-height:1.6;color:#374151;">${items.map(i => `<li style="margin-bottom:3px;">${i}</li>`).join('')}</ul>`

  const tiers = TIERS_IN_ORDER
  const levels = ul(tiers.map(t => `<strong>${escapeHtml(t.name)}</strong> ${money(t.priceCents)}`))
  const sale = ul(tiers.filter(t => saleOfferFor(t.tier, new Date(0))).map(t => {
    const o = saleOfferFor(t.tier, new Date(0))!
    return `<strong>${escapeHtml(t.name)}</strong> ${money(o.salePriceCents)} <span style="color:#6b7280;">(regular ${money(o.listPriceCents)})</span>`
  }))
  const notOnSale = tiers.filter(t => !saleOfferFor(t.tier, new Date(0))).map(t => t.name).join(' and ')
  const byLevel = b.activeByLevel.map(l => `${escapeHtml(l.label)} ${l.count}`).join(', ')

  return renderNoticeEmail({
    title: 'Membership status and the Holiday Sale',
    preheader: `Where memberships stand, and how the Holiday sale (ends ${saleEndsText()}) will work.`,
    heading: 'Membership status and the Holiday Sale',
    accent: '#17A2B8',
    siteUrl,
    logoUrl: `${siteUrl}/images/logos/basa-logo-email.png`,
    ctaLabel: 'See the membership page',
    ctaUrl: `${siteUrl}/membership`,
    bodyHtml: `
              <p style="${p}">Hi Jen,</p>
              <p style="${p}">Here is where memberships stand on the new site, and how the Holiday sale will work.</p>
              ${h2('What you can buy online')}
              <p style="${p}">Yearly memberships that renew until cancelled.</p>
              ${levels}
              <p style="${p}">Monthly billing for Mixer and Sponsorship, and the BASA Channel add-on, are still arranged through you.</p>
              ${h2('Who is signed up')}
              ${ul([
                `<strong>Active members: ${b.activeTotal}.</strong> ${byLevel}${b.activeNoLevel ? `, and ${b.activeNoLevel} with no level recorded` : ''}.`,
                `<strong>Expired: ${b.expiredTotal}.</strong> ${b.expiredNoLevel} of them have no level recorded, mostly older records from the old site.`,
                `Pending: ${b.pending}.`,
                `<strong>Renewals due in the next 60 days: ${b.renewingIn60Days}.</strong>`,
                `<strong>${b.activeNoRenewalDate}</strong> active members have no renewal date on file, so the site cannot tell when they renew.`,
                `${b.onlineSubscriptions === 1 ? 'Only 1 member has' : `${b.onlineSubscriptions} members have`} an online subscription so far. Everyone else is billed by your office.`,
                `${b.accountsLoggedIn} member accounts have logged in, and ${b.invitationsSent === 0 ? 'no account invitations have been sent yet' : `${b.invitationsSent} account invitations have been sent`}.`,
              ])}
              <p style="margin:6px 0 0;font-size:12px;color:#9ca3af;">Counts as of ${new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', dateStyle: 'long' }).format(b.asOf)}.</p>
              <div style="margin:18px 0 0;padding:14px 16px;background-color:#fffbeb;border-left:4px solid #f59e0b;border-radius:4px;">
                <p style="margin:0 0 8px;font-size:15px;line-height:1.6;color:#92400e;"><strong>Please confirm this is still right.</strong></p>
                <p style="margin:0 0 8px;font-size:15px;line-height:1.6;color:#374151;">The membership levels, prices and member list on the site are based on the sheets you sent us earlier, and some of it may have changed since then.</p>
                <p style="margin:0;font-size:15px;line-height:1.6;color:#374151;"><strong>Please reply to this email</strong> to confirm it is correct, or tell us what needs to change and how you would like to handle it, for example members to add or remove, levels, prices, renewal dates, or the 15 members with no renewal date.</p>
              </div>
              ${h2('The Holiday Sale')}
              ${sale}
              ${ul([
                `${escapeHtml(notOnSale)} are not part of the sale.`,
                `Ends <strong>${escapeHtml(saleEndsText())}</strong>. The site stops offering the sale at that moment by itself.`,
                'It is a one-time price: the sale price covers the first year, and renewal is at the regular rate.',
                'On the site the sale will show as a red banner on the home, Membership and Join pages, with the regular price crossed out.',
              ])}
              <p style="${p}margin-top:16px;">I will let you know as soon as it is live.</p>
              <p style="${p}">Manny</p>`,
  })
}

/** replyTo matters here: the email asks Jen to reply, and the default reply-to is the office's own inbox. */
export async function sendSaleBriefingEmail(to: string, b: SaleBriefing, options: { subjectPrefix?: string; replyTo?: string } = {}): Promise<void> {
  await sendEmail(to, `${options.subjectPrefix ?? ''}Membership status and the Holiday Sale on the new site`, generateSaleBriefingEmailHtml(b), { replyTo: options.replyTo })
}

/** What the office is told when someone buys. Built by purchase-notice.ts from the webhook's own data. */
export type PurchaseNotice =
  | {
      kind: 'membership'
      name: string
      businessName: string | null
      email: string
      phone: string | null
      tierLabel: string
      paidCents: number
      listPriceCents: number
      saleLabel: string | null
      renewalDate: Date
      newAccount: boolean
    }
  | {
      kind: 'event'
      eventTitle: string
      eventStart: Date
      name: string
      company: string | null
      email: string
      phone: string | null
      tickets: Array<{ label: string; quantity: number; cents: number }>
      totalCents: number
      attendees: string[]
    }

const noticeDate = (d: Date) => d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/Chicago' })

export function purchaseNoticeSubject(n: PurchaseNotice): string {
  if (n.kind === 'membership') return `New membership: ${n.businessName || n.name}, ${n.tierLabel} (${dollars(n.paidCents)})`
  const count = n.tickets.reduce((sum, t) => sum + t.quantity, 0)
  return `New registration: ${n.eventTitle}, ${count} ticket${count === 1 ? '' : 's'} (${dollars(n.totalCents)})`
}

export function generatePurchaseNoticeEmailHtml(n: PurchaseNotice): string {
  const siteUrl = getSiteUrl()
  const row = (label: string, value: string) =>
    `<tr><td style="padding:4px 0;color:#6b7280;width:130px;vertical-align:top;">${label}</td><td style="padding:4px 0;color:#111827;">${value}</td></tr>`
  const contact = (name: string, company: string | null, email: string, phone: string | null) => `
                ${row('Name', `<strong>${escapeHtml(name)}</strong>`)}
                ${company ? row('Company', escapeHtml(company)) : ''}
                ${row('Email', `<a href="mailto:${escapeHtml(email)}" style="color:#1B365D;">${escapeHtml(email)}</a>`)}
                ${phone ? row('Phone', escapeHtml(phone)) : ''}`

  if (n.kind === 'membership') {
    const paid = n.saleLabel && n.paidCents < n.listPriceCents
      ? `<strong>${dollars(n.paidCents)}</strong> (${escapeHtml(n.saleLabel)}; regular price ${dollars(n.listPriceCents)})`
      : `<strong>${dollars(n.paidCents)}</strong>`
    return renderNoticeEmail({
      title: purchaseNoticeSubject(n),
      preheader: `${n.tierLabel} membership, ${dollars(n.paidCents)}`,
      heading: 'A new membership was just bought',
      accent: '#17A2B8',
      siteUrl,
      logoUrl: `${siteUrl}/images/logos/basa-logo-email.png`,
      ctaLabel: 'Open the member list',
      ctaUrl: `${siteUrl}/admin/members`,
      bodyHtml: `
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151;">Someone bought a membership on the website. It is already active.</p>
              <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 14px;font-size:15px;">
                ${contact(n.name, n.businessName, n.email, n.phone)}
                ${row('Level', `<strong>${escapeHtml(n.tierLabel)}</strong>`)}
                ${row('Paid today', paid)}
                ${row('Renews', `${noticeDate(n.renewalDate)} at ${dollars(n.listPriceCents)}`)}
              </table>
              <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#374151;">${n.newAccount ? 'This is a new account: they were emailed a welcome and a link to set a password.' : 'They already had an account, so their existing sign-in was kept.'}</p>`,
    })
  }

  const lines = n.tickets.map(t => `<tr><td style="padding:4px 0;color:#374151;">${t.quantity} × ${escapeHtml(t.label)}</td><td style="padding:4px 0;text-align:right;color:#374151;">${dollars(t.cents)}</td></tr>`).join('')
  return renderNoticeEmail({
    title: purchaseNoticeSubject(n),
    preheader: `${n.name} · ${dollars(n.totalCents)}`,
    heading: 'Someone just registered for an event',
    accent: '#17A2B8',
    siteUrl,
    logoUrl: `${siteUrl}/images/logos/basa-logo-email.png`,
    ctaLabel: 'Open the events list',
    ctaUrl: `${siteUrl}/admin/events`,
    bodyHtml: `
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151;">${n.totalCents ? 'A payment came in and the registration is confirmed.' : 'The registration is confirmed. It was free, so there is no payment.'}</p>
              <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 14px;font-size:15px;">
                ${row('Event', `<strong>${escapeHtml(n.eventTitle)}</strong><br>${noticeDate(n.eventStart)}`)}
                ${contact(n.name, n.company, n.email, n.phone)}
                ${n.attendees.length ? row('Attendees', n.attendees.map(escapeHtml).join(', ')) : ''}
              </table>
              <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 6px;font-size:15px;border-top:1px solid #e5e7eb;">
                ${lines}
                <tr><td style="padding:6px 0;color:#111827;font-weight:700;border-top:1px solid #e5e7eb;">Total</td><td style="padding:6px 0;text-align:right;color:#111827;font-weight:700;border-top:1px solid #e5e7eb;">${dollars(n.totalCents)}</td></tr>
              </table>`,
  })
}

/** One message per recipient: sendEmail takes a single address, and each person can reply on their own. */
export async function sendPurchaseNoticeEmail(to: string[], n: PurchaseNotice): Promise<void> {
  const subject = purchaseNoticeSubject(n)
  const html = generatePurchaseNoticeEmailHtml(n)
  for (const address of to) await sendEmail(address, subject, html)
}

/** What the one-off "purchase notices are on" email reports: the last week's purchases. */
export interface PurchaseSummary {
  since: Date
  until: Date
  memberships: Array<{ at: Date; who: string; tierLabel: string; paidCents: number; sale: boolean }>
  registrations: Array<{ at: Date; eventTitle: string; name: string; company: string | null; tickets: number; totalCents: number }>
}

export function generatePurchaseSummaryEmailHtml(s: PurchaseSummary): string {
  const siteUrl = getSiteUrl()
  const when = (d: Date) => d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' })
  const th = 'padding:6px 8px 6px 0;text-align:left;color:#6b7280;font-weight:600;font-size:12px;border-bottom:1px solid #e5e7eb;'
  const td = 'padding:6px 8px 6px 0;color:#111827;font-size:14px;border-bottom:1px solid #f3f4f6;vertical-align:top;'
  const memberTotal = s.memberships.reduce((sum, m) => sum + m.paidCents, 0)
  const regTotal = s.registrations.reduce((sum, r) => sum + r.totalCents, 0)
  const memberRows = s.memberships.map(m => `<tr><td style="${td}">${when(m.at)}</td><td style="${td}"><strong>${escapeHtml(m.who)}</strong></td><td style="${td}">${escapeHtml(m.tierLabel)}${m.sale ? ' (sale)' : ''}</td><td style="${td}text-align:right;">${dollars(m.paidCents)}</td></tr>`).join('')
  const regRows = s.registrations.map(r => `<tr><td style="${td}">${when(r.at)}</td><td style="${td}"><strong>${escapeHtml(r.name)}</strong>${r.company ? `<br><span style="color:#6b7280;">${escapeHtml(r.company)}</span>` : ''}</td><td style="${td}">${escapeHtml(r.eventTitle)}<br><span style="color:#6b7280;">${r.tickets} ticket${r.tickets === 1 ? '' : 's'}</span></td><td style="${td}text-align:right;">${dollars(r.totalCents)}</td></tr>`).join('')
  return renderNoticeEmail({
    title: 'You will now get an email for every purchase',
    preheader: `${s.memberships.length} membership${s.memberships.length === 1 ? '' : 's'} and ${s.registrations.length} event registration${s.registrations.length === 1 ? '' : 's'} in the last week`,
    heading: 'Purchase emails are on',
    accent: '#17A2B8',
    siteUrl,
    logoUrl: `${siteUrl}/images/logos/basa-logo-email.png`,
    ctaLabel: 'Open the admin portal',
    ctaUrl: `${siteUrl}/admin`,
    bodyHtml: `
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151;">Hi Jen,</p>
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151;"><strong>From now on you will get an email every time someone buys on the website:</strong> one for each membership and one for each event registration, a minute or so after the payment goes through. It shows who bought, what, and how much.</p>
              <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#374151;">Renewals that Stripe collects on its own do not send one, and neither does a member-rate request (you already get the &ldquo;Is this person a BASA member?&rdquo; email for those). The daily summary still comes as before.</p>
              <p style="margin:0 0 8px;font-size:15px;line-height:1.6;color:#111827;"><strong>Here is the last week, ${noticeDate(s.since)} to ${noticeDate(s.until)}:</strong></p>
              <p style="margin:14px 0 6px;font-size:15px;color:#111827;"><strong>Memberships bought online: ${s.memberships.length}</strong>${s.memberships.length ? ` (${dollars(memberTotal)})` : ''}</p>
              ${s.memberships.length ? `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 14px;border-collapse:collapse;"><tr><th style="${th}">When</th><th style="${th}">Member</th><th style="${th}">Level</th><th style="${th}text-align:right;">Paid</th></tr>${memberRows}</table>` : '<p style="margin:0 0 14px;font-size:14px;color:#6b7280;">None.</p>'}
              <p style="margin:14px 0 6px;font-size:15px;color:#111827;"><strong>Event registrations: ${s.registrations.length}</strong>${s.registrations.length ? ` (${dollars(regTotal)})` : ''}</p>
              ${s.registrations.length ? `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 14px;border-collapse:collapse;"><tr><th style="${th}">When</th><th style="${th}">Name</th><th style="${th}">Event</th><th style="${th}text-align:right;">Paid</th></tr>${regRows}</table>` : '<p style="margin:0 0 14px;font-size:14px;color:#6b7280;">None.</p>'}
              <p style="margin:0 0 14px;font-size:13px;line-height:1.6;color:#6b7280;">Only purchases made on the website are counted here. Members the office added by hand are not.</p>`,
  })
}

export async function sendPurchaseSummaryEmail(to: string, s: PurchaseSummary, options: { replyTo?: string } = {}): Promise<void> {
  await sendEmail(to, 'You will now get an email for every purchase on the BASA site', generatePurchaseSummaryEmailHtml(s), { replyTo: options.replyTo })
}
