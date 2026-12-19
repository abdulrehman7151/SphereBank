import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { authRequest, saveAuthSession } from '../authApi'
import PasswordInput from '../components/PasswordInput'
import './signupPage.css'

export default function LoginPage() {
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    setLoading(true)
    const form = new FormData(event.currentTarget)

    try {
      const result = await authRequest('login', {
        email: String(form.get('email')),
        password: String(form.get('password')),
      })
      saveAuthSession(result.token, result.user)
      const role = typeof result.user?.role === 'string'
        ? result.user.role.toLowerCase()
        : 'user'
      navigate(
        role === 'admin' ? '/ops-console'
          : role === 'employee' ? '/employee-dashboard'
            : '/dashboard',
        { replace: true },
      )
    } catch (requestError) {
      setMessage(
        requestError instanceof Error ? requestError.message : 'Unable to log in.',
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="signup-shell">
      <section className="signup-card">
        <aside className="signup-art">
          <div className="signup-logo">BankSphere</div>
          <div className="art-copy">
            <span className="art-kicker">WELCOME BACK</span>
            <h1>Your banking, all in one place.</h1>
            <p>Sign in securely to continue.</p>
            <div className="art-indicators" aria-hidden="true">
              <span />
              <span className="selected" />
              <span />
            </div>
          </div>
        </aside>

        <section className="signup-content">
          <header className="signup-heading">
            <p className="signup-eyebrow">BANKSPHERE</p>
            <h2>Log in to your account</h2>
            <p>Enter your email and password to continue.</p>
          </header>

          {message && (
            <div className="signup-message error" role="alert">
              {message}
            </div>
          )}

          <form className="signup-form" onSubmit={handleSubmit}>
            <label>
              Email address
              <input
                name="email"
                type="email"
                placeholder="you@example.com"
                autoComplete="email"
                required
              />
            </label>

            <label>
              Password
              <PasswordInput
                name="password"
                placeholder="Enter your password"
                autoComplete="current-password"
                required
                visibilityLabel="password"
              />
            </label>

            <button className="signup-submit" type="submit" disabled={loading}>
              {loading ? 'Logging in...' : 'Log in'}
            </button>
          </form>

          <p className="signup-login-prompt">
            Don&apos;t have an account?             <Link to="/singup">Create account</Link>
          </p>
        </section>
      </section>
    </main>
  )
}
