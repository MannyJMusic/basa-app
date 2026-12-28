'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Loader2, Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { toast } from '@/components/ui/use-toast'
import { shortDay } from '@/lib/account-state'

interface Row {
  userId: string
  memberId: string
  name: string
  email: string
  businessName: string | null
  tier: string | null
  renewalDate: string | null
  lastInvitedAt: string | null
  invitations: number
  linkExpiresAt: string | null
}

type Tab = 'new' | 'invited'
interface Outcome { sent: string[]; problems: string[] }

const day = (iso: string | null) => (iso ? shortDay(iso) : '—')

function LinkStatus({ expiresAt }: { expiresAt: string | null }) {
  const live = expiresAt !== null && new Date(expiresAt).getTime() > Date.now()
  return live ? <>Works until {shortDay(expiresAt)}</> : <span className="font-medium text-orange-800">Expired, send again</span>
}

/**
 * Members still to be invited, and members invited but not set up yet. Sending moves
 * a member from the first list to the second; setting a password takes them off both.
 */
export function InvitationsTable({ members }: { members: Row[] }) {
  const router = useRouter()
  const [tab, setTab] = useState<Tab>('new')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<Outcome | null>(null)

  const lists: Record<Tab, Row[]> = {
    new: members.filter(m => !m.invitations),
    invited: members.filter(m => m.invitations),
  }
  const rows = lists[tab]
  // Only what is on screen can be sent, even if the lists changed under the selection.
  const chosen = rows.filter(m => selected.has(m.userId))

  const toggle = (id: string, on: boolean) => setSelected(prev => { const s = new Set(prev); if (on) s.add(id); else s.delete(id); return s })
  const show = (next: Tab) => { setTab(next); setSelected(new Set()) }

  const send = async () => {
    if (!chosen.length) return
    if (!window.confirm(`Email an account setup link to ${chosen.length} member${chosen.length === 1 ? '' : 's'}?`)) return
    setBusy(true); setOutcome(null)
    try {
      const res = await fetch('/api/admin/members/invitations', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ userIds: chosen.map(m => m.userId) }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) { setOutcome({ sent: [], problems: [json.error ?? `Failed (${res.status})`] }); return }
      const results: Array<{ status: string; email?: string; reason?: string }> = json.results ?? []
      const sent = results.filter(r => r.status === 'sent').map(r => r.email ?? '')
      setOutcome({ sent, problems: results.filter(r => r.status !== 'sent').map(r => `${r.email ?? 'Unknown member'}: ${r.reason}`) })
      if (sent.length) toast({ title: 'Email sent', description: `${sent.length} invitation${sent.length === 1 ? '' : 's'} sent` })
      setSelected(new Set())
      router.refresh()
    } catch {
      setOutcome({ sent: [], problems: ['Could not reach the server. Reload this page to see which invitations went out.'] })
    } finally {
      setBusy(false)
    }
  }

  const tabButton = (id: Tab, label: string) => (
    <button
      type="button"
      aria-pressed={tab === id}
      onClick={() => show(id)}
      disabled={busy}
      className={`border-b-2 px-1 pb-2 text-sm font-medium ${tab === id ? 'border-blue-800 text-blue-900' : 'border-transparent text-gray-600 hover:text-gray-900'}`}
    >
      {label} ({lists[id].length})
    </button>
  )

  return (
    <div className="space-y-4">
      <div className="flex gap-6 border-b">
        {tabButton('new', 'Not invited yet')}
        {tabButton('invited', 'Invited, waiting')}
      </div>

      <div aria-live="polite" className="space-y-2">
        {!!outcome?.sent.length && (
          <p className="break-words rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-900">
            Invitation sent to {outcome.sent.join(', ')}. {outcome.sent.length === 1 ? 'They are' : 'They are all'} listed under Invited, waiting.
          </p>
        )}
        {!!outcome?.problems.length && (
          <p className="break-words rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-900">Not sent. {outcome.problems.join('; ')}</p>
        )}
      </div>

      {!rows.length ? (
        <p className="rounded-lg border bg-white p-6 text-sm text-gray-600">
          {tab === 'new' ? 'Every active member has been invited or has set up their account.' : 'No invitations are waiting on a member.'}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
              <Checkbox checked={chosen.length === rows.length} onCheckedChange={v => setSelected(v === true ? new Set(rows.map(m => m.userId)) : new Set())} aria-label="Select all" />
              Select all ({rows.length})
            </label>
            <Button type="button" onClick={send} disabled={busy || !chosen.length}>
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
              {busy ? 'Sending...' : `${tab === 'new' ? 'Send' : 'Resend'} invitation${chosen.length === 1 ? '' : 's'}${chosen.length ? ` (${chosen.length})` : ''}`}
            </Button>
          </div>
          <div className="overflow-x-auto rounded-lg border bg-white">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-gray-600">
                <tr>
                  <th className="p-3 w-10"></th>
                  <th className="p-3">Member</th>
                  <th className="p-3">Business</th>
                  <th className="p-3">Tier</th>
                  <th className="p-3">Renews</th>
                  {tab === 'invited' && <><th className="p-3">Last invited</th><th className="p-3">Link</th></>}
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map(m => (
                  <tr key={m.userId} className={selected.has(m.userId) ? 'bg-blue-50/50' : ''}>
                    <td className="p-3">
                      <Checkbox checked={selected.has(m.userId)} onCheckedChange={v => toggle(m.userId, v === true)} aria-label={`Select ${m.name}`} />
                    </td>
                    <td className="p-3">
                      <Link href={`/admin/members?member=${m.memberId}`} className="font-medium text-blue-800 hover:underline">{m.name}</Link>
                      <div className="text-gray-600 break-all">{m.email}</div>
                    </td>
                    <td className="p-3 text-gray-700">{m.businessName ?? '—'}</td>
                    <td className="p-3 text-gray-700">{m.tier ?? 'No tier'}</td>
                    <td className="p-3 text-gray-700">{day(m.renewalDate)}</td>
                    {tab === 'invited' && (
                      <>
                        <td className="p-3 text-gray-700">{day(m.lastInvitedAt)}{m.invitations > 1 ? ` (${m.invitations}×)` : ''}</td>
                        <td className="p-3 text-gray-700"><LinkStatus expiresAt={m.linkExpiresAt} /></td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
