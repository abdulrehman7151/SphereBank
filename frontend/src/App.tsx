import { useEffect, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { clearAuthSession } from './authApi'
import ConfirmPaymentPage from './pages/ConfirmPaymentPage'
import DashboardPage from './pages/DashboardPage'
import HistoryPage from './pages/HistoryPage'
import LoanPage from './pages/LoanPage'
import LoginPage from './pages/loginPage'
import MyAccountPage from './pages/MyAccountPage'
import SignupPage from './pages/signupPage'
import TransferPage from './pages/TransferPage'

function ProtectedPage({ children }: { children: ReactNode }) {
  const token = localStorage.getItem('banksphere_token')
  if (!token) return <Navigate to="/" replace />

  const expiresAt = getTokenExpiration(token)
  if (expiresAt === null) return <ExpiredSessionRedirect />

  return <SessionExpiryRedirect expiresAt={expiresAt}>{children}</SessionExpiryRedirect>
}

function getTokenExpiration(token: string): number | null {
  try {
    const encodedPayload = token.split('.')[1]
    if (!encodedPayload) return null

    const base64 = encodedPayload.replace(/-/g, '+').replace(/_/g, '/')
    const paddedBase64 = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')
    const payload = JSON.parse(window.atob(paddedBase64)) as { exp?: unknown }
    return typeof payload.exp === 'number' ? payload.exp * 1000 : null
  } catch {
    return null
  }
}

function ExpiredSessionRedirect() {
  useEffect(() => {
    clearAuthSession()
  }, [])

  return <Navigate to="/" replace />
}

function SessionExpiryRedirect({
  expiresAt,
  children,
}: {
  expiresAt: number
  children: ReactNode
}) {
  const navigate = useNavigate()

  useEffect(() => {
    const expireSession = () => {
      clearAuthSession()
      navigate('/', { replace: true })
    }
    const checkExpiration = () => {
      if (Date.now() >= expiresAt) expireSession()
    }
    const remainingTime = expiresAt - Date.now()
    if (remainingTime <= 0) {
      expireSession()
      return
    }

    const timeout = window.setTimeout(expireSession, remainingTime)

    window.addEventListener('focus', checkExpiration)
    document.addEventListener('visibilitychange', checkExpiration)
    return () => {
      window.clearTimeout(timeout)
      window.removeEventListener('focus', checkExpiration)
      document.removeEventListener('visibilitychange', checkExpiration)
    }
  }, [expiresAt, navigate])

  return children
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LoginPage />} />
        <Route path="/singup" element={<SignupPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/dashboard" element={<ProtectedPage><DashboardPage /></ProtectedPage>} />
        <Route path="/history" element={<ProtectedPage><HistoryPage /></ProtectedPage>} />
        <Route path="/loans" element={<ProtectedPage><LoanPage /></ProtectedPage>} />
        <Route path="/transfer" element={<ProtectedPage><TransferPage /></ProtectedPage>} />
        <Route path="/confirm-payment" element={<ProtectedPage><ConfirmPaymentPage /></ProtectedPage>} />
        <Route path="/my-account" element={<ProtectedPage><MyAccountPage /></ProtectedPage>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
