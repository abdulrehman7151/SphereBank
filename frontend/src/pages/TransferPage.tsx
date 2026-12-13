import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { bankingRequest } from '../bankingApi'
import './transferPages.css'

type PreviewResponse = { payment: unknown }

export default function TransferPage() {
  const navigate = useNavigate()
  const [accountNumber, setAccountNumber] = useState('')
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setChecking(true)

    try {
      await bankingRequest<PreviewResponse>('transfer-preview', {
        method: 'POST',
        body: JSON.stringify({
          recipientAccountNumber: accountNumber.trim(),
          amount,
        }),
      })
      navigate('/confirm-payment', {
        state: {
          recipientAccountNumber: accountNumber.trim(),
          amount,
          reviewedAt: new Date().toISOString(),
        },
      })
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to find that account.',
      )
    } finally {
      setChecking(false)
    }
  }

  return (
    <main className="payment-page">
      <header className="payment-header">
        <Link className="payment-brand" to="/dashboard">
          <span className="payment-brand-mark">B</span> BankSphere
        </Link>
        <Link className="payment-back-link" to="/dashboard">Back to dashboard</Link>
      </header>

      <section className="payment-content">
        <div className="payment-progress" aria-label="Payment step 1 of 2">
          <span className="current">1</span><i /><span>2</span>
          <small>Enter details</small><small>Confirm payment</small>
        </div>

        <div className="payment-card">
          <div className="payment-kicker">TRANSFER MONEY</div>
          <h1>Who are you sending money to?</h1>
          <p className="payment-lede">Enter the recipient&apos;s account number and the amount to continue.</p>

          <form className="payment-form" onSubmit={handleSubmit}>
            <label>
              Recipient account number
              <input
                type="text"
                name="accountNumber"
                value={accountNumber}
                onChange={(event) => setAccountNumber(event.target.value)}
                placeholder="Enter account number"
                autoComplete="off"
                maxLength={50}
                required
              />
            </label>

            <label>
              Amount
              <div className="payment-amount-field">
                <span aria-hidden="true">PKR</span>
                <input
                  type="number"
                  name="amount"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  min="0.01"
                  max="999999999.99"
                  step="0.01"
                  placeholder="0.00"
                  aria-label="Amount in PKR"
                  required
                />
              </div>
            </label>

            {error && <p className="payment-error" role="alert">{error}</p>}

            <button className="payment-primary-button" type="submit" disabled={checking}>
              {checking ? 'Checking account…' : 'Send'}
            </button>
          </form>

          <p className="payment-security-note">
            We&apos;ll verify the account before showing the payment confirmation.
          </p>
        </div>
      </section>
    </main>
  )
}
