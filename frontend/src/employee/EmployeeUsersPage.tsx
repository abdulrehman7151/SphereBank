import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  employeeQuery,
  employeeRequest,
  formatDate,
  formatMoney,
  type EmployeeFilters,
  type EmployeeUser,
  type Pagination,
} from './employeeApi'

type UserResponse = { users: EmployeeUser[]; accountStatuses: string[]; pagination: Pagination }

export default function EmployeeUsersPage() {
  const [users, setUsers] = useState<EmployeeUser[]>([])
  const [accountStatuses, setAccountStatuses] = useState<string[]>([])
  const [pagination, setPagination] = useState<Pagination | null>(null)
  const [search, setSearch] = useState('')
  const [accountStatus, setAccountStatus] = useState('ALL')
  const [sort, setSort] = useState('registration_desc')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    const filters: EmployeeFilters = {
      page,
      pageSize: 20,
      search,
      accountStatus,
      sort,
      dateFrom,
      dateTo,
    }
    const timeout = window.setTimeout(() => {
      setLoading(true)
      setError('')
      employeeRequest<UserResponse>(`users?${employeeQuery(filters)}`, { signal: controller.signal })
        .then((response) => {
          if (!active) return
          setUsers(response.users)
          setAccountStatuses(response.accountStatuses)
          setPagination(response.pagination)
        })
        .catch((requestError: unknown) => {
          if (active && !controller.signal.aborted) {
            setError(requestError instanceof Error ? requestError.message : 'Unable to load users.')
            setUsers([])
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
  }, [page, search, accountStatus, sort, dateFrom, dateTo])

  function resetPage(action: () => void) {
    setPage(1)
    action()
  }

  return (
    <section>
      <div className="employee-page-heading">
        <div><p className="employee-eyebrow">CUSTOMER DIRECTORY</p><h1>All users</h1><p>Search and inspect customer profiles and account summaries.</p></div>
      </div>
      <section className="employee-panel employee-list-panel">
        <div className="employee-filter-toolbar">
          <label className="employee-search-field"><span aria-hidden="true">⌕</span><input type="search" placeholder="Search name, email or user ID" value={search} onChange={(event) => resetPage(() => setSearch(event.target.value))} /></label>
          <label className="employee-filter-field"><span>Account status</span><select value={accountStatus} onChange={(event) => resetPage(() => setAccountStatus(event.target.value))}>
            <option value="ALL">All statuses</option>{accountStatuses.map((value) => <option value={value.toUpperCase()} key={value}>{value}</option>)}<option value="UNKNOWN">Unknown</option><option value="NO_ACCOUNT">No account</option>
          </select></label>
          <label className="employee-filter-field"><span>Sort by</span><select value={sort} onChange={(event) => resetPage(() => setSort(event.target.value))}>
            <option value="registration_desc">Newest registration</option><option value="registration_asc">Oldest registration</option><option value="name_asc">Name A–Z</option><option value="name_desc">Name Z–A</option><option value="balance_desc">Balance high–low</option><option value="balance_asc">Balance low–high</option>
          </select></label>
          <label className="employee-filter-field"><span>From</span><input type="date" value={dateFrom} max={dateTo || undefined} onChange={(event) => resetPage(() => setDateFrom(event.target.value))} /></label>
          <label className="employee-filter-field"><span>To</span><input type="date" value={dateTo} min={dateFrom || undefined} onChange={(event) => resetPage(() => setDateTo(event.target.value))} /></label>
        </div>
        {error && <div className="employee-alert employee-inline-alert" role="alert">{error}</div>}
        <div className="employee-result-summary">{loading ? 'Updating users…' : `${(pagination?.total || 0).toLocaleString()} user${pagination?.total === 1 ? '' : 's'} found`}</div>
        <div className="employee-table-wrap">
          <table className="employee-table">
            <thead><tr><th>User</th><th>User ID</th><th>Registered</th><th>Accounts</th><th>Total balance</th><th>Account status</th><th>User status</th></tr></thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.userId}>
                  <td><Link className="employee-person-link" to={`/employee/users/${user.userId}`}><span className="employee-avatar">{user.name.slice(0, 1).toUpperCase()}</span><span><strong>{user.name}</strong><small>{user.email}</small></span></Link></td>
                  <td>{user.userId}</td>
                  <td>{formatDate(user.createdAt)}</td>
                  <td>{user.accountCount}</td>
                  <td>{user.totalBalance === null ? '—' : formatMoney(user.totalBalance, user.currency || 'PKR')}</td>
                  <td><span className={`employee-status status-${(user.accountCount === 0 ? 'none' : user.accountStatus || 'unknown').toLowerCase()}`}>{user.accountCount === 0 ? 'NO ACCOUNT' : user.accountStatus || 'UNKNOWN'}</span></td>
                  <td><span className={`employee-status status-${user.userStatus.toLowerCase()}`}>{user.userStatus}</span></td>
                </tr>
              ))}
              {!loading && !users.length && <tr><td className="employee-empty" colSpan={7}>No users match these filters.</td></tr>}
              {loading && <tr><td className="employee-empty" colSpan={7}>Loading users…</td></tr>}
            </tbody>
          </table>
        </div>
        {pagination && <div className="employee-pagination">
          <span>Page {pagination.page} of {Math.max(pagination.totalPages, 1)}</span>
          <div><button type="button" disabled={loading || page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button><button type="button" disabled={loading || page >= pagination.totalPages} onClick={() => setPage((value) => value + 1)}>Next</button></div>
        </div>}
      </section>
    </section>
  )
}
