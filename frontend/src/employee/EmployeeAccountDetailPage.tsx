import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  employeeQuery,
  employeeRequest,
  formatDate,
  formatMoney,
  type EmployeeAccount,
  type EmployeeFilters,
  type EmployeeTransaction,
  type Pagination,
} from './employeeApi'

type AccountResponse = { account: EmployeeAccount }
type AccountTransactionsResponse = {
  transactions: EmployeeTransaction[]
  statuses: string[]
  types: string[]
  pagination: Pagination
}

function StatusBadge({ status }: { status: string | null }) {
  const value = status || 'UNKNOWN'
  return <span className={`employee-status status-${value.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>{value}</span>
}

export default function EmployeeAccountDetailPage() {
  const { accountId = '' } = useParams()
  const [detail, setDetail] = useState<AccountResponse | null>(null)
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
  const [historyLoading, setHistoryLoading] = useState(true)
  const [error, setError] = useState('')
  const [historyError, setHistoryError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    employeeRequest<AccountResponse>(`accounts/${encodeURIComponent(accountId)}`, { signal: controller.signal })
      .then((response) => {
        setDetail(response)
        setError('')
      })
      .catch((requestError: unknown) => {
        if (!controller.signal.aborted) setError(requestError instanceof Error ? requestError.message : 'Unable to load account.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [accountId])

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    const filters: EmployeeFilters = { page, pageSize: 15, search, status, type, sort, dateFrom, dateTo }
    const timeout = window.setTimeout(() => {
      setHistoryLoading(true)
      setHistoryError('')
      employeeRequest<AccountTransactionsResponse>(`accounts/${encodeURIComponent(accountId)}/transactions?${employeeQuery(filters)}`, { signal: controller.signal })
        .then((response) => {
          if (!active) return
          setTransactions(response.transactions)
          setStatuses(response.statuses)
          setTypes(response.types)
          setPagination(response.pagination)
        })
        .catch((requestError: unknown) => {
          if (active && !controller.signal.aborted) {
            setHistoryError(requestError instanceof Error ? requestError.message : 'Unable to load account history.')
            setTransactions([])
            setPagination(null)
          }
        })
        .finally(() => {
          if (active) setHistoryLoading(false)
        })
    }, search ? 220 : 0)
    return () => {
      active = false
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [accountId, page, search, status, type, sort, dateFrom, dateTo])

  function update(action: () => void) {
    setPage(1)
    action()
  }

  if (loading || (!error && detail?.account.accountId !== accountId)) return <section><p className="employee-eyebrow">ACCOUNT DETAILS</p><h1 className="employee-detail-title">Loading account…</h1></section>
  if (error || !detail || detail.account.accountId !== accountId) return <section><Link className="employee-back-link" to="/employee/accounts">← Bank accounts</Link><div className="employee-alert" role="alert">{error || 'Account not found.'}</div></section>

  const account = detail.account
  return (
    <section>
      <Link className="employee-back-link" to="/employee/accounts">← Bank accounts</Link>
      <div className="employee-page-heading employee-detail-heading">
        <div><p className="employee-eyebrow">ACCOUNT DETAILS · ID {account.accountId}</p><h1>{account.accountHolder}</h1><p>Account {account.accountNumber}</p></div>
        <StatusBadge status={account.accountStatus} />
      </div>
      <div className="employee-detail-grid">
        <section className="employee-panel employee-profile-card">
          <div className="employee-panel-heading"><div><h2>Account information</h2><p>Current account profile</p></div></div>
          <dl className="employee-detail-fields">
            <div><dt>Account number</dt><dd>{account.accountNumber}</dd></div>
            <div><dt>Account type</dt><dd>Not recorded in database</dd></div>
            <div><dt>Current balance</dt><dd>{formatMoney(account.balance, account.currency || 'PKR')}</dd></div>
            <div><dt>Currency</dt><dd>{account.currency || 'Not recorded'}</dd></div>
            <div><dt>Status</dt><dd><StatusBadge status={account.accountStatus} /></dd></div>
            <div><dt>Created</dt><dd>{formatDate(account.openedAt)}</dd></div>
            <div><dt>Branch</dt><dd>{account.branchName || 'Not recorded'}</dd></div>
            <div><dt>Freeze state</dt><dd>{account.accountStatus ? account.accountStatus.toUpperCase() === 'FROZEN' ? 'Frozen' : 'Not frozen' : 'Unknown'}</dd></div>
          </dl>
        </section>
        <section className="employee-panel employee-profile-card">
          <div className="employee-panel-heading"><div><h2>Account holder</h2><p>Linked customer details</p></div><Link to={`/employee/users/${account.userId}`}>View profile</Link></div>
          <dl className="employee-detail-fields">
            <div><dt>Name</dt><dd>{account.accountHolder}</dd></div>
            <div><dt>User ID</dt><dd>{account.userId}</dd></div>
            <div><dt>Email</dt><dd>{account.accountHolderEmail || 'Not recorded'}</dd></div>
            <div><dt>Phone</dt><dd>{account.accountHolderPhone || 'Not recorded'}</dd></div>
            <div><dt>User status</dt><dd>{account.userStatus || 'Not recorded'}</dd></div>
          </dl>
          <p className="employee-read-only-note">This view is read-only. Account status, details, and balances cannot be changed here.</p>
        </section>
      </div>

      <section className="employee-panel employee-history-panel">
        <div className="employee-panel-heading"><div><h2>Account transaction history</h2><p>Incoming and outgoing ledger activity</p></div></div>
        <div className="employee-filter-toolbar detail-filters">
          <label className="employee-search-field"><span aria-hidden="true">⌕</span><input type="search" placeholder="Transaction ID or reference" value={search} onChange={(event) => update(() => setSearch(event.target.value))} /></label>
          <label className="employee-filter-field"><span>Status</span><select value={status} onChange={(event) => update(() => setStatus(event.target.value))}><option value="ALL">All statuses</option>{statuses.map((item) => <option key={item} value={item.toUpperCase()}>{item}</option>)}</select></label>
          <label className="employee-filter-field"><span>Type</span><select value={type} onChange={(event) => update(() => setType(event.target.value))}><option value="ALL">All types</option>{types.map((item) => <option key={item} value={item.toUpperCase()}>{item}</option>)}</select></label>
          <label className="employee-filter-field"><span>Sort by</span><select value={sort} onChange={(event) => update(() => setSort(event.target.value))}><option value="date_desc">Newest date</option><option value="date_asc">Oldest date</option><option value="amount_desc">Amount high–low</option><option value="amount_asc">Amount low–high</option></select></label>
          <label className="employee-filter-field"><span>From</span><input type="date" value={dateFrom} max={dateTo || undefined} onChange={(event) => update(() => setDateFrom(event.target.value))} /></label>
          <label className="employee-filter-field"><span>To</span><input type="date" value={dateTo} min={dateFrom || undefined} onChange={(event) => update(() => setDateTo(event.target.value))} /></label>
        </div>
        {historyError && <div className="employee-alert employee-inline-alert" role="alert">{historyError}</div>}
        <div className="employee-table-wrap">
          <table className="employee-table">
            <thead><tr><th>Transaction</th><th>Flow</th><th>Counterparty</th><th>Amount</th><th>Type</th><th>Date</th><th>Status</th></tr></thead>
            <tbody>
              {transactions.map((transaction) => {
                const outgoing = transaction.sourceAccountId === account.accountId
                const counterparty = outgoing ? transaction.receiverName : transaction.senderName
                return (
                  <tr key={transaction.transactionId}>
                    <td><Link to={`/employee/transactions/${transaction.transactionId}`}>#{transaction.transactionId}</Link><small>{transaction.referenceNumber || 'No reference'}</small></td>
                    <td><span className={`employee-flow ${outgoing ? 'outgoing' : 'incoming'}`}>{outgoing ? 'Outgoing' : 'Incoming'}</span></td>
                    <td>{counterparty || 'Not recorded'}</td>
                    <td>{formatMoney(transaction.amount, transaction.currency || 'PKR')}</td>
                    <td>{transaction.transactionType || '—'}</td>
                    <td>{formatDate(transaction.createdAt)}</td>
                    <td><StatusBadge status={transaction.status} /></td>
                  </tr>
                )
              })}
              {!historyLoading && !transactions.length && <tr><td className="employee-empty" colSpan={7}>No matching account transactions.</td></tr>}
              {historyLoading && <tr><td className="employee-empty" colSpan={7}>Loading account history…</td></tr>}
            </tbody>
          </table>
        </div>
        {pagination && <div className="employee-pagination"><span>{pagination.total.toLocaleString()} transactions · Page {page} of {Math.max(pagination.totalPages, 1)}</span><div><button type="button" disabled={historyLoading || page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button><button type="button" disabled={historyLoading || page >= pagination.totalPages} onClick={() => setPage((value) => value + 1)}>Next</button></div></div>}
      </section>
    </section>
  )
}
