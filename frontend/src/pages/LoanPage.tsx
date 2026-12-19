import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { bankingRequest, formatPaymentAmount } from '../bankingApi'
import './dashboardPage.css'
import './loanPage.css'

type Loan = {
  loanId: string
  principalAmount: string
  interestRate: number
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'PAID'
  createdAt: string | null
  approvedAt: string | null
  paidAt: string | null
  monthsElapsed?: number
  payoffAmount?: string
}

type LoanDetails = {
  account: {
    accountNumber: string
    currency: string
    balance: string
    status: string
  } | null
  eligibility: {
    eligible: boolean
    reason: string | null
    maximumLoanAmount: string | null
    interestRateMonthly: number
  }
  hasOutstandingLoan: boolean
  loan: Loan | null
}

function readUserName() {
  const storedUser = localStorage.getItem('banksphere_user')
  if (!storedUser) return 'Your account'
  try {
    const user = JSON.parse(storedUser) as { name?: string }
    return user.name || 'Your account'
  } catch {
    return 'Your account'
  }
}

function formatDate(value: string | null) {
  if (!value) return 'Date unavailable'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

function Icon({ name }: { name: 'menu' | 'close' | 'overview' | 'account' | 'transfer' | 'loan' }) {
  const paths = {
    menu: <path d="M4 6h16M4 12h16M4 18h16" />,
    close: <path d="m6 6 12 12M18 6 6 18" />,
    overview: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
    account: <><rect x="3" y="5" width="18" height="15" rx="2.5" /><path d="M3 9h18M16 15h.01" /></>,
    transfer: <path d="M7 17 17 7M7 7h10v10" />,
    loan: <><path d="M4 7h16v13H4zM8 7V5a4 4 0 0 1 8 0v2" /><path d="M8 13h8M8 16h5" /></>,
  }

  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  )
}

export default function LoanPage() {
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [details, setDetails] = useState<LoanDetails | null>(null)
  const [amount, setAmount] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const userName = readUserName()

  useEffect(() => {
    let active = true
    bankingRequest<LoanDetails>('loans/me')
      .then((response) => {
        if (active) setDetails(response)
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Unable to load loan information.',
          )
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  function handleLogout() {
    localStorage.removeItem('banksphere_token')
    localStorage.removeItem('banksphere_user')
    navigate('/', { replace: true })
  }

  async function applyForLoan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    setSubmitting(true)
    try {
      const { loan } = await bankingRequest<{ loan: Loan }>('loans', {
        method: 'POST',
        body: JSON.stringify({ amount }),
      })
      setDetails((current) => current
        ? { ...current, hasOutstandingLoan: true, loan }
        : current)
      setAmount('')
      setNotice('Your loan request was submitted and is waiting for review.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to apply for a loan.')
    } finally {
      setSubmitting(false)
    }
  }

  async function payLoan() {
    setError('')
    setNotice('')
    setSubmitting(true)
    try {
      const { loan: paidLoan } = await bankingRequest<{
        loan: {
          loanId: string
          status: 'PAID'
          paidAmount: string
          accountBalance: string
          monthsElapsed: number
        }
      }>('loans/pay', { method: 'POST' })
      setDetails((current) => current
        ? {
            ...current,
            hasOutstandingLoan: false,
            account: current.account
              ? { ...current.account, balance: paidLoan.accountBalance }
              : null,
            loan: current.loan
              ? { ...current.loan, status: 'PAID', paidAt: new Date().toISOString() }
              : current.loan,
          }
        : current)
      setNotice(`Loan paid in full: ${formatPaymentAmount(paidLoan.paidAmount, 'PKR')}.`)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to pay this loan.')
    } finally {
      setSubmitting(false)
    }
  }

  const loan = details?.loan
  const canApply = Boolean(details?.eligibility.eligible && !details.hasOutstandingLoan)

  return (
    <div className={`bank-app${sidebarOpen ? ' sidebar-open' : ''}`}>
      {sidebarOpen && (
        <button
          className="sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <aside className="bank-sidebar">
        <div className="bank-brand">
          <div className="brand-mark">B</div>
          <span>banksphere</span>
          <button className="sidebar-close" aria-label="Close navigation" onClick={() => setSidebarOpen(false)}>
            <Icon name="close" />
          </button>
        </div>
        <p className="sidebar-label">MENU</p>
        <nav className="sidebar-nav" aria-label="Main navigation">
          <button className="nav-item" onClick={() => navigate('/dashboard')}>
            <Icon name="overview" /><span>Overview</span>
          </button>
          <button className="nav-item" onClick={() => navigate('/my-account')}>
            <Icon name="account" /><span>My account</span>
          </button>
          <button className="nav-item" onClick={() => navigate('/transfer')}>
            <Icon name="transfer" /><span>Transfers</span>
          </button>
          <button className="nav-item active" aria-current="page">
            <Icon name="loan" /><span>Loans</span>
          </button>
        </nav>
        <div className="sidebar-bottom">
          <button className="profile-button" onClick={handleLogout} title="Sign out">
            <span className="avatar">{userName.slice(0, 1).toUpperCase()}</span>
            <span className="profile-info"><strong>{userName}</strong><small>Sign out</small></span>
            <span className="profile-more">···</span>
          </button>
        </div>
      </aside>

      <main className="bank-main">
        <header className="topbar">
          <div className="topbar-left">
            <button className="menu-toggle" aria-label="Open navigation" onClick={() => setSidebarOpen(true)}>
              <Icon name="menu" />
            </button>
            <div className="breadcrumb">Pages <span>/</span> <strong>Loans</strong></div>
          </div>
          <div className="topbar-actions">
            <span className="secure-label"><span /> Secure connection</span>
            <button className="top-avatar" aria-label="Sign out" onClick={handleLogout}>
              {userName.slice(0, 1).toUpperCase()}
            </button>
          </div>
        </header>

        <div className="dashboard-content loan-content">
          <section className="welcome-row">
            <div>
              <p className="eyebrow">LOAN SERVICES</p>
              <h1>Your loan</h1>
              <p className="welcome-subtitle">Apply for an eligible loan or pay off your approved loan.</p>
            </div>
          </section>

          {error && <p className="loan-message error" role="alert">{error}</p>}
          {notice && <p className="loan-message success" role="status">{notice}</p>}

          <section className="overview-grid loan-overview">
            <article className="account-card loan-summary-card">
              <div className="section-heading">
                <div><h2>Eligibility</h2><p>Based on your current account</p></div>
              </div>
              {loading ? (
                <p className="activity-message" role="status">Checking eligibility…</p>
              ) : details ? (
                <>
                  <div className="loan-balance-summary">
                    <span>Current account balance</span>
                    <strong>{details.account
                      ? formatPaymentAmount(details.account.balance, details.account.currency)
                      : 'Unavailable'}</strong>
                  </div>
                  <div className="loan-balance-summary">
                    <span>Maximum loan available</span>
                    <strong>{details.eligibility.maximumLoanAmount
                      ? formatPaymentAmount(details.eligibility.maximumLoanAmount, 'PKR')
                      : 'Not eligible'}</strong>
                  </div>
                  <p className={`loan-eligibility-note${details.eligibility.eligible ? ' eligible' : ''}`}>
                    {details.eligibility.eligible
                      ? 'Your account meets the current requirements.'
                      : details.eligibility.reason}
                  </p>
                </>
              ) : null}
            </article>

            <article className="account-card loan-summary-card">
              <div className="section-heading">
                <div><h2>Loan terms</h2><p>How interest and repayment work</p></div>
              </div>
              <div className="loan-balance-summary">
                <span>Interest rate</span>
                <strong>2.5% per month</strong>
              </div>
              <p className="loan-eligibility-note">
                Interest is simple and based on completed months since approval. Pay the full amount manually with the Pay loan button; no automatic deductions are made.
              </p>
            </article>
          </section>

          {loan?.status === 'PENDING' && (
            <section className="activity-card loan-panel">
              <h2>Application under review</h2>
              <p className="loan-status-copy">
                Your request for {formatPaymentAmount(loan.principalAmount, 'PKR')} was submitted on {formatDate(loan.createdAt)}.
              </p>
            </section>
          )}

          {loan?.status === 'APPROVED' && (
            <section className="activity-card loan-panel">
              <h2>Loan approved</h2>
              <p className="loan-status-copy">
                Approved on {formatDate(loan.approvedAt)}. Your account has been credited with {formatPaymentAmount(loan.principalAmount, 'PKR')}.
              </p>
              <div className="loan-payoff">
                <span>Full payoff amount · {loan.monthsElapsed || 0} completed months of interest</span>
                <strong>{formatPaymentAmount(loan.payoffAmount || loan.principalAmount, 'PKR')}</strong>
              </div>
              <button
                className="loan-action-button approve loan-pay-button"
                type="button"
                disabled={submitting}
                onClick={() => void payLoan()}
              >
                {submitting ? 'Processing…' : 'Pay loan'}
              </button>
            </section>
          )}

          {loan?.status === 'REJECTED' && (
            <section className="activity-card loan-panel">
              <h2>Previous request declined</h2>
              <p className="loan-status-copy">You may submit a new application if you are eligible.</p>
            </section>
          )}

          {loan?.status === 'PAID' && (
            <section className="activity-card loan-panel">
              <h2>Loan paid</h2>
              <p className="loan-status-copy">Your previous loan has been paid in full.</p>
            </section>
          )}

          {!details?.hasOutstandingLoan && (
            <section className="activity-card loan-panel">
              <div className="section-heading">
                <div><h2>Apply for a loan</h2><p>Applications are reviewed by an administrator.</p></div>
              </div>
              <form className="loan-application-form" onSubmit={(event) => void applyForLoan(event)}>
                <label>
                  Requested amount (PKR)
                  <input
                    type="number"
                    value={amount}
                    onChange={(event) => setAmount(event.target.value)}
                    min="0.01"
                    max={details?.eligibility.maximumLoanAmount || undefined}
                    step="0.01"
                    placeholder="Enter an amount"
                    disabled={!canApply || submitting}
                    required
                  />
                </label>
                <button
                  className="loan-action-button approve"
                  type="submit"
                  disabled={!canApply || submitting || loading}
                >
                  {submitting ? 'Submitting…' : 'Apply for loan'}
                </button>
              </form>
              {!loading && !details?.eligibility.eligible && (
                <p className="loan-form-hint">{details?.eligibility.reason}</p>
              )}
              {details?.eligibility.eligible && (
                <p className="loan-form-hint">
                  Maximum available: {formatPaymentAmount(details.eligibility.maximumLoanAmount || '0', 'PKR')}. Your application must be approved before funds are added to your account.
                </p>
              )}
            </section>
          )}
        </div>
      </main>
    </div>
  )
}
