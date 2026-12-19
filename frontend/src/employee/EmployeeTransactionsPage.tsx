import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  employeeQuery,
  employeeRequest,
  formatDate,
  formatMoney,
  maskAccount,
  type EmployeeFilters,
  type EmployeeTransaction,
  type Pagination,
} from './employeeApi'

type TransactionsResponse = {
  transactions: EmployeeTransaction[]
  statuses: string[]
  types: string[]
  pagination: Pagination
}

function StatusBadge({ status }: { status: string | null }) {
  const value = status || 'UNKNOWN'
  return <span className={`employee-status status-${value.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>{value}</span>
}

export default function EmployeeTransactionsPage() {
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
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    const filters: EmployeeFilters = { page, pageSize: 20, search, status, type, sort, dateFrom, dateTo }
    const timeout = window.setTimeout(() => {
      setLoading(true)
      setError('')
      employeeRequest<TransactionsResponse>(`transactions?${employeeQuery(filters)}`, { signal: controller.signal })
        .then((response) => {
          if (!active) return
          setTransactions(response.transactions)
          setStatuses(response.statuses)
          setTypes(response.types)
          setPagination(response.pagination)
        })
        .catch((requestError: unknown) => {
          if (active && !controller.signal.aborted) {
            setError(requestError instanceof Error ? requestError.message : 'Unable to load transactions.')
            setTransactions([])
            setPagination(null)
          }
        })
        .finally(() => {
          if (active) setLoading(false)
        })
    }, search ? 220 : 0)
    return () => {
      active = false
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [page, search, status, type, sort, dateFrom, dateTo])

  function update(action: () => void) {
    setPage(1)
    action()
  }

  return (
    <section>
      <div className="employee-page-heading">
        <div><p className="employee-eyebrow">LEDGER MONITORING</p><h1>Transactions</h1><p>Review transaction records and ledger parties. All transaction access is read-only.</p></div>
      </div>
      <section className="employee-panel employee-list-panel">
        <div className="employee-filter-toolbar">
          <label className="employee-search-field"><span aria-hidden="true">⌕</span><input type="search" placeholder="Search transaction ID or reference" value={search} onChange={(event) => update(() => setSearch(event.target.value))} /></label>
          <label className="employee-filter-field"><span>Status</span><select value={status} onChange={(event) => update(() => setStatus(event.target.value))}>
            <option value="ALL">All statuses</option>{statuses.map((value) => <option value={value.toUpperCase()} key={value}>{value}</option>)}
          </select></label>
          <label className="employee-filter-field"><span>Type</span><select value={type} onChange={(event) => update(() => setType(event.target.value))}>
            <option value="ALL">All types</option>{types.map((value) => <option value={value.toUpperCase()} key={value}>{value}</option>)}
          </select></label>
          <label className="employee-filter-field"><span>Sort by</span><select value={sort} onChange={(event) => update(() => setSort(event.target.value))}>
            <option value="date_desc">Newest date</option><option value="date_asc">Oldest date</option><option value="amount_desc">Amount high–low</option><option value="amount_asc">Amount low–high</option>
          </select></label>
          <label className="employee-filter-field"><span>From</span><input type="date" value={dateFrom} max={dateTo || undefined} onChange={(event) => update(() => setDateFrom(event.target.value))} /></label>
          <label className="employee-filter-field"><span>To</span><input type="date" value={dateTo} min={dateFrom || undefined} onChange={(event) => update(() => setDateTo(event.target.value))} /></label>
        </div>
        {error && <div className="employee-alert employee-inline-alert" role="alert">{error}</div>}
        <div className="employee-result-summary">{loading ? 'Updating transactions…' : `${(pagination?.total || 0).toLocaleString()} transaction${pagination?.total === 1 ? '' : 's'} found`}</div>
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
              {!loading && !transactions.length && <tr><td className="employee-empty" colSpan={8}>No transactions match these filters.</td></tr>}
              {loading && <tr><td className="employee-empty" colSpan={8}>Loading transactions…</td></tr>}
            </tbody>
          </table>
        </div>
        {pagination && <div className="employee-pagination"><span>Page {pagination.page} of {Math.max(pagination.totalPages, 1)}</span><div><button type="button" disabled={loading || page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button><button type="button" disabled={loading || page >= pagination.totalPages} onClick={() => setPage((value) => value + 1)}>Next</button></div></div>}
      </section>
    </section>
  )
}
