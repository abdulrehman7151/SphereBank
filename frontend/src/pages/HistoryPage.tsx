import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { bankingRequest, formatPaymentAmount } from '../bankingApi'
import './dashboardPage.css'
import './historyPage.css'

type HistoryPeriod = 'daily' | 'monthly' | 'yearly'

type TransactionHistoryEntry = {
  entryId: string
  referenceNumber: string | null
  transactionType: string | null
  status: string | null
  createdAt: string | null
  entryType: string | null
  amount: string | null
  currency: string | null
  counterpartyName: string | null
}

type HistoryResponse = { activity: TransactionHistoryEntry[] }

const periods: { value: HistoryPeriod; label: string }[] = [
  { value: 'daily', label: 'Daily' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
]

function readFirstName() {
  const storedUser = localStorage.getItem('banksphere_user')
  if (!storedUser) return 'Y'

  try {
    const user = JSON.parse(storedUser) as { name?: string }
    return user.name?.trim().split(/\s+/)[0]?.slice(0, 1).toUpperCase() || 'Y'
  } catch {
    return 'Y'
  }
}

function formatActivityDate(value: string | null) {
  if (!value) return 'Date unavailable'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function csvCell(value: string) {
  const safeValue = /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value
  return `"${safeValue.replaceAll('"', '""')}"`
}

function downloadCsv(entries: TransactionHistoryEntry[], period: HistoryPeriod) {
  const rows = [
    ['Date', 'Transaction', 'Counterparty', 'Direction', 'Status', 'Amount', 'Currency', 'Reference'],
    ...entries.map((entry) => [
      entry.createdAt || '',
      entry.transactionType || '',
      entry.counterpartyName || '',
      entry.entryType || '',
      entry.status || '',
      entry.amount || '',
      entry.currency || '',
      entry.referenceNumber || '',
    ]),
  ]
  const content = rows.map((row) => row.map(csvCell).join(',')).join('\r\n')
  const file = new Blob([content], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = `transaction-history-${period}-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

function Icon({ name }: { name: 'menu' | 'close' | 'overview' | 'account' | 'transfer' | 'history' | 'download' }) {
  const paths = {
    menu: <path d="M4 6h16M4 12h16M4 18h16" />,
    close: <path d="m6 6 12 12M18 6 6 18" />,
    overview: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
    account: <><rect x="3" y="5" width="18" height="15" rx="2.5" /><path d="M3 9h18M16 15h.01" /></>,
    transfer: <path d="M7 17 17 7M7 7h10v10" />,
    history: <><path d="M3 12a9 9 0 1 0 2.64-6.36L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></>,
    download: <><path d="M12 3v12m-5-5 5 5 5-5M4 20h16" /></>,
  }

  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  )
}

export default function HistoryPage() {
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [period, setPeriod] = useState<HistoryPeriod>('monthly')
  const [entries, setEntries] = useState<TransactionHistoryEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const avatar = readFirstName()

  useEffect(() => {
    let active = true
    bankingRequest<HistoryResponse>(`history?period=${period}`)
      .then(({ activity }) => {
        if (active) setEntries(activity)
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Unable to load transaction history.',
          )
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [period])

  function openPage(path: string) {
    setSidebarOpen(false)
    navigate(path)
  }

  function selectPeriod(nextPeriod: HistoryPeriod) {
    setLoading(true)
    setError('')
    setPeriod(nextPeriod)
  }

  function handleLogout() {
    localStorage.removeItem('banksphere_token')
    localStorage.removeItem('banksphere_user')
    navigate('/', { replace: true })
  }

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
          <button
            className="sidebar-close"
            aria-label="Close navigation"
            onClick={() => setSidebarOpen(false)}
          >
            <Icon name="close" />
          </button>
        </div>

        <p className="sidebar-label">MENU</p>
        <nav className="sidebar-nav" aria-label="Main navigation">
          <button className="nav-item" onClick={() => openPage('/dashboard')}>
            <Icon name="overview" /><span>Overview</span>
          </button>
          <button className="nav-item" onClick={() => openPage('/my-account')}>
            <Icon name="account" /><span>My account</span>
          </button>
          <button className="nav-item" onClick={() => openPage('/transfer')}>
            <Icon name="transfer" /><span>Transfers</span>
          </button>
          <button className="nav-item active" aria-current="page">
            <Icon name="history" /><span>Transaction history</span>
          </button>
        </nav>

        <div className="sidebar-bottom">
          <button className="profile-button" onClick={handleLogout} title="Sign out">
            <span className="avatar">{avatar}</span>
            <span className="profile-info"><strong>Your account</strong><small>Sign out</small></span>
            <span className="profile-more">···</span>
          </button>
        </div>
      </aside>

      <main className="bank-main">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="menu-toggle"
              aria-label="Open navigation"
              onClick={() => setSidebarOpen(true)}
            >
              <Icon name="menu" />
            </button>
            <div className="breadcrumb">Pages <span>/</span> <strong>Transaction history</strong></div>
          </div>
          <div className="topbar-actions">
            <span className="secure-label"><span /> Secure connection</span>
            <button className="top-avatar" aria-label="Sign out" onClick={handleLogout}>{avatar}</button>
          </div>
        </header>

        <div className="dashboard-content history-content">
          <section className="welcome-row">
            <div>
              <p className="eyebrow">ACCOUNT ACTIVITY</p>
              <h1>Transaction history</h1>
              <p className="welcome-subtitle">Review your daily, monthly, or yearly transactions.</p>
            </div>
            <button
              className="outline-button history-download"
              type="button"
              disabled={loading || Boolean(error)}
              onClick={() => downloadCsv(entries, period)}
            >
              <Icon name="download" /> Download CSV
            </button>
          </section>

          <div className="history-toolbar">
            <div className="history-periods" role="group" aria-label="Filter transaction history by period">
              {periods.map((option) => (
                <button
                  className={`history-period${period === option.value ? ' active' : ''}`}
                  key={option.value}
                  type="button"
                  aria-pressed={period === option.value}
                  onClick={() => selectPeriod(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <p className="history-period-note">
              {period === 'daily' ? 'Today' : period === 'monthly' ? 'This month' : 'This year'}
            </p>
          </div>

          <section className="activity-card history-card" aria-label="Transaction list">
            <div className="section-heading">
              <div><h2>Transactions</h2><p>{entries.length} shown</p></div>
            </div>
            <div className="transaction-list history-list">
              {loading ? (
                <p className="activity-message" role="status">Loading transaction history…</p>
              ) : error ? (
                <p className="activity-message error" role="alert">{error}</p>
              ) : entries.length === 0 ? (
                <p className="activity-message" role="status">No transactions for this period.</p>
              ) : entries.map((entry) => {
                const incoming = entry.entryType?.toUpperCase() === 'CREDIT'
                const transactionName = (entry.transactionType || 'Transaction').replaceAll('_', ' ')
                const title = entry.counterpartyName
                  ? `${incoming ? 'Received from' : 'Sent to'} ${entry.counterpartyName}`
                  : transactionName
                const formattedAmount = entry.amount !== null && entry.currency
                  ? formatPaymentAmount(entry.amount, entry.currency)
                  : 'Amount unavailable'

                return (
                  <div className="transaction-row" key={entry.entryId}>
                    <span className={`transaction-icon ${incoming ? 'incoming' : 'outgoing'}`}>
                      {incoming ? '+' : '−'}
                    </span>
                    <span className="transaction-info">
                      <strong>{title}</strong>
                      <small>{formatActivityDate(entry.createdAt)} · {transactionName} · {entry.status || 'Status unavailable'}</small>
                    </span>
                    <strong className={`transaction-amount ${incoming ? 'positive' : 'negative'}`}>
                      {incoming ? '+' : '−'}{formattedAmount}
                    </strong>
                  </div>
                )
              })}
            </div>
          </section>
        </div>
      </main>
    </div>
  )
}
