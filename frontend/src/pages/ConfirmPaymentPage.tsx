import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { bankingRequest, formatPaymentAmount, type PaymentDetails, type TransferResult } from '../bankingApi'
import './transferPages.css'

type TransferRequest = {
  recipientAccountNumber: string
  amount: string
  reviewedAt: string
  saveBeneficiary?: boolean
}

type PreviewResponse = { payment: PaymentDetails }
type TransferResponse = { transfer: TransferResult }

function isTransferRequest(value: unknown): value is TransferRequest {
  if (!value || typeof value !== 'object') return false
  const request = value as Record<string, unknown>
  return (
    typeof request.recipientAccountNumber === 'string' &&
    typeof request.amount === 'string' &&
    typeof request.reviewedAt === 'string' &&
    (request.saveBeneficiary === undefined || typeof request.saveBeneficiary === 'boolean')
  )
}

function formatTime(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Time unavailable'
    : new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(date)
}

export default function ConfirmPaymentPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const transferRequest = isTransferRequest(location.state) ? location.state : null
  const [payment, setPayment] = useState<PaymentDetails | null>(null)
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<TransferResult | null>(null)
  const [saveBeneficiary, setSaveBeneficiary] = useState(transferRequest?.saveBeneficiary ?? false)

  useEffect(() => {
    if (!transferRequest) return

    let active = true
    bankingRequest<PreviewResponse>('transfer-preview', {
      method: 'POST',
      body: JSON.stringify({
        recipientAccountNumber: transferRequest.recipientAccountNumber,
        amount: transferRequest.amount,
      }),
    })
      .then(({ payment: details }) => {
        if (active) setPayment(details)
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Unable to load payment details.',
          )
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [transferRequest])

  async function sendPayment() {
    if (!transferRequest) return
    setSending(true)
    setError('')

    try {
      const { transfer } = await bankingRequest<TransferResponse>('transfers', {
        method: 'POST',
        body: JSON.stringify({
          recipientAccountNumber: transferRequest.recipientAccountNumber,
          amount: transferRequest.amount,
          saveBeneficiary,
        }),
      })
      setResult(transfer)
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to send this payment.',
      )
    } finally {
      setSending(false)
    }
  }

  if (!transferRequest) return <Navigate to="/transfer" replace />

  return (
    <main className="payment-page">
      <header className="payment-header">
        <Link className="payment-brand" to="/dashboard">
          <span className="payment-brand-mark">B</span> BankSphere
        </Link>
        <Link className="payment-back-link" to="/transfer">Back to transfer</Link>
      </header>

      <section className="payment-content confirm-content">
        <div className="payment-progress" aria-label="Payment step 2 of 2">
          <span className="complete">✓</span><i /><span className="current">2</span>
          <small>Enter details</small><small>Confirm payment</small>
        </div>

        <div className="payment-card confirmation-card">
          {result ? (
            <div className="payment-success">
              <span className="payment-success-icon">✓</span>
              <p className="payment-kicker">PAYMENT SENT</p>
              <h1>Your transfer is complete</h1>
              <p className="payment-lede">
                {formatPaymentAmount(result.amount, result.currency)} sent to {payment?.to.name}.
              </p>
              {result.beneficiarySaved && (
                <p className="payment-status" role="status">Recipient saved to your beneficiaries.</p>
              )}
              <div className="payment-reference">
                <span>Reference number</span><strong>{result.referenceNumber}</strong>
                <span>Sent at</span><strong>{formatTime(result.createdAt)}</strong>
              </div>
              <button className="payment-primary-button" onClick={() => navigate('/dashboard')}>
                Back to dashboard
              </button>
            </div>
          ) : (
            <>
              <div className="payment-kicker">FINAL REVIEW</div>
              <h1>Confirm your payment</h1>
              <p className="payment-lede">Please check the recipient and amount before sending.</p>

              {loading && <p className="payment-status" role="status">Loading confirmed account details…</p>}
              {error && <p className="payment-error" role="alert">{error}</p>}

              {payment && !loading && (
                <>
                  <div className="payment-total">
                    <span>You&apos;re sending</span>
                    <strong>{formatPaymentAmount(payment.amount, payment.currency)}</strong>
                  </div>

                  <div className="payment-parties">
                    <section>
                      <p className="payment-section-label">FROM</p>
                      <h2>{payment.from.name}</h2>
                      <div className="payment-account-number">{payment.from.accountNumber}</div>
                    </section>
                    <div className="payment-direction" aria-hidden="true">↓</div>
                    <section>
                      <p className="payment-section-label">TO</p>
                      <h2>{payment.to.name}</h2>
                      <div className="payment-account-number">{payment.to.accountNumber}</div>
                    </section>
                  </div>

                  <div className="payment-summary">
                    <div><span>Payment type</span><strong>BankSphere account transfer</strong></div>
                    <div><span>Currency</span><strong>{payment.currency}</strong></div>
                    <div><span>Confirmation time</span><strong>{formatTime(transferRequest.reviewedAt)}</strong></div>
                  </div>
                  <label className="save-beneficiary-option">
                    <input
                      type="checkbox"
                      checked={saveBeneficiary}
                      onChange={(event) => setSaveBeneficiary(event.target.checked)}
                    />
                    <span>
                      <strong>Save this recipient</strong>
                      <small>Add {payment.to.name} to your beneficiaries for next time.</small>
                    </span>
                  </label>
                </>
              )}

              <button
                className="payment-primary-button"
                onClick={() => void sendPayment()}
                disabled={loading || sending || !payment}
              >
                {sending ? 'Sending payment…' : 'Send payment'}
              </button>
              <Link className="payment-edit-link" to="/transfer" state={null}>Edit payment details</Link>
            </>
          )}
        </div>
      </section>
    </main>
  )
}
