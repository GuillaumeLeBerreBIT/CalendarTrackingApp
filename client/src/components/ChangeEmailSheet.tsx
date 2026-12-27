import { useState, type FormEvent } from 'react'
import api from '@/api/client'
import Button from '@/components/ui/Button'
import { SheetDialog } from '@/components/ui/Sheet'
import { fieldStyle, labelStyle } from '@/components/ui/Controls'

interface Props {
  currentEmail: string
  onClose: () => void
}

/** Step 1 of changing the login email: password check + link to the new address. */
export default function ChangeEmailSheet({ currentEmail, onClose }: Props) {
  const [newEmail, setNewEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [sentTo, setSentTo] = useState('')

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (newEmail.trim().toLowerCase() === currentEmail.toLowerCase()) {
      setError('That is already your email address.')
      return
    }
    setSending(true)
    try {
      const { data } = await api.post('/account/email', { newEmail, password })
      setSentTo(data.sentTo)
    } catch (err: unknown) {
      const res = (err as { response?: { status?: number; data?: { error?: string } } })?.response
      setError(
        res?.status === 429
          ? 'Too many attempts. Try again in 15 minutes.'
          : res?.data?.error || 'Something went wrong. Please try again.',
      )
    } finally {
      setSending(false)
    }
  }

  if (sentTo) {
    return (
      <SheetDialog title="Check your inbox" onClose={onClose}>
        <div role="status" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <p style={{ fontSize: 14, color: 'var(--text-2)', margin: 0, lineHeight: 1.55, overflowWrap: 'anywhere' }}>
            We sent a link to <strong style={{ color: 'var(--text-1)' }}>{sentTo}</strong>. Open it to finish the change.
            Until then you keep signing in with {currentEmail}.
          </p>
          <Button variant="primary" full size="lg" onClick={onClose}>Done</Button>
        </div>
      </SheetDialog>
    )
  }

  return (
    <SheetDialog title="Change email" onClose={onClose}>
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <p style={{ fontSize: 13.5, color: 'var(--text-2)', margin: 0, lineHeight: 1.5, overflowWrap: 'anywhere' }}>
          You now sign in with {currentEmail}. We'll send a link to the new address to confirm it.
        </p>
        <div>
          <label htmlFor="new-email" style={labelStyle}>New email</label>
          <input
            id="new-email"
            type="email"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            autoComplete="email"
            maxLength={254}
            required
            autoFocus
            style={fieldStyle}
          />
        </div>
        <div>
          <label htmlFor="change-email-password" style={labelStyle}>Your password</label>
          <input
            id="change-email-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
            style={fieldStyle}
          />
        </div>
        {error && <p role="alert" style={{ fontSize: 13, color: 'var(--danger)', margin: 0 }}>{error}</p>}
        <Button type="submit" variant="primary" full size="lg" disabled={sending || !newEmail.trim() || !password}>
          {sending ? 'Sending…' : 'Send confirmation link'}
        </Button>
      </form>
    </SheetDialog>
  )
}
