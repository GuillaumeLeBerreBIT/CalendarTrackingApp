// Voting on the proposed dates of a tentative event: yes / maybe / no per date.
// The organiser confirms one; any member can propose another.
import { useState } from 'react'
import api from '@/api/client'
import type { Availability, CalEvent, DateOption } from '@/types'
import Button from '@/components/ui/Button'
import Icon from '@/components/ui/Icon'
import { Progress, Segmented } from '@/components/ui/Primitives'
import { fieldStyle } from '@/components/ui/Controls'
import { errorText } from '@/components/QuickAddInput'
import { answeredCount, applyVote, bestOption } from '@/lib/dateVotes'

// Mirrors MAX_DATE_OPTIONS on the backend.
const MAX_DATE_OPTIONS = 6

function optionLabel(o: DateOption): string {
  const day = (key: string) => new Date(`${key}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
  const days = o.endDate && o.endDate > o.startDate ? `${day(o.startDate)} – ${day(o.endDate)}` : day(o.startDate)
  return o.startTime ? `${days} · ${o.startTime.slice(0, 5)}` : days
}

export default function DateVote({ event, currentUserId, onChanged, onConfirmed }: {
  event: CalEvent
  currentUserId?: string
  /** An answer or a date changed: refresh the list behind this view */
  onChanged?: () => void
  onConfirmed?: () => void
}) {
  const [state, setState] = useState(() => ({
    options: [...(event.extendedProps?.dateOptions ?? [])].sort((a, b) => a.position - b.position),
    myVotes: event.extendedProps?.myVotes ?? {},
  }))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)
  const [newDate, setNewDate] = useState('')
  const [newTime, setNewTime] = useState('')

  const { options, myVotes } = state
  const isOrganiser = !!currentUserId && event.extendedProps?.createdBy === currentUserId
  const best = bestOption(options)
  const members = Math.max(event.extendedProps?.totalGroupMembers ?? 0, ...options.map((o) => o.votes.length), 1)
  const answered = answeredCount(options, myVotes)

  async function vote(optionId: number, value: Availability) {
    if (busy) return
    const availability = myVotes[optionId] === value ? 'clear' : value
    const before = state
    setError('')
    setBusy(true)
    setState(applyVote(options, myVotes, optionId, availability, currentUserId ?? 'me'))
    try {
      await api.post('/voteEventDate', { eventId: event.id, optionId, availability })
      onChanged?.()
    } catch (err) {
      setState(before)
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  async function confirm(o: DateOption) {
    if (busy || !window.confirm(`Confirm ${optionLabel(o)} for "${event.title}"? Voting closes and the group is told.`)) return
    setError('')
    setBusy(true)
    try {
      await api.post('/confirmEventDate', { eventId: event.id, optionId: o.optionId })
      onConfirmed?.()
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  async function addDate() {
    if (!newDate || busy) return
    setError('')
    setBusy(true)
    try {
      const { data } = await api.post(`/events/${event.id}/date-options`, { startDate: newDate, startTime: newTime || null })
      const option = data.option as DateOption
      // The server counts whoever proposes a date as "yes" for it.
      setState((s) => ({ options: [...s.options, option], myVotes: { ...s.myVotes, [option.optionId]: 'yes' } }))
      setAdding(false)
      setNewDate('')
      setNewTime('')
      onChanged?.()
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label="Date vote" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h2 style={{ fontSize: 17, fontWeight: 700, color: 'var(--text-1)', letterSpacing: '-0.01em' }}>Which date works?</h2>

      {options.length === 0 && <p style={{ fontSize: 14, color: 'var(--text-3)' }}>No dates proposed yet.</p>}

      {options.map((o) => (
        <div key={o.optionId} style={{ border: '1px solid var(--border-2)', borderRadius: 12, padding: '12px 14px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <h3 style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-1)', letterSpacing: 0 }}>{optionLabel(o)}</h3>
              {o.optionId === best && <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-1)' }}>Best overlap</span>}
            </div>
            <p style={{ fontSize: 13, color: 'var(--text-3)', fontVariantNumeric: 'tabular-nums' }}>
              {o.yesCount} yes · {o.maybeCount} maybe · {o.noCount} no
            </p>
          </div>
          <Progress value={o.yesCount} total={members} color={o.optionId === best ? 'var(--accent)' : 'var(--border-hi)'} height={4} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ flex: '1 1 200px', minWidth: 0 }}>
              <Segmented
                full
                size="md"
                label={`Your answer for ${optionLabel(o)}`}
                options={[{ value: 'yes', label: 'Yes' }, { value: 'maybe', label: 'Maybe' }, { value: 'no', label: 'No' }]}
                value={myVotes[o.optionId] ?? ''}
                onChange={(v) => vote(o.optionId, v as Availability)}
              />
            </div>
            {isOrganiser && (
              <Button variant={o.optionId === best ? 'primary' : 'secondary'} disabled={busy} onClick={() => confirm(o)}>Confirm date</Button>
            )}
          </div>
        </div>
      ))}

      {options.length > 0 && (
        <p role="status" style={{ fontSize: 13, color: 'var(--text-2)' }}>
          You have answered {answered} of {options.length} date{options.length === 1 ? '' : 's'}.
          {!isOrganiser && ' The organiser picks the final one.'}
        </p>
      )}

      {options.length < MAX_DATE_OPTIONS && (adding ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <input type="date" aria-label="New date" value={newDate} onChange={(e) => setNewDate(e.target.value)} style={{ ...fieldStyle, width: 'auto', flex: '1 1 140px' }} />
          <input type="time" aria-label="Start time (optional)" value={newTime} onChange={(e) => setNewTime(e.target.value)} style={{ ...fieldStyle, width: 'auto', flex: '1 1 110px' }} />
          <Button variant="primary" disabled={!newDate || busy} onClick={addDate}>Add</Button>
          <Button variant="ghost" disabled={busy} onClick={() => setAdding(false)}>Cancel</Button>
        </div>
      ) : (
        <button type="button" onClick={() => setAdding(true)} style={{
          alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 44, padding: 0,
          border: 0, background: 'transparent', color: 'var(--text-1)', fontSize: 14, fontWeight: 500, cursor: 'pointer',
        }}>
          <Icon name="plus" size={14} sw={2.2} /> Propose another date
        </button>
      ))}

      {error && <p role="alert" style={{ fontSize: 13, color: 'var(--danger)' }}>{error}</p>}
    </section>
  )
}
