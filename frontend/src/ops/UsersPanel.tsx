import { useEffect, useState } from 'react'
import { operationsRequest, type CustomerAccount } from './opsConsoleApi'

type AccountStatus = 'ACTIVE' | 'FROZEN'
type SortOption =
  | 'name_asc' | 'name_desc' | 'account_asc' | 'account_desc'
  | 'balance_desc' | 'balance_asc' | 'newest' | 'oldest'

export default function UsersPanel() {
  const [status, setStatus] = useState<AccountStatus>('ACTIVE')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<SortOption>('newest')
  const [users, setUsers] = useState<CustomerAccount[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    const timeout = window.setTimeout(() => {
      const params = new URLSearchParams({ status, search, sort })
      operationsRequest<{ users: CustomerAccount[] }>(`users?${params}`, {
        signal: controller.signal,
      })
        .then((result) => {
          if (active) setUsers(result.users)
        })
        .catch((requestError: unknown) => {
          if (active && !controller.signal.aborted) {
            setError(requestError instanceof Error ? requestError.message : 'Unable to load users.')
          }
        })
        .finally(() => {
          if (active) setLoading(false)
        })
    }, search ? 180 : 0)

    return () => {
      active = false
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [search, sort, status])

  async function changeAccountStatus(user: CustomerAccount, nextStatus: AccountStatus) {
    setError('')
    try {
      await operationsRequest(`accounts/${encodeURIComponent(user.accountId)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      })
      setUsers((current) => current.filter((item) => item.accountId !== user.accountId))
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update account.')
    }
  }

  return (
    <section className="ops-users-view" aria-labelledby="users-title">
      <div className="ops-heading">
        <div>
          <p className="ops-eyebrow">CUSTOMER ACCOUNTS</p>
          <h1 id="users-title">Users</h1>
          <p>Search and sort customer accounts without mixing employee or administrator records.</p>
        </div>
      </div>

      <section className="ops-panel">
        <div className="ops-users-toolbar">
          <div className="ops-users-tabs" aria-label="Account status">
            <button
              aria-pressed={status === 'ACTIVE'}
              className={status === 'ACTIVE' ? 'selected' : ''}
              onClick={() => {
                setLoading(true)
                setError('')
                setStatus('ACTIVE')
              }}
              type="button"
            >Working</button>
            <button
              aria-pressed={status === 'FROZEN'}
              className={status === 'FROZEN' ? 'selected' : ''}
              onClick={() => {
                setLoading(true)
                setError('')
                setStatus('FROZEN')
              }}
              type="button"
            >Frozen</button>
          </div>

          <div className="ops-users-controls">
            <label className="ops-users-search">
              <span aria-hidden="true">⌕</span>
              <input
                aria-label="Search by name or account number"
                onChange={(event) => {
                  setLoading(true)
                  setError('')
                  setSearch(event.target.value)
                }}
                placeholder="Search name or account number"
                type="search"
                value={search}
              />
            </label>
            <label className="ops-users-sort">
              <span>Sort by</span>
              <select
                value={sort}
                onChange={(event) => {
                  setLoading(true)
                  setError('')
                  setSort(event.target.value as SortOption)
                }}
              >
                <option value="name_asc">Name: A to Z</option>
                <option value="name_desc">Name: Z to A</option>
                <option value="account_asc">Account number: A to Z</option>
                <option value="account_desc">Account number: Z to A</option>
                <option value="balance_desc">Balance: high to low</option>
                <option value="balance_asc">Balance: low to high</option>
                <option value="newest">Newest</option>
                <option value="oldest">Oldest</option>
              </select>
            </label>
          </div>
        </div>

        {error && <p className="ops-alert error" role="alert">{error}</p>}

        <div className="ops-users-summary">
          <span>{loading ? 'Updating results…' : `${users.length} user${users.length === 1 ? '' : 's'}`}</span>
          <span>{status === 'ACTIVE' ? 'Working accounts' : 'Frozen accounts'}</span>
        </div>

        <div className="ops-table-wrap">
          <table className="ops-table" aria-busy={loading}>
            <thead>
              <tr>
                <th>User</th>
                <th>Account number</th>
                <th>Balance</th>
                <th>Status</th>
                <th>Joined</th>
                <th>Access</th>
              </tr>
            </thead>
            <tbody>
              {!loading && users.map((user) => (
                <tr key={user.userId}>
                  <td>
                    <div className="ops-person">
                      <span>{user.name.slice(0, 1).toUpperCase()}</span>
                      <div><strong>{user.name}</strong><small>{user.email}</small></div>
                    </div>
                  </td>
                  <td>{user.accountNumber}</td>
                  <td>{user.balance && user.currency ? `${user.balance} ${user.currency}` : '—'}</td>
                  <td>
                    <span className={`ops-status ops-status-${user.accountStatus.toLowerCase()}`}>
                      {user.accountStatus === 'ACTIVE' ? 'Working' : 'Frozen'}
                    </span>
                  </td>
                  <td>{user.createdAt ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(user.createdAt)) : '—'}</td>
                  <td>
                    {status === 'ACTIVE'
                      ? <button className="ops-action danger" type="button" onClick={() => void changeAccountStatus(user, 'FROZEN')}>Freeze</button>
                      : <button className="ops-action" type="button" onClick={() => void changeAccountStatus(user, 'ACTIVE')}>Unfreeze</button>}
                  </td>
                </tr>
              ))}
              {!loading && users.length === 0 && (
                <tr><td className="ops-empty" colSpan={6}>No users match these filters.</td></tr>
              )}
              {loading && (
                <tr><td className="ops-empty" colSpan={6}>Loading users…</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  )
}
