import { useEffect, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { clearAuthSession } from './authApi'
import EmployeeAccountDetailPage from './employee/EmployeeAccountDetailPage'
import EmployeeAccountsPage from './employee/EmployeeAccountsPage'
import EmployeeOverview from './employee/EmployeeOverview'
import EmployeePortal from './employee/EmployeePortal'
import EmployeeProfilePage from './employee/EmployeeProfilePage'
import EmployeeTransactionDetailPage from './employee/EmployeeTransactionDetailPage'
import EmployeeTransactionsPage from './employee/EmployeeTransactionsPage'
import EmployeeUserDetailPage from './employee/EmployeeUserDetailPage'
import EmployeeUsersPage from './employee/EmployeeUsersPage'
import OperationsConsole from './ops/OperationsConsole'
import ConfirmPaymentPage from './pages/ConfirmPaymentPage'
import DashboardPage from './pages/DashboardPage'
import LoginPage from './pages/loginPage'
import MyAccountPage from './pages/MyAccountPage'
import SignupPage from './pages/signupPage'
import TransferPage from './pages/TransferPage'

type Role = 'user' | 'employee' | 'admin'

function readSession(): { role: Role; expiresAt: number } | null {
  const token = localStorage.getItem('banksphere_token')
  if (!token) return null
  try {
    const payloadPart = token.split('.')[1]
    if (!payloadPart) return null
    const base64 = payloadPart.replace(/-/g, '+').replace(/_/g, '/')
    const payload = JSON.parse(window.atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='))) as {
      exp?: unknown
      role?: unknown
    }
    if (
      typeof payload.exp !== 'number'
      || typeof payload.role !== 'string'
      || !['user', 'employee', 'admin'].includes(payload.role.toLowerCase())
    ) return null
    const expiresAt = payload.exp * 1000
    if (Date.now() >= expiresAt) return null
    return { role: payload.role.toLowerCase() as Role, expiresAt }
  } catch {
    return null
  }
}

function homeForRole(role: Role) {
  if (role === 'admin') return '/ops-console'
  if (role === 'employee') return '/employee'
  return '/dashboard'
}

function InvalidSessionRedirect() {
  useEffect(() => {
    clearAuthSession()
  }, [])
  return <Navigate to="/" replace />
}

function EntryRoute({ children }: { children: ReactNode }) {
  const token = localStorage.getItem('banksphere_token')
  const session = readSession()
  if (session) return <Navigate to={homeForRole(session.role)} replace />
  if (token) return <InvalidSessionRedirect />
  return children
}

function ProtectedRoute({ role, children }: { role: Role; children: ReactNode }) {
  const token = localStorage.getItem('banksphere_token')
  const session = readSession()
  if (!session) return token ? <InvalidSessionRedirect /> : <Navigate to="/" replace />
  if (session.role !== role) return <Navigate to={homeForRole(session.role)} replace />
  return <SessionExpiryRedirect expiresAt={session.expiresAt}>{children}</SessionExpiryRedirect>
}

function SessionExpiryRedirect({ expiresAt, children }: { expiresAt: number; children: ReactNode }) {
  const navigate = useNavigate()
  useEffect(() => {
    const expire = () => {
      clearAuthSession()
      navigate('/', { replace: true })
    }
    const remaining = expiresAt - Date.now()
    if (remaining <= 0) expire()
    const timeout = window.setTimeout(expire, Math.max(remaining, 0))
    return () => window.clearTimeout(timeout)
  }, [expiresAt, navigate])
  return children
}

function RoleRedirect() {
  const token = localStorage.getItem('banksphere_token')
  const session = readSession()
  if (session) return <Navigate to={homeForRole(session.role)} replace />
  if (token) return <InvalidSessionRedirect />
  return <Navigate to="/" replace />
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<EntryRoute><LoginPage /></EntryRoute>} />
        <Route path="/singup" element={<EntryRoute><SignupPage /></EntryRoute>} />
        <Route path="/signup" element={<EntryRoute><SignupPage /></EntryRoute>} />
        <Route path="/dashboard" element={<ProtectedRoute role="user"><DashboardPage /></ProtectedRoute>} />
        <Route path="/transfer" element={<ProtectedRoute role="user"><TransferPage /></ProtectedRoute>} />
        <Route path="/confirm-payment" element={<ProtectedRoute role="user"><ConfirmPaymentPage /></ProtectedRoute>} />
        <Route path="/my-account" element={<ProtectedRoute role="user"><MyAccountPage /></ProtectedRoute>} />
        <Route path="/employee" element={<ProtectedRoute role="employee"><EmployeePortal /></ProtectedRoute>}>
          <Route index element={<EmployeeOverview />} />
          <Route path="users" element={<EmployeeUsersPage />} />
          <Route path="users/:userId" element={<EmployeeUserDetailPage />} />
          <Route path="accounts" element={<EmployeeAccountsPage />} />
          <Route path="accounts/:accountId" element={<EmployeeAccountDetailPage />} />
          <Route path="transactions" element={<EmployeeTransactionsPage />} />
          <Route path="transactions/:transactionId" element={<EmployeeTransactionDetailPage />} />
          <Route path="profile" element={<EmployeeProfilePage />} />
          <Route path="*" element={<Navigate to="/employee" replace />} />
        </Route>
        <Route path="/employee-dashboard" element={<ProtectedRoute role="employee"><Navigate to="/employee" replace /></ProtectedRoute>} />
        <Route path="/ops-console" element={<ProtectedRoute role="admin"><OperationsConsole /></ProtectedRoute>} />
        <Route path="*" element={<RoleRedirect />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
