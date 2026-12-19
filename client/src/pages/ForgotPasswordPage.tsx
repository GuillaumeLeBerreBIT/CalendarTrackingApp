import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import api from '@/api/client'
import Button from '@/components/ui/Button'
import { AuthShell, ErrorBox, Field, authLinkStyle } from '@/components/auth/AuthParts'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await api.post('/forgot-password', { email })
      setSent(true)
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

  return (
    <AuthShell subtitle="Reset your password">
      {sent ? (
        <p style={{ fontSize: 14, color: 'var(--text-2)', margin: 0, lineHeight: 1.5 }}>
          If an account exists for <strong style={{ color: 'var(--text-1)' }}>{email}</strong>, we
          sent a link to reset the password. It can take a minute, so check your spam folder too.
        </p>
      ) : (
        <>
          {error && <ErrorBox>{error}</ErrorBox>}
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <Field
              label="Email"
              type="email"
              value={email}
              placeholder="you@example.com"
              onChange={setEmail}
              required
              autoComplete="email"
            />
            <div style={{ marginTop: 4 }}>
              <Button variant="primary" full size="lg" type="submit" disabled={loading}>
                {loading ? 'Sending…' : 'Send reset link'}
              </Button>
            </div>
          </form>
        </>
      )}
      <p style={{ textAlign: 'center', fontSize: 13.5, color: 'var(--text-3)', margin: 0 }}>
        <Link to="/login" style={authLinkStyle}>Back to sign in</Link>
      </p>
    </AuthShell>
  )
}
