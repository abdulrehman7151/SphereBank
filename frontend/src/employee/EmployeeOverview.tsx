import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  employeeRequest,
  formatDate,
  formatMoney,
  type EmployeeTransaction,
  type EmployeeUser,
} from './employeeApi'

type DashboardData = {
  stats: Record<string, string>
  transactionStatuses: { status: string | null; count: string }[]
  recentUsers: Pick<EmployeeUser, 'userId' | 'name' | 'email' | 'createdAt'>[]
  recentTransactions: EmployeeTransaction[]
  recentAccountActivity: {
    entryId: string
    entryType: string
    amount: string
    transactionId: string
    referenceNumber: string | null
    transactionType: string | null
    transactionStatus: string | null
    createdAt: string | null
    accountId: string
    accountNumber: string
    userId: string
    accountHolder: string
  }[]
}

const cards = [
  { key: 'totalUsers', label: 'Registered users', icon: '◉' },
  { key: 'activeAccounts', label: 'Active accounts', icon: '▣' },
  { key: 'frozenAccounts', label: 'Frozen accounts', icon: '⌑' },
  { key: 'totalTransactions', label: 'Total transactions', icon: '⇄' },
  { key: 'successfulTransactions', label: 'Successful', icon: '✓' },
  { key: 'pendingTransactions', label: 'Pending', icon: '◷' },
  { key: 'failedTransactions', label: 'Failed', icon: '!' },
]

function StatusBadge({ status }: { status: string | null | undefined }) {
  const value = status || 'UNKNOWN'
  return <span className={`employee-status status-${value.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>{value}</span>
}

export default function EmployeeOverview() {
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    employeeRequest<DashboardData>('dashboard', { signal: controller.signal })
      .then(setData)
      .catch((requestError: unknown) => {
        if (!controller.signal.aborted) {
          setError(requestError instanceof Error ? requestError.message : 'Unable to load dashboard data.')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [])

  const totalStatusCount = data?.transactionStatuses.reduce((total, item) => total + Number(item.count), 0) || 0

  return (
    <section>
      <div className="employee-page-heading">
        <div>
          <p className="employee-eyebrow">MONITORING OVERVIEW</p>
          <h1>Dashboard</h1>
          <p>Live system activity and account health from BankSphere records.</p>
        </div>
        <span className="employee-live"><i /> Database connected</span>
      </div>
      {error && <div className="employee-alert" role="alert">{error}</div>}

      <div className="employee-stat-grid" aria-busy={loading}>
        {cards.map((card) => (
          <article className="employee-stat-card" key={card.key}>
            <div className="employee-stat-top"><span>{card.label}</span><i>{card.icon}</i></div>
            <strong>{loading ? '—' : Number(data?.stats[card.key] || 0).toLocaleString()}</strong>
            <small>Across all customer records</small>
          </article>
        ))}
        <article className="employee-stat-card volume-card">
          <div className="employee-stat-top"><span>Total transaction volume</span><i>¤</i></div>
          <strong>{loading ? '—' : formatMoney(data?.stats.transactionVolume || '0')}</strong>
          <small>Recorded transaction amounts</small>
        </article>
      </div>

      <div className="employee-overview-grid">
        <section className="employee-panel employee-status-chart">
          <div className="employee-panel-heading">
            <div><h2>Transaction status</h2><p>Distribution of recorded transaction statuses</p></div>
            <Link to="/employee/transactions">View all</Link>
          </div>
          {loading ? <p className="employee-empty">Loading status data…</p> : (
            data?.transactionStatuses.length ? (
              <div className="employee-bars">
                {data.transactionStatuses.map((item) => {
                  const percentage = totalStatusCount ? Math.max(2, Number(item.count) / totalStatusCount * 100) : 0
                  return (
                    <div className="employee-bar-row" key={item.status || 'unknown'}>
                      <div><span>{item.status || 'Unknown'}</span><strong>{Number(item.count).toLocaleString()}</strong></div>
                      <div className="employee-bar-track"><span style={{ width: `${percentage}%` }} /></div>
                    </div>
                  )
                })}
              </div>
            ) : <p className="employee-empty">No transactions have been recorded.</p>
          )}
        </section>

        <section className="employee-panel">
          <div className="employee-panel-heading">
            <div><h2>Recent transactions</h2><p>Latest recorded activity</p></div>
            <Link to="/employee/transactions">Explore</Link>
          </div>
          <div className="employee-table-wrap">
            <table className="employee-table">
              <thead><tr><th>Transaction</th><th>Parties</th><th>Amount</th><th>Status</th></tr></thead>
              <tbody>
                {data?.recentTransactions.map((transaction) => (
                  <tr key={transaction.transactionId}>
                    <td><Link to={`/employee/transactions/${transaction.transactionId}`}>#{transaction.transactionId}</Link><small>{formatDate(transaction.createdAt)}</small></td>
                    <td><span>{transaction.senderName || '—'}</span><small>to {transaction.receiverName || '—'}</small></td>
                    <td>{formatMoney(transaction.amount, transaction.currency || 'PKR')}</td>
                    <td><StatusBadge status={transaction.status} /></td>
                  </tr>
                ))}
                {!loading && !data?.recentTransactions.length && <tr><td className="employee-empty" colSpan={4}>No transactions found.</td></tr>}
                {loading && <tr><td className="employee-empty" colSpan={4}>Loading transactions…</td></tr>}
              </tbody>
            </table>
          </div>
        </section>

        <section className="employee-panel">
          <div className="employee-panel-heading">
            <div><h2>Recently registered</h2><p>Latest customer profiles</p></div>
            <Link to="/employee/users">All users</Link>
          </div>
          <div className="employee-recent-list">
            {data?.recentUsers.map((user) => (
              <Link to={`/employee/users/${user.userId}`} key={user.userId} className="employee-recent-item">
                <span className="employee-avatar">{user.name.slice(0, 1).toUpperCase()}</span>
                <span><strong>{user.name}</strong><small>{user.email}</small></span>
                <time>{formatDate(user.createdAt)}</time>
              </Link>
            ))}
            {!loading && !data?.recentUsers.length && <p className="employee-empty">No customers found.</p>}
            {loading && <p className="employee-empty">Loading customers…</p>}
          </div>
        </section>

        <section className="employee-panel">
          <div className="employee-panel-heading">
            <div><h2>Recent account activity</h2><p>Latest ledger entries across accounts</p></div>
            <Link to="/employee/accounts">Accounts</Link>
          </div>
          <div className="employee-table-wrap">
            <table className="employee-table">
              <thead><tr><th>Account holder</th><th>Account</th><th>Entry</th><th>Amount</th></tr></thead>
              <tbody>
                {data?.recentAccountActivity.map((activity) => (
                  <tr key={activity.entryId}>
                    <td><Link to={`/employee/users/${activity.userId}`}>{activity.accountHolder}</Link><small>{formatDate(activity.createdAt)}</small></td>
                    <td><Link to={`/employee/accounts/${activity.accountId}`}>•••• {activity.accountNumber.slice(-4)}</Link></td>
                    <td><StatusBadge status={activity.entryType} /></td>
                    <td>{formatMoney(activity.amount)}</td>
                  </tr>
                ))}
                {!loading && !data?.recentAccountActivity.length && <tr><td className="employee-empty" colSpan={4}>No account activity found.</td></tr>}
                {loading && <tr><td className="employee-empty" colSpan={4}>Loading activity…</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </section>
  )
}
