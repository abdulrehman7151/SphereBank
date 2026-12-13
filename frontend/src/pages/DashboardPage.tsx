import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { bankingRequest, formatPaymentAmount } from '../bankingApi'
import './dashboardPage.css'

type Action = 'transfer' | 'deposit' | 'pay' | 'card' | 'statement' | 'help' | 'settings' | 'notifications' | null

type DashboardUser = {
  name?: string
}

type DashboardAccount = {
  accountNumber: string | null
  currency: string | null
  balance: string | null
  status: string | null
  accountType: string | null
}

type DashboardAccountResponse = {
  account: DashboardAccount | null
}

type RecentActivity = {
  entryId: string
  transactionType: string
  status: string
  createdAt: string
  entryType: string
  amount: string | null
  currency: string | null
  counterpartyName: string | null
}

type RecentActivityResponse = {
  activity: RecentActivity[]
}

function formatActivityDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

const actionDetails: Record<Exclude<Action, null>, { title: string; description: string; button: string }> = {
  transfer: {
    title: 'Send a transfer',
    description: 'Move money to another account. Transfers are unavailable in this demo.',
    button: 'Review transfer',
  },
  deposit: {
    title: 'Add money',
    description: 'Add funds to your account. Deposits are unavailable in this demo.',
    button: 'Continue',
  },
  pay: {
    title: 'Pay a bill',
    description: 'Manage a bill payment. Payments are unavailable in this demo.',
    button: 'Review payment',
  },
  card: {
    title: 'Manage your card',
    description: 'Card controls will be available when your account is connected.',
    button: 'Save changes',
  },
  statement: {
    title: 'Download statement',
    description: 'Statements will be available once this dashboard is connected to your account.',
    button: 'Check availability',
  },
  help: {
    title: 'Help center',
    description: 'Our support team can help with account questions and banking services.',
    button: 'Contact support',
  },
  settings: {
    title: 'Account settings',
    description: 'Account preferences will be available when your account is connected.',
    button: 'Review settings',
  },
  notifications: {
    title: 'Notifications',
    description: 'You’re all caught up. New account notifications will appear here.',
    button: 'Done',
  },
}

function readUser(): DashboardUser | null {
  const storedUser = localStorage.getItem('banksphere_user')
  if (!storedUser) return null

  try {
    return JSON.parse(storedUser) as DashboardUser
  } catch {
    return null
  }
}

function Icon({ name }: { name: string }) {
  const paths: Record<string, React.ReactNode> = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
    wallet: <><rect x="3" y="5" width="18" height="15" rx="2.5" /><path d="M3 9h18M16 15h.01" /><path d="M6 5V4a2 2 0 0 1 2-2h10" /></>,
    arrow: <><path d="M7 17 17 7M7 7h10v10" /></>,
    receipt: <><path d="M5 3h14v18l-3-2-4 2-4-2-3 2z" /><path d="M8 8h8M8 12h8M8 16h4" /></>,
    card: <><rect x="2.5" y="5" width="19" height="14" rx="2.5" /><path d="M3 10h18M7 15h3" /></>,
    help: <><circle cx="12" cy="12" r="9" /><path d="M9.6 9a2.5 2.5 0 1 1 4.2 1.8c-1.1 1-1.8 1.4-1.8 3M12 17h.01" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 2Z" transform="translate(-1 -1)" /></>,
    bell: <><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>,
    menu: <><path d="M4 6h16M4 12h16M4 18h16" /></>,
    close: <><path d="m6 6 12 12M18 6 6 18" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    chevron: <path d="m9 18 6-6-6-6" />,
    eye: <><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" /><circle cx="12" cy="12" r="2.5" /></>,
    download: <><path d="M12 3v12m-5-5 5 5 5-5M4 20h16" /></>,
  }

  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {paths[name] ?? paths.grid}
    </svg>
  )
}

export default function DashboardPage() {
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [action, setAction] = useState<Action>(null)
  const [notice, setNotice] = useState('')
  const [balanceVisible, setBalanceVisible] = useState(true)
  const [account, setAccount] = useState<DashboardAccount | null>(null)
  const [accountLoading, setAccountLoading] = useState(true)
  const [accountError, setAccountError] = useState('')
  const [recentActivity, setRecentActivity] = useState<RecentActivity[]>([])
  const [activityLoading, setActivityLoading] = useState(true)
  const [activityError, setActivityError] = useState('')
  const user = readUser()
  const firstName = user?.name?.trim().split(/\s+/)[0] || 'there'
  const hasBalance = Boolean(account && account.balance !== null && account.currency)
  const balanceText = account && account.balance !== null && account.currency
    ? formatPaymentAmount(account.balance, account.currency)
    : accountLoading
      ? 'Loading…'
      : account
        ? 'Unavailable'
        : accountError
        ? 'Unavailable'
        : 'No account'
  const balanceCaption = account
    ? hasBalance
      ? 'Available in your bank account'
      : 'Balance unavailable'
    : accountLoading
      ? 'Loading account details…'
      : accountError || 'No bank account is available for this profile.'
  const maskedAccountNumber = account?.accountNumber
    ? `•••• ${account.accountNumber.slice(-4)}`
    : 'Not available'

  useEffect(() => {
    let active = true
    bankingRequest<DashboardAccountResponse>('my-account')
      .then((response) => {
        if (active) setAccount(response.account)
      })
      .catch((requestError: unknown) => {
        if (active) {
          setAccountError(
            requestError instanceof Error
              ? requestError.message
              : 'Unable to load your account balance.',
          )
        }
      })
      .finally(() => {
        if (active) setAccountLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    bankingRequest<RecentActivityResponse>('recent-activity')
      .then((response) => {
        if (active) setRecentActivity(response.activity)
      })
      .catch((requestError: unknown) => {
        if (active) {
          setActivityError(
            requestError instanceof Error
              ? requestError.message
              : 'Unable to load recent activity.',
          )
        }
      })
      .finally(() => {
        if (active) setActivityLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  function openAction(nextAction: Exclude<Action, null>) {
    setNotice('')
    setAction(nextAction)
  }

  function handleActionSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setNotice('This demo is not connected to a bank. Nothing has been submitted.')
  }

  function handleLogout() {
    localStorage.removeItem('banksphere_token')
    localStorage.removeItem('banksphere_user')
    navigate('/', { replace: true })
  }

  function jumpTo(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    setSidebarOpen(false)
  }

  return (
    <div className={`bank-app${sidebarOpen ? ' sidebar-open' : ''}`}>
      {sidebarOpen && <button className="sidebar-backdrop" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />}
      <aside className="bank-sidebar">
        <div className="bank-brand">
          <div className="brand-mark">B</div>
          <span>banksphere</span>
          <button className="sidebar-close" aria-label="Close navigation" onClick={() => setSidebarOpen(false)}><Icon name="close" /></button>
        </div>

        <p className="sidebar-label">MENU</p>
        <nav className="sidebar-nav" aria-label="Main navigation">
          <button className="nav-item active" onClick={() => jumpTo('overview')}><Icon name="grid" /><span>Overview</span></button>
          <button className="nav-item" onClick={() => navigate('/my-account')}><Icon name="wallet" /><span>My account</span></button>
          <button className="nav-item" onClick={() => navigate('/transfer')}><Icon name="arrow" /><span>Transfers</span></button>
          <button className="nav-item" onClick={() => openAction('pay')}><Icon name="receipt" /><span>Bill payments</span></button>
          <button className="nav-item" onClick={() => jumpTo('cards')}><Icon name="card" /><span>My cards</span></button>
          <button className="nav-item" onClick={() => jumpTo('activity')}><Icon name="receipt" /><span>Activity</span></button>
        </nav>

        <p className="sidebar-label support-label">SUPPORT</p>
        <nav className="sidebar-nav" aria-label="Support">
          <button className="nav-item" onClick={() => openAction('help')}><Icon name="help" /><span>Help center</span></button>
          <button className="nav-item" onClick={() => openAction('settings')}><Icon name="settings" /><span>Settings</span></button>
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-help">
            <div className="help-spark">✦</div>
            <p>Need a hand?</p>
            <span>Our team is here for you.</span>
            <button onClick={() => openAction('help')}>Get support <Icon name="chevron" /></button>
          </div>
          <button className="profile-button" onClick={handleLogout} title="Sign out">
            <span className="avatar">{firstName.slice(0, 1).toUpperCase()}</span>
            <span className="profile-info"><strong>{user?.name || 'Your account'}</strong><small>Personal account</small></span>
            <span className="profile-more">···</span>
          </button>
        </div>
      </aside>

      <main className="bank-main" id="overview">
        <header className="topbar">
          <div className="topbar-left">
            <button className="menu-toggle" aria-label="Open navigation" onClick={() => setSidebarOpen(true)}><Icon name="menu" /></button>
            <div className="breadcrumb">Pages <span>/</span> <strong>Overview</strong></div>
          </div>
          <div className="topbar-actions">
            <span className="secure-label"><span /> Secure connection</span>
            <button className="icon-button notification-button" aria-label="Notifications" onClick={() => openAction('notifications')}><Icon name="bell" /><i /></button>
            <button className="top-avatar" aria-label="Sign out" onClick={handleLogout}>{firstName.slice(0, 1).toUpperCase()}</button>
          </div>
        </header>

        <div className="dashboard-content">
          <section className="welcome-row">
            <div>
              <p className="eyebrow">SUNDAY, DECEMBER 13, 2026</p>
              <h1>Good morning, {firstName} <span className="wave">✦</span></h1>
              <p className="welcome-subtitle">Here&apos;s what&apos;s happening with your money today.</p>
            </div>
            <button className="outline-button" onClick={() => openAction('statement')}><Icon name="download" /> Download statement</button>
          </section>

          <div className="demo-banner"><span className="demo-dot" /> Account activity is live <span>Spending insights are sample data.</span></div>

          <section className="overview-grid" aria-label="Account overview">
            <article className="balance-card">
              <div className="balance-card-top">
                <span className="balance-label">Current balance <span className="balance-currency">{account?.currency || '---'}</span></span>
                <button className="balance-eye" aria-label={balanceVisible ? 'Hide balance' : 'Show balance'} onClick={() => setBalanceVisible(!balanceVisible)}><Icon name="eye" /></button>
              </div>
              <p className="balance-amount" aria-live="polite">{balanceVisible ? balanceText : '••••••••'}</p>
              <p className="balance-caption">{balanceCaption}</p>
              <div className="balance-separator" />
              <div className="balance-card-bottom">
                <div><small>Account status</small><strong>{account?.status || (accountLoading ? 'Loading…' : 'Unavailable')}</strong></div>
                <div><small>Account number</small><strong>{maskedAccountNumber}</strong></div>
              </div>
            </article>

            <article className="account-card" id="accounts">
              <div className="section-heading">
                <div><h2>My account</h2><p>Your bank account details</p></div>
                <button className="more-button" aria-label="Open my account" onClick={() => navigate('/my-account')}>···</button>
              </div>
              {account ? (
                <div className="account-row">
                  <div className="account-icon checking"><Icon name="wallet" /></div>
                  <div className="account-details">
                    <strong>{account.accountType || 'Bank account'}</strong>
                    <small>{maskedAccountNumber} · {account.status || 'Status unavailable'}</small>
                  </div>
                  <div className="account-balance">
                    <strong>{account.balance !== null && account.currency ? formatPaymentAmount(account.balance, account.currency) : 'Unavailable'}</strong>
                    <small>Current balance</small>
                  </div>
                </div>
              ) : (
                <p className="account-empty" role={accountError ? 'alert' : 'status'}>
                  {accountLoading ? 'Loading account details…' : accountError || 'No bank account is available for this profile.'}
                </p>
              )}
              <button className="account-link" onClick={() => navigate('/my-account')}>View account details <Icon name="chevron" /></button>
            </article>
          </section>

          <section className="quick-actions-section">
            <div className="section-heading quick-heading"><div><h2>Quick actions</h2><p>Move your money with ease</p></div></div>
            <div className="quick-actions">
              <button className="quick-action" onClick={() => navigate('/transfer')}><span className="quick-icon transfer-icon"><Icon name="arrow" /></span><span><strong>Transfer money</strong><small>Send to anyone</small></span><Icon name="chevron" /></button>
              <button className="quick-action" onClick={() => openAction('deposit')}><span className="quick-icon add-icon"><Icon name="plus" /></span><span><strong>Add money</strong><small>Top up your balance</small></span><Icon name="chevron" /></button>
              <button className="quick-action" onClick={() => openAction('pay')}><span className="quick-icon pay-icon"><Icon name="receipt" /></span><span><strong>Pay a bill</strong><small>Manage your bills</small></span><Icon name="chevron" /></button>
              <button className="quick-action" onClick={() => openAction('card')}><span className="quick-icon card-icon"><Icon name="card" /></span><span><strong>Manage cards</strong><small>Controls &amp; settings</small></span><Icon name="chevron" /></button>
            </div>
          </section>

          <section className="lower-grid">
            <article className="activity-card" id="activity">
              <div className="section-heading">
                <div><h2>Recent activity</h2><p>Your latest account transactions</p></div>
                <button className="text-button" onClick={() => jumpTo('activity')}>View all <Icon name="chevron" /></button>
              </div>
              <div className="transaction-list">
                {activityLoading ? (
                  <p className="activity-message" role="status">Loading recent activity…</p>
                ) : activityError ? (
                  <p className="activity-message error" role="alert">{activityError}</p>
                ) : recentActivity.length === 0 ? (
                  <p className="activity-message" role="status">No account activity yet.</p>
                ) : recentActivity.map((item) => {
                  const incoming = item.entryType.toUpperCase() === 'CREDIT'
                  const title = item.counterpartyName
                    ? `${incoming ? 'Received from' : 'Sent to'} ${item.counterpartyName}`
                    : item.transactionType.replaceAll('_', ' ')
                  const formattedAmount = item.amount !== null && item.currency
                    ? formatPaymentAmount(item.amount, item.currency)
                    : 'Amount unavailable'

                  return (
                    <div className="transaction-row" key={item.entryId}>
                      <span className={`transaction-icon ${incoming ? 'incoming' : 'outgoing'}`}>
                        {incoming ? '+' : '−'}
                      </span>
                      <span className="transaction-info">
                        <strong>{title}</strong>
                        <small>{formatActivityDate(item.createdAt)} · {item.status}</small>
                      </span>
                      <strong className={`transaction-amount ${incoming ? 'positive' : 'negative'}`}>
                        {incoming ? '+' : '−'}{formattedAmount}
                      </strong>
                    </div>
                  )
                })}
              </div>
            </article>

            <article className="spending-card">
              <div className="section-heading">
                <div><h2>Spending overview</h2><p>This month</p></div>
                <button className="period-button" onClick={() => openAction('card')}>Monthly⌄</button>
              </div>
              <div className="spending-total">$2,180<span>.42</span></div>
              <p className="spending-caption"><span>↘ 8.2%</span> less than last month</p>
              <div className="spending-chart" aria-label="Monthly spending chart">
                {[38, 56, 44, 66, 50, 74, 61, 88, 55, 70, 46, 78].map((height, index) => <div className="chart-column" key={index}><span style={{ height: `${height}%` }} /></div>)}
              </div>
              <div className="chart-months"><span>May 1</span><span>May 15</span><span>May 30</span></div>
            </article>
          </section>

          <section className="card-strip" id="cards">
            <div className="card-strip-copy"><span className="eyebrow">YOUR CARDS</span><h2>Stay in control of your cards</h2><p>Manage your cards and spending preferences.</p></div>
            <div className="mini-bank-card"><span>banksphere</span><span className="mini-chip" /><strong>•••• &nbsp;•••• &nbsp;•••• &nbsp;4832</strong><small>{firstName.toUpperCase()}</small></div>
            <button className="outline-button card-manage" onClick={() => openAction('card')}>Manage cards <Icon name="chevron" /></button>
          </section>
          <footer className="dashboard-footer">© 2026 BankSphere <span>Preview dashboard · Sample data</span></footer>
        </div>
      </main>

      {action && (
        <>
          <button className="drawer-backdrop" aria-label="Close action panel" onClick={() => setAction(null)} />
          <aside className="action-drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
            <div className="drawer-heading">
              <div><span className="eyebrow">BANKSPHERE</span><h2 id="drawer-title">{actionDetails[action].title}</h2></div>
              <button className="icon-button" aria-label="Close panel" onClick={() => setAction(null)}><Icon name="close" /></button>
            </div>
            <p className="drawer-description">{actionDetails[action].description}</p>
            <form className="drawer-form" onSubmit={handleActionSubmit}>
              {action === 'transfer' && <label>Recipient<input placeholder="Name or account number" /></label>}
              {action === 'pay' && <label>Bill provider<input placeholder="Search a provider" /></label>}
              {(action === 'transfer' || action === 'deposit' || action === 'pay') && <label>Amount<input type="number" min="0.01" step="0.01" placeholder="$ 0.00" /></label>}
              {action === 'card' && <div className="drawer-card-summary"><span className="account-icon checking"><Icon name="card" /></span><div><strong>Everyday Checking</strong><small>Card ending in 4832</small></div></div>}
              <div className="drawer-notice" role="status">Preview only: this action is not connected to a bank account.</div>
              {notice && <div className="drawer-notice" role="status">{notice}</div>}
              <button className="drawer-submit" type="submit">{actionDetails[action].button}</button>
            </form>
          </aside>
        </>
      )}
    </div>
  )
}
