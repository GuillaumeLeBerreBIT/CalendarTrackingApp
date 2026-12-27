import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import api from '@/api/client'
import Button from '@/components/ui/Button'
import { AuthShell, ErrorBox, authLinkStyle } from '@/components/auth/AuthParts'

/**
 * Step 2 of changing the login email, opened from the emailed link. The token is
 * single-use, so it is only spent on a tap: mail scanners that open links would
 * otherwise use it up.
 */
export default function ConfirmEmailPage() {
  const [params] = useSearchParams()
  const tokenHash = params.get('token_hash') ?? ''
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [email, setEmail] = useState('')

  async function handleConfirm() {
    setError('')
    setLoading(true)
    try {
      const { data } = await api.post('/confirm-email-change', { tokenHash })
      setEmail(data.email)
    } catch (err: unknown) {
      const res = (err as { response?: { status?: number; data?: { error?: string } } })?.response
      setError(
        res?.status === 429
          ? 'Too many attempts. Try again in a few minutes.'
          : res?.data?.error || 'Something went wrong. Please try again.',
      )
    } finally {
      setLoading(false)
    }
  }

  if (email) {
    return (
      <AuthShell subtitle="Email updated">
        <p style={{ fontSize: 14, color: 'var(--text-2)', margin: 0, lineHeight: 1.5, overflowWrap: 'anywhere' }}>
          From now on, sign in with <strong style={{ color: 'var(--text-1)' }}>{email}</strong>. Your password stays the same.
        </p>
        <Link to="/profile" style={{ ...authLinkStyle, textAlign: 'center', fontSize: 14 }}>Go to Eventli</Link>
      </AuthShell>
    )
  }

  return (
    <AuthShell subtitle="Confirm your new email">
      {!tokenHash && <ErrorBox>This link is incomplete. Request a new one from your profile.</ErrorBox>}
      {error && <ErrorBox>{error}</ErrorBox>}
      {tokenHash && (
        <>
          <p style={{ fontSize: 14, color: 'var(--text-2)', margin: 0, lineHeight: 1.5 }}>
            Use this address to sign in to your Eventli account from now on?
          </p>
          <Button variant="primary" full size="lg" onClick={handleConfirm} disabled={loading}>
            {loading ? 'Confirming…' : 'Confirm new email'}
          </Button>
        </>
      )}
      <Link to="/profile" style={{ ...authLinkStyle, textAlign: 'center', fontSize: 13.5 }}>Back to your profile</Link>
    </AuthShell>
  )
}
