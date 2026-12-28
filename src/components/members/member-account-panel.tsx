"use client"

import { useCallback, useEffect, useState } from "react"
import * as Sentry from "@sentry/nextjs"
import { CheckCircle, Loader2, Send } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { toast } from "@/components/ui/use-toast"
import { accountLine, dayAndTime, type AccountDetail, type AccountSummary } from "@/lib/account-state"

const TONES = {
  good: "bg-green-100 text-green-800",
  waiting: "bg-blue-100 text-blue-800",
  attention: "bg-orange-100 text-orange-800",
  muted: "bg-gray-100 text-gray-800",
} as const

export function AccountBadge({ account }: { account: AccountSummary }) {
  const line = accountLine(account)
  return (
    <div>
      <Badge className={`whitespace-nowrap ${TONES[line.tone]}`}>{line.text}</Badge>
      {line.detail && <div className="mt-1 whitespace-nowrap text-xs text-gray-500">{line.detail}</div>}
    </div>
  )
}

function explain(a: AccountDetail): string {
  if (a.blocked) return a.blocked
  if (a.state === "SET_UP") return a.lastLogin ? `Last signed in ${dayAndTime(a.lastLogin)}.` : "Has a password but has not signed in yet."
  if (!a.lastInvitedAt) return "They have not set a password, and no invitation has been sent."
  const live = a.linkExpiresAt && new Date(a.linkExpiresAt).getTime() > Date.now()
  return live
    ? `Waiting for them to set a password. Their link works until ${dayAndTime(a.linkExpiresAt!)}.`
    : "They did not set a password before the link expired. Send a new one."
}

interface Props {
  memberId: string
  /** The saved sign-in address; a change to it reloads the panel. */
  email?: string
  membershipStatus: string
  /** While the record is being edited, sending waits: it uses the saved address. */
  editing: boolean
  /** After an email goes out, so the list behind the record can refresh. */
  onSent?: () => void
}

/** Sign-in status, the Send button and the email history, at the top of a member's record. */
export function MemberAccountPanel({ memberId, email, membershipStatus, editing, onSent }: Props) {
  const [account, setAccount] = useState<AccountDetail | null>(null)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const url = `/api/admin/members/${memberId}/account`

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await fetch(url, { signal })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error)
      setAccount(body)
      setError(null)
    } catch (e) {
      if (!signal?.aborted) setError((e instanceof Error && e.message) || "Could not load the account status.")
    }
  }, [url])

  useEffect(() => {
    const controller = new AbortController()
    setAccount(null)
    setSent(null)
    load(controller.signal)
    return () => controller.abort()
  }, [load, email, membershipStatus])

  const send = () =>
    Sentry.startSpan({ op: "ui.click", name: "Send member account link" }, async () => {
      setBusy(true)
      setSent(null)
      setError(null)
      try {
        const res = await fetch(url, { method: "POST" })
        const body = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(body.error || `The email was not sent (${res.status}).`)
        const message = `${body.sent === "invitation" ? "Invitation" : "Password reset link"} sent to ${body.email}`
        setAccount(body.account)
        setSent(message)
        toast({ title: "Email sent", description: message })
        onSent?.()
      } catch (e) {
        setError(e instanceof TypeError ? "Could not reach the server, so the email may not have been sent. Reopen this record to check." : (e as Error).message)
      } finally {
        setBusy(false)
      }
    })

  const label = account?.sends === "reset"
    ? "Send password reset link"
    : account?.lastInvitedAt ? "Resend invitation" : "Send invitation"

  return (
    <section aria-label="Sign-in account" className="rounded-lg border bg-gray-50 p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-64 space-y-1">
          <div className="flex items-center gap-2">
            <h3 className="text-base! font-medium text-gray-900">Sign-in account</h3>
            {account && <Badge className={TONES[accountLine(account).tone]}>{accountLine(account).text}</Badge>}
          </div>
          <p className="text-sm text-gray-600">{account ? explain(account) : error ? "" : "Loading..."}</p>
        </div>
        {account?.sends && (
          <Button type="button" size="sm" onClick={send} disabled={busy || editing}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
            {busy ? "Sending..." : label}
          </Button>
        )}
      </div>
      {editing && account?.sends && <p className="text-xs text-gray-600">Save or cancel your changes before sending an email.</p>}
      <div aria-live="polite">
        {sent && (
          <p className="flex items-center gap-2 rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-900">
            <CheckCircle className="h-4 w-4 shrink-0" /> <span className="break-all">{sent}</span>
          </p>
        )}
        {error && <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-900">{error}</p>}
      </div>
      {!!account?.history.length && (
        <ul className="max-h-32 space-y-1 overflow-y-auto border-t pt-3 text-sm text-gray-700" aria-label="Account history">
          {account.history.map(h => (
            <li key={h.id} className="flex flex-wrap gap-x-3">
              <span className="w-52 shrink-0 text-gray-500">{dayAndTime(h.at)}</span>
              <span className="min-w-0 break-words">{h.text}{h.by ? ` (by ${h.by})` : ""}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
