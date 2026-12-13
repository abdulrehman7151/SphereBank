import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { authRequest, saveAuthSession } from '../authApi'
import PasswordInput from '../components/PasswordInput'
import './signupPage.css'

export default function SignupPage() {
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')

    const form = new FormData(event.currentTarget)
    const password = String(form.get('password'))
    const confirmPassword = String(form.get('confirmPassword'))

    if (password !== confirmPassword) {
      setMessage('Passwords do not match. Please check and try again.')
      return
    }

    setLoading(true)
    try {
      const result = await authRequest('signup', {
        name: String(form.get('name')),
        fatherName: String(form.get('fatherName')),
        email: String(form.get('email')),
        phoneNumber: String(form.get('phoneNumber')),
        password,
        gender: String(form.get('gender')),
      })
      saveAuthSession(result.token, result.user)
      navigate('/dashboard', { replace: true })
    } catch (requestError) {
      setMessage(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to create your account.',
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
            <span className="art-kicker">BANKING, MADE PERSONAL</span>
            <h1>A better way to manage your money.</h1>
            <p>One secure place for your everyday banking.</p>
            <div className="art-indicators" aria-hidden="true">
              <span />
              <span />
              <span className="selected" />
            </div>
          </div>
        </aside>

        <section className="signup-content">
          <header className="signup-heading">
            <p className="signup-eyebrow">WELCOME TO BANKSPHERE</p>
            <h2>Create your account</h2>
            <p>Enter your details to get started.</p>
          </header>

          {message && (
            <div className="signup-message error" role="alert">
              {message}
            </div>
          )}

          <form className="signup-form" onSubmit={handleSubmit}>
            <div className="signup-field-row">
              <label>
                Name
                <input
                  name="name"
                  type="text"
                  placeholder="Your full name"
                  autoComplete="name"
                  required
                />
              </label>
              <label>
                Father name
                <input
                  name="fatherName"
                  type="text"
                  placeholder="Father's full name"
                  required
                />
              </label>
            </div>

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
              Phone number
              <input
                name="phoneNumber"
                type="tel"
                placeholder="+92 300 1234567"
                autoComplete="tel"
                required
              />
              <small className="signup-field-hint">
                This number will also be your bank account number.
              </small>
            </label>

            <label>
              Gender
              <select name="gender" defaultValue="" required>
                <option value="" disabled>Select gender</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="non_binary">Non-binary</option>
                <option value="prefer_not_to_say">Prefer not to say</option>
              </select>
            </label>

            <div className="signup-field-row">
              <label>
                Password
                <PasswordInput
                  name="password"
                  placeholder="Create a password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  visibilityLabel="password"
                />
              </label>
              <label>
                Confirm password
                <PasswordInput
                  name="confirmPassword"
                  placeholder="Enter it again"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  visibilityLabel="confirm password"
                />
              </label>
            </div>

            <button className="signup-submit" type="submit" disabled={loading}>
              {loading ? 'Creating account...' : 'Create account'}
            </button>
          </form>

          <p className="signup-login-prompt">
            Already have an account? <Link to="/">Log in</Link>
          </p>
        </section>
      </section>
    </main>
  )
}
