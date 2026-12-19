import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  employeeQuery,
  employeeRequest,
  formatDate,
  formatMoney,
  type EmployeeAccount,
  type EmployeeFilters,
  type Pagination,
} from './employeeApi'

type AccountResponse = { accounts: EmployeeAccount[]; statuses: string[]; pagination: Pagination }

export default function EmployeeAccountsPage() {
  const [accounts, setAccounts] = useState<EmployeeAccount[]>([])
  const [statuses, setStatuses] = useState<string[]>([])
  const [pagination, setPagination] = useState<Pagination | null>(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('ALL')
  const [sort, setSort] = useState('balance_desc')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    const filters: EmployeeFilters = { page, pageSize: 20, search, status, sort, dateFrom, dateTo }
    const timeout = window.setTimeout(() => {
      setLoading(true)
      setError('')
      employeeRequest<AccountResponse>(`accounts?${employeeQuery(filters)}`, { signal: controller.signal })
        .then((response) => {
          if (!active) return
          setAccounts(response.accounts)
          setStatuses(response.statuses)
          setPagination(response.pagination)
        })
        .catch((requestError: unknown) => {
          if (active && !controller.signal.aborted) {
            setError(requestError instanceof Error ? requestError.message : 'Unable to load accounts.')
            setAccounts([])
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
  }, [page, search, status, sort, dateFrom, dateTo])

  function update(action: () => void) {
    setPage(1)
    action()
  }

  return (
    <section>
      <div className="employee-page-heading">
        <div><p className="employee-eyebrow">ACCOUNT MONITORING</p><h1>Bank accounts</h1><p>Inspect customer accounts and their current status. Account controls are not available in this read-only portal.</p></div>
      </div>
      <section className="employee-panel employee-list-panel">
        <div className="employee-filter-toolbar">
          <label className="employee-search-field"><span aria-hidden="true">⌕</span><input type="search" placeholder="Search account number, holder or user ID" value={search} onChange={(event) => update(() => setSearch(event.target.value))} /></label>
          <label className="employee-filter-field"><span>Status</span><select value={status} onChange={(event) => update(() => setStatus(event.target.value))}>
            <option value="ALL">All statuses</option>{statuses.map((value) => <option value={value.toUpperCase()} key={value}>{value}</option>)}<option value="UNKNOWN">Unknown</option>
          </select></label>
          <label className="employee-filter-field"><span>Sort by</span><select value={sort} onChange={(event) => update(() => setSort(event.target.value))}>
            <option value="balance_desc">Balance high–low</option><option value="balance_asc">Balance low–high</option><option value="date_desc">Newest opened</option><option value="date_asc">Oldest opened</option>
          </select></label>
          <label className="employee-filter-field"><span>From</span><input type="date" value={dateFrom} max={dateTo || undefined} onChange={(event) => update(() => setDateFrom(event.target.value))} /></label>
          <label className="employee-filter-field"><span>To</span><input type="date" value={dateTo} min={dateFrom || undefined} onChange={(event) => update(() => setDateTo(event.target.value))} /></label>
        </div>
        <p className="employee-schema-note">Account type is not stored in the current database schema.</p>
        {error && <div className="employee-alert employee-inline-alert" role="alert">{error}</div>}
        <div className="employee-result-summary">{loading ? 'Updating accounts…' : `${(pagination?.total || 0).toLocaleString()} account${pagination?.total === 1 ? '' : 's'} found`}</div>
        <div className="employee-table-wrap">
          <table className="employee-table">
            <thead><tr><th>Account number</th><th>Account holder</th><th>User ID</th><th>Balance</th><th>Currency</th><th>Status</th><th>Opened</th></tr></thead>
            <tbody>
              {accounts.map((account) => (
                <tr key={account.accountId}>
                  <td><Link to={`/employee/accounts/${account.accountId}`}>•••• {account.accountNumber.slice(-4)}</Link></td>
                  <td><Link to={`/employee/users/${account.userId}`}>{account.accountHolder}</Link><small>{account.accountHolderEmail}</small></td>
                  <td>{account.userId}</td>
                  <td>{formatMoney(account.balance, account.currency || 'PKR')}</td>
                  <td>{account.currency || '—'}</td>
                  <td><span className={`employee-status status-${(account.accountStatus || 'unknown').toLowerCase()}`}>{account.accountStatus || 'UNKNOWN'}</span></td>
                  <td>{formatDate(account.openedAt)}</td>
                </tr>
              ))}
              {!loading && !accounts.length && <tr><td className="employee-empty" colSpan={7}>No accounts match these filters.</td></tr>}
              {loading && <tr><td className="employee-empty" colSpan={7}>Loading accounts…</td></tr>}
            </tbody>
          </table>
        </div>
        {pagination && <div className="employee-pagination"><span>Page {pagination.page} of {Math.max(pagination.totalPages, 1)}</span><div><button type="button" disabled={loading || page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button><button type="button" disabled={loading || page >= pagination.totalPages} onClick={() => setPage((value) => value + 1)}>Next</button></div></div>}
      </section>
    </section>
  )
}
