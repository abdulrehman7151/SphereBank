import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { bankingRequest, formatPaymentAmount } from '../bankingApi'
import './myAccountPage.css'

type AccountProfile = {
  userId: string
  name: string
  fatherName: string
  email: string
  phoneNumber: string | null
  gender: string
  role: string
  status: string
  createdAt: string | null
  kycStatus: string | null
}

type BankAccount = {
  accountId: string
  accountNumber: string | null
  currency: string | null
  balance: string | null
  status: string | null
  openedAt: string | null
  accountType: string | null
  branchCode: string | null
  branchName: string | null
  branchAddress: string | null
}

type AccountResponse = {
  profile: AccountProfile
  account: BankAccount | null
}

function formatDate(value: string | null) {
  if (!value) return 'Not available'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Not available'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

function formatBalance(account: BankAccount) {
  if (account.balance === null || !account.currency) return 'Unavailable'
  return formatPaymentAmount(account.balance, account.currency)
}

function formatValue(value: string | null | undefined) {
  return value?.trim() || 'Not provided'
}

export default function MyAccountPage() {
  const [data, setData] = useState<AccountResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [copyMessage, setCopyMessage] = useState('')

  useEffect(() => {
    let active = true
    bankingRequest<AccountResponse>('my-account')
      .then((accountData) => {
        if (active) setData(accountData)
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Unable to load account details.',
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

  async function copyAccountNumber(value: string | null) {
    if (!value) return

    try {
      await navigator.clipboard.writeText(value)
      setCopyMessage('Account number copied.')
    } catch {
      setCopyMessage('Unable to copy the account number.')
    }
  }

  const profile = data?.profile
  const account = data?.account

  return (
    <main className="my-account-page">
      <header className="my-account-header">
        <Link className="my-account-brand" to="/dashboard">
          <span className="my-account-mark">B</span> BankSphere
        </Link>
        <nav aria-label="Account navigation">
          <Link to="/dashboard">Overview</Link>
          <Link to="/transfer">Transfer</Link>
          <Link className="selected" to="/my-account">My account</Link>
        </nav>
      </header>

      <section className="my-account-content">
        <p className="my-account-eyebrow">YOUR BANKING PROFILE</p>
        <h1>My account</h1>
        <p className="my-account-lede">Your personal and bank account information.</p>

        {loading && <p className="my-account-notice" role="status">Loading your information…</p>}
        {error && <p className="my-account-notice error" role="alert">{error}</p>}

        {profile && (
          <>
            <section className="my-account-profile-card">
              <div className="profile-summary">
                <span className="profile-initials">
                  {profile.name.trim().slice(0, 1).toUpperCase()}
                </span>
                <div>
                  <p className="my-account-eyebrow">ACCOUNT HOLDER</p>
                  <h2>{profile.name}</h2>
                  <p>{profile.email}</p>
                </div>
                <span className={`profile-status${profile.status.toUpperCase() === 'ACTIVE' ? ' active' : ''}`}>
                  {profile.status}
                </span>
              </div>

              <div className="my-account-section-heading">
                <h2>Personal information</h2>
                <span>Profile details</span>
              </div>
              <div className="my-account-detail-grid">
                <div><span>Full name</span><strong>{profile.name}</strong></div>
                <div><span>Father&apos;s name</span><strong>{formatValue(profile.fatherName)}</strong></div>
                <div><span>Email address</span><strong>{profile.email}</strong></div>
                <div><span>Phone number</span><strong>{formatValue(profile.phoneNumber)}</strong></div>
                <div><span>Gender</span><strong>{formatValue(profile.gender)}</strong></div>
                <div><span>Customer verification</span><strong>{formatValue(profile.kycStatus)}</strong></div>
                <div><span>Member since</span><strong>{formatDate(profile.createdAt)}</strong></div>
              </div>
            </section>

            {account ? (
              <section className="my-bank-account-card">
                <div className="my-bank-account-heading">
                  <div>
                    <p className="my-account-eyebrow">BANK ACCOUNT</p>
                    <h2>{account.accountType || 'Personal account'}</h2>
                  </div>
                  <span className={`bank-account-status${account.status?.toUpperCase() === 'ACTIVE' ? ' active' : ''}`}>
                    {account.status || 'Status unavailable'}
                  </span>
                </div>

                <div className="my-bank-balance">
                  <span>Current balance</span>
                  <strong>{formatBalance(account)}</strong>
                </div>

                <div className="my-account-section-heading">
                  <h2>Account details</h2>
                  <span>Private to your profile</span>
                </div>
                <div className="my-account-detail-grid">
                  <div className="account-number-detail">
                    <span>Account number</span>
                    <strong>{formatValue(account.accountNumber)}</strong>
                    {account.accountNumber && (
                      <button type="button" onClick={() => void copyAccountNumber(account.accountNumber)}>
                        Copy
                      </button>
                    )}
                  </div>
                  <div><span>Currency</span><strong>{formatValue(account.currency)}</strong></div>
                  <div><span>Account type</span><strong>{formatValue(account.accountType)}</strong></div>
                  <div><span>Account status</span><strong>{formatValue(account.status)}</strong></div>
                  <div><span>Opened</span><strong>{formatDate(account.openedAt)}</strong></div>
                  <div><span>Branch</span><strong>{formatValue(account.branchName)}</strong></div>
                  <div><span>Branch code</span><strong>{formatValue(account.branchCode)}</strong></div>
                  <div className="branch-address"><span>Branch address</span><strong>{formatValue(account.branchAddress)}</strong></div>
                </div>
                {copyMessage && <p className="account-copy-message" role="status">{copyMessage}</p>}
              </section>
            ) : (
              !loading && (
                <p className="my-account-notice">
                  Your personal profile is available, but no bank account is linked to it yet.
                </p>
              )
            )}
          </>
        )}
      </section>
    </main>
  )
}
