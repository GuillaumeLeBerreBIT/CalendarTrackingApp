import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import api from '@/api/client'
import { clearApiCache } from '@/lib/apiCache'
import { useAuthStore } from '@/store/authStore'
import Button from '@/components/ui/Button'
import { Logo, Field } from '@/components/auth/AuthParts'

// ── LoginPage ─────────────────────────────────────────────────
export default function LoginPage() {
  const navigate = useNavigate()
  const fetchMe = useAuthStore((s) => s.fetchMe)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const { data } = await api.post('/login', { email, password })
      if (data.success) {
        // Also covers sessions that ended without a logout (expired, revoked).
        await clearApiCache()
        await fetchMe()
        navigate('/')
      }
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error
      setError(msg || 'Login failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'var(--bg)',
      padding: '24px 16px',
    }}>
      <div style={{ width: '100%', maxWidth: 360 }}>

        {/* Logo + subtitle */}
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
            <Logo />
          </div>
          <p style={{
            fontSize: 14,
            color: 'var(--text-3)',
            margin: 0,
          }}>
            Sign in to your account
          </p>
        </div>

        {/* Card */}
        <div style={{
          background: 'var(--surface)',
          border: '1px solid var(--border-2)',
          borderRadius: 'var(--r-xl)',
          padding: 28,
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}>
          {/* Error */}
          {error && (
            <div style={{
              background: 'color-mix(in srgb, var(--danger) 12%, transparent)',
              border: '1px solid color-mix(in srgb, var(--danger) 30%, transparent)',
              borderRadius: 'var(--r-sm)',
              padding: '10px 13px',
              fontSize: 13,
              color: 'var(--danger)',
            }}>
              {error}
            </div>
          )}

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
            <Field
              label="Password"
              type="password"
              value={password}
              placeholder="••••••••"
              onChange={setPassword}
              required
              autoComplete="current-password"
            />
            <div style={{ textAlign: 'right', marginTop: -6 }}>
              <Link
                to="/forgot-password"
                style={{ fontSize: 13, color: 'var(--text-3)', textDecoration: 'none' }}
              >
                Forgot password?
              </Link>
            </div>
            <div style={{ marginTop: 4 }}>
              <Button
                variant="primary"
                full
                size="lg"
                type="submit"
                disabled={loading}
              >
                {loading ? 'Signing in…' : 'Sign in'}
              </Button>
            </div>
          </form>
        </div>

        {/* Footer link */}
        <p style={{
          textAlign: 'center',
          fontSize: 13.5,
          color: 'var(--text-3)',
          marginTop: 20,
        }}>
          No account?{' '}
          <Link
            to="/register"
            style={{
              color: 'var(--accent)',
              fontWeight: 600,
              textDecoration: 'none',
            }}
          >
            Create one
          </Link>
        </p>
      </div>
    </div>
  )
}
