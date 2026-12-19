import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  employeeQuery,
  employeeRequest,
  formatDate,
  formatMoney,
  maskAccount,
  type EmployeeAccount,
  type EmployeeFilters,
  type EmployeeTransaction,
  type Pagination,
} from './employeeApi'

type UserDetail = {
  userId: string
  name: string
  firstName: string | null
  lastName: string | null
  fatherName: string | null
  email: string
  phoneNumber: string | null
  gender: string | null
  userStatus: string
  kycStatus: string | null
  createdAt: string | null
}
type UserDetailsResponse = { user: UserDetail; accounts: EmployeeAccount[] }
type UserTransactionsResponse = {
  transactions: EmployeeTransaction[]
  statuses: string[]
  types: string[]
  pagination: Pagination
}

function StatusBadge({ status }: { status: string | null }) {
  const value = status || 'UNKNOWN'
  return <span className={`employee-status status-${value.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>{value}</span>
}

export default function EmployeeUserDetailPage() {
  const { userId = '' } = useParams()
  const [detail, setDetail] = useState<UserDetailsResponse | null>(null)
  const [transactions, setTransactions] = useState<EmployeeTransaction[]>([])
  const [statuses, setStatuses] = useState<string[]>([])
  const [types, setTypes] = useState<string[]>([])
  const [pagination, setPagination] = useState<Pagination | null>(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('ALL')
  const [type, setType] = useState('ALL')
  const [sort, setSort] = useState('date_desc')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [transactionsLoading, setTransactionsLoading] = useState(true)
  const [error, setError] = useState('')
  const [transactionError, setTransactionError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    employeeRequest<UserDetailsResponse>(`users/${encodeURIComponent(userId)}`, { signal: controller.signal })
      .then((response) => {
        setDetail(response)
        setError('')
      })
      .catch((requestError: unknown) => {
        if (!controller.signal.aborted) setError(requestError instanceof Error ? requestError.message : 'Unable to load user.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [userId])

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    const filters: EmployeeFilters = { page, pageSize: 15, search, status, type, sort, dateFrom, dateTo }
    const timeout = window.setTimeout(() => {
      setTransactionsLoading(true)
      setTransactionError('')
      employeeRequest<UserTransactionsResponse>(`users/${encodeURIComponent(userId)}/transactions?${employeeQuery(filters)}`, { signal: controller.signal })
        .then((response) => {
          if (!active) return
          setTransactions(response.transactions)
          setStatuses(response.statuses)
          setTypes(response.types)
          setPagination(response.pagination)
        })
        .catch((requestError: unknown) => {
          if (active && !controller.signal.aborted) {
            setTransactionError(requestError instanceof Error ? requestError.message : 'Unable to load transaction history.')
            setTransactions([])
            setPagination(null)
          }
        })
        .finally(() => {
          if (active) setTransactionsLoading(false)
        })
    }, search ? 220 : 0)
    return () => {
      active = false
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [userId, page, search, status, type, sort, dateFrom, dateTo])

  function update(action: () => void) {
    setPage(1)
    action()
  }

  if (loading || (!error && detail?.user.userId !== userId)) {
    return <section><p className="employee-eyebrow">CUSTOMER PROFILE</p><h1 className="employee-detail-title">Loading user…</h1></section>
  }
  if (error || !detail || detail.user.userId !== userId) {
    return <section><Link className="employee-back-link" to="/employee/users">← All users</Link><div className="employee-alert" role="alert">{error || 'User not found.'}</div></section>
  }

  const { user, accounts } = detail
  const totalBalance = accounts.reduce((sum, account) => sum + Number(account.balance || 0), 0)
  const accountCurrency = accounts[0]?.currency || 'PKR'

  return (
    <section>
      <Link className="employee-back-link" to="/employee/users">← All users</Link>
      <div className="employee-page-heading employee-detail-heading">
        <div><p className="employee-eyebrow">CUSTOMER PROFILE · ID {user.userId}</p><h1>{user.name}</h1><p>Registered {formatDate(user.createdAt)}</p></div>
        <StatusBadge status={user.userStatus} />
      </div>
      <div className="employee-detail-grid">
        <section className="employee-panel employee-profile-card">
          <div className="employee-panel-heading"><div><h2>Personal information</h2><p>Customer profile and contact details</p></div></div>
          <dl className="employee-detail-fields">
            <div><dt>Email address</dt><dd>{user.email}</dd></div>
            <div><dt>Phone number</dt><dd>{user.phoneNumber || 'Not recorded'}</dd></div>
            <div><dt>Father&apos;s name</dt><dd>{user.fatherName || 'Not recorded'}</dd></div>
            <div><dt>Gender</dt><dd>{user.gender || 'Not recorded'}</dd></div>
            <div><dt>Registration date</dt><dd>{formatDate(user.createdAt)}</dd></div>
            <div><dt>KYC status</dt><dd>{user.kycStatus || 'Not recorded'}</dd></div>
            <div><dt>Bank accounts</dt><dd>{accounts.length}</dd></div>
            <div><dt>Total balance</dt><dd>{accounts.length ? formatMoney(totalBalance, accountCurrency) : '—'}</dd></div>
          </dl>
        </section>

        <section className="employee-panel">
          <div className="employee-panel-heading"><div><h2>Bank accounts</h2><p>Read-only account overview</p></div></div>
          {accounts.length ? (
            <div className="employee-account-cards">
              {accounts.map((account) => (
                <Link to={`/employee/accounts/${account.accountId}`} className="employee-account-card" key={account.accountId}>
                  <div><span className="employee-account-icon">▣</span><span className={`employee-status status-${(account.accountStatus || 'unknown').toLowerCase()}`}>{account.accountStatus || 'UNKNOWN'}</span></div>
                  <strong>{maskAccount(account.accountNumber)}</strong>
                  <span>{formatMoney(account.balance, account.currency || 'PKR')}</span>
                  <small>Type: Not recorded · Opened {formatDate(account.openedAt)}</small>
                  {account.branchName && <small>{account.branchName}</small>}
                </Link>
              ))}
            </div>
          ) : <p className="employee-empty employee-padding">No bank accounts associated with this user.</p>}
        </section>
      </div>

      <section className="employee-panel employee-history-panel">
        <div className="employee-panel-heading"><div><h2>Transaction history</h2><p>Transactions associated with this user&apos;s accounts</p></div></div>
        <div className="employee-filter-toolbar detail-filters">
          <label className="employee-search-field"><span aria-hidden="true">⌕</span><input type="search" placeholder="Transaction ID or reference" value={search} onChange={(event) => update(() => setSearch(event.target.value))} /></label>
          <label className="employee-filter-field"><span>Status</span><select value={status} onChange={(event) => update(() => setStatus(event.target.value))}><option value="ALL">All statuses</option>{statuses.map((item) => <option key={item} value={item.toUpperCase()}>{item}</option>)}</select></label>
          <label className="employee-filter-field"><span>Type</span><select value={type} onChange={(event) => update(() => setType(event.target.value))}><option value="ALL">All types</option>{types.map((item) => <option key={item} value={item.toUpperCase()}>{item}</option>)}</select></label>
          <label className="employee-filter-field"><span>Sort by</span><select value={sort} onChange={(event) => update(() => setSort(event.target.value))}><option value="date_desc">Newest date</option><option value="date_asc">Oldest date</option><option value="amount_desc">Amount high–low</option><option value="amount_asc">Amount low–high</option></select></label>
          <label className="employee-filter-field"><span>From</span><input type="date" value={dateFrom} max={dateTo || undefined} onChange={(event) => update(() => setDateFrom(event.target.value))} /></label>
          <label className="employee-filter-field"><span>To</span><input type="date" value={dateTo} min={dateFrom || undefined} onChange={(event) => update(() => setDateTo(event.target.value))} /></label>
        </div>
        {transactionError && <div className="employee-alert employee-inline-alert" role="alert">{transactionError}</div>}
        <div className="employee-table-wrap">
          <table className="employee-table">
            <thead><tr><th>Transaction</th><th>Reference</th><th>Sender</th><th>Receiver</th><th>Amount</th><th>Type</th><th>Date</th><th>Status</th></tr></thead>
            <tbody>
              {transactions.map((transaction) => (
                <tr key={transaction.transactionId}>
                  <td><Link to={`/employee/transactions/${transaction.transactionId}`}>#{transaction.transactionId}</Link></td>
                  <td>{transaction.referenceNumber || '—'}</td>
                  <td>{transaction.senderName || '—'}<small>{maskAccount(transaction.sourceAccountNumber)}</small></td>
                  <td>{transaction.receiverName || '—'}<small>{maskAccount(transaction.destinationAccountNumber)}</small></td>
                  <td>{formatMoney(transaction.amount, transaction.currency || 'PKR')}</td>
                  <td>{transaction.transactionType || '—'}</td>
                  <td>{formatDate(transaction.createdAt)}</td>
                  <td><StatusBadge status={transaction.status} /></td>
                </tr>
              ))}
              {!transactionsLoading && !transactions.length && <tr><td className="employee-empty" colSpan={8}>No matching transactions.</td></tr>}
              {transactionsLoading && <tr><td className="employee-empty" colSpan={8}>Loading transaction history…</td></tr>}
            </tbody>
          </table>
        </div>
        {pagination && <div className="employee-pagination"><span>{pagination.total.toLocaleString()} transactions · Page {page} of {Math.max(pagination.totalPages, 1)}</span><div><button type="button" disabled={transactionsLoading || page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button><button type="button" disabled={transactionsLoading || page >= pagination.totalPages} onClick={() => setPage((value) => value + 1)}>Next</button></div></div>}
      </section>
    </section>
  )
}
