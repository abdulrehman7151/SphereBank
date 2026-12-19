import { useEffect, useState } from 'react'
import { clearAuthSession } from '../authApi'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { employeeRequest, type EmployeeAccount, type EmployeeTransaction, type EmployeeUser } from './employeeApi'
import './employee.css'

type SearchResults = {
  users: Pick<EmployeeUser, 'userId' | 'name' | 'email'>[]
  accounts: Pick<EmployeeAccount, 'accountId' | 'accountNumber' | 'accountHolder' | 'userId'>[]
  transactions: Pick<EmployeeTransaction, 'transactionId' | 'referenceNumber' | 'status'>[]
}

const navigation = [
  { to: '/employee', label: 'Dashboard', icon: '▦', end: true },
  { to: '/employee/users', label: 'All users', icon: '◉', end: false },
  { to: '/employee/accounts', label: 'Bank accounts', icon: '▣', end: false },
  { to: '/employee/transactions', label: 'Transactions', icon: '⇄', end: false },
]

export default function EmployeePortal() {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [results, setResults] = useState<SearchResults | null>(null)
  const [searchError, setSearchError] = useState('')
  const [searchLoading, setSearchLoading] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    const query = search.trim()
    if (query.length < 2) return
    let active = true
    const controller = new AbortController()
    const timeout = window.setTimeout(() => {
      setSearchLoading(true)
      employeeRequest<SearchResults>(`search?q=${encodeURIComponent(query)}`, { signal: controller.signal })
        .then((response) => {
          if (active) {
            setResults(response)
            setSearchError('')
          }
        })
        .catch((error: unknown) => {
          if (active && !controller.signal.aborted) {
            setSearchError(error instanceof Error ? error.message : 'Unable to search records.')
            setResults(null)
          }
        })
        .finally(() => {
          if (active) setSearchLoading(false)
        })
    }, 250)
    return () => {
      active = false
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [search])

  function signOut() {
    clearAuthSession()
    window.location.replace('/')
  }

  function openResult(path: string) {
    setSearch('')
    setResults(null)
    navigate(path)
  }

  const pageName = location.pathname === '/employee'
    ? 'Dashboard'
    : location.pathname.startsWith('/employee/users')
      ? 'Users'
      : location.pathname.startsWith('/employee/accounts')
        ? 'Accounts'
        : location.pathname.startsWith('/employee/transactions')
          ? 'Transactions'
          : 'My profile'

  return (
    <div className={`employee-shell${collapsed ? ' is-collapsed' : ''}${mobileOpen ? ' mobile-open' : ''}`}>
      <aside className="employee-sidebar">
        <div className="employee-brand">
          <span className="employee-brand-mark">B</span>
          <span className="employee-brand-name">BankSphere<small>EMPLOYEE PORTAL</small></span>
        </div>
        <p className="employee-nav-label">OVERVIEW</p>
        <nav className="employee-nav" aria-label="Employee navigation">
          {navigation.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `employee-nav-link${isActive ? ' selected' : ''}`}
              title={collapsed ? item.label : undefined}
              onClick={() => setMobileOpen(false)}
            >
              <span className="employee-nav-icon" aria-hidden="true">{item.icon}</span>
              <span className="employee-nav-text">{item.label}</span>
            </NavLink>
          ))}
        </nav>
        <p className="employee-nav-label employee-monitor-label">ACCOUNT</p>
        <nav className="employee-nav" aria-label="Employee account">
          <NavLink
            to="/employee/profile"
            className={({ isActive }) => `employee-nav-link${isActive ? ' selected' : ''}`}
            title={collapsed ? 'My profile' : undefined}
            onClick={() => setMobileOpen(false)}
          >
            <span className="employee-nav-icon" aria-hidden="true">◎</span>
            <span className="employee-nav-text">My profile</span>
          </NavLink>
        </nav>
        <div className="employee-sidebar-bottom">
          <p>Read-only workspace<small>Monitoring access</small></p>
          <button type="button" onClick={signOut}>
            <span className="employee-nav-icon" aria-hidden="true">↪</span>
            <span className="employee-nav-text">Sign out</span>
          </button>
        </div>
      </aside>

      <section className="employee-main">
        <header className="employee-topbar">
          <button
            className="employee-menu-toggle"
            type="button"
            onClick={() => {
              if (window.matchMedia('(max-width: 720px)').matches) {
                setMobileOpen((value) => !value)
              } else {
                setCollapsed((value) => !value)
              }
            }}
            aria-label="Toggle navigation"
          >☰</button>
          <div className="employee-crumb"><span>BankSphere</span><i>/</i><strong>{pageName}</strong></div>
          <div className="employee-global-search">
            <label>
              <span aria-hidden="true">⌕</span>
              <input
                type="search"
                placeholder="Search users, accounts, transactions..."
                aria-label="Global search"
                value={search}
                onChange={(event) => {
                  const value = event.target.value
                  setSearch(value)
                  setResults(null)
                  setSearchError('')
                  setSearchLoading(value.trim().length >= 2)
                }}
              />
            </label>
            {(results || searchError || searchLoading) && (
              <div className="employee-search-results">
                {searchLoading && <p className="employee-search-state">Searching records…</p>}
                {searchError && <p className="employee-search-error" role="alert">{searchError}</p>}
                {results && (
                  <>
                    {results.users.length > 0 && (
                      <section>
                        <h3>Users</h3>
                        {results.users.map((user) => (
                          <button key={user.userId} type="button" onClick={() => openResult(`/employee/users/${user.userId}`)}>
                            <strong>{user.name}</strong><small>{user.email} · ID {user.userId}</small>
                          </button>
                        ))}
                      </section>
                    )}
                    {results.accounts.length > 0 && (
                      <section>
                        <h3>Accounts</h3>
                        {results.accounts.map((account) => (
                          <button key={account.accountId} type="button" onClick={() => openResult(`/employee/accounts/${account.accountId}`)}>
                            <strong>{account.accountHolder}</strong><small>Account {account.accountNumber}</small>
                          </button>
                        ))}
                      </section>
                    )}
                    {results.transactions.length > 0 && (
                      <section>
                        <h3>Transactions</h3>
                        {results.transactions.map((transaction) => (
                          <button key={transaction.transactionId} type="button" onClick={() => openResult(`/employee/transactions/${transaction.transactionId}`)}>
                            <strong>Transaction {transaction.transactionId}</strong>
                            <small>{transaction.referenceNumber || 'No reference'} · {transaction.status || 'Unknown status'}</small>
                          </button>
                        ))}
                      </section>
                    )}
                    {!results.users.length && !results.accounts.length && !results.transactions.length && (
                      <p className="employee-search-state">No matching records.</p>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
          <span className="employee-role-badge"><i /> Employee</span>
        </header>
        <main className="employee-content">
          <Outlet />
        </main>
      </section>
      {mobileOpen && <button className="employee-mobile-scrim" type="button" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
    </div>
  )
}
