import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import api from '@/api/client'
import Button from '@/components/ui/Button'
import { AuthShell, ErrorBox, Field, authLinkStyle } from '@/components/auth/AuthParts'

export default function ResetPasswordPage() {
  const [params] = useSearchParams()
  const tokenHash = params.get('token_hash') ?? ''
  const [password, setPassword] = useState('')
  const [passwordConfirm, setPasswordConfirm] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await api.post('/reset-password', { tokenHash, password, passwordConfirm })
      setDone(true)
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

  if (!tokenHash) {
    return (
      <AuthShell subtitle="Set a new password">
        <ErrorBox>This reset link is incomplete. Request a new one.</ErrorBox>
        <p style={{ textAlign: 'center', fontSize: 13.5, margin: 0 }}>
          <Link to="/forgot-password" style={authLinkStyle}>Request a new link</Link>
        </p>
      </AuthShell>
    )
  }

  if (done) {
    return (
      <AuthShell subtitle="Password updated">
        <p style={{ fontSize: 14, color: 'var(--text-2)', margin: 0, lineHeight: 1.5 }}>
          Your password was changed and you were signed out everywhere. Sign in with the new one.
        </p>
        <Link to="/login" style={{ ...authLinkStyle, textAlign: 'center', fontSize: 14 }}>
          Go to sign in
        </Link>
      </AuthShell>
    )
  }

  return (
    <AuthShell subtitle="Set a new password">
      {error && <ErrorBox>{error}</ErrorBox>}
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Field
          label="New password"
          type="password"
          value={password}
          placeholder="••••••••"
          onChange={setPassword}
          required
          autoComplete="new-password"
        />
        <Field
          label="Confirm new password"
          type="password"
          value={passwordConfirm}
          placeholder="••••••••"
          onChange={setPasswordConfirm}
          required
          autoComplete="new-password"
        />
        <p style={{ fontSize: 12.5, color: 'var(--text-3)', margin: 0 }}>
          At least 8 characters, with a capital, a number and a special character (!@#$%^&*/).
        </p>
        <div style={{ marginTop: 4 }}>
          <Button variant="primary" full size="lg" type="submit" disabled={loading}>
            {loading ? 'Saving…' : 'Change password'}
          </Button>
        </div>
      </form>
    </AuthShell>
  )
}
