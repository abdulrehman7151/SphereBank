import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import ConfirmPaymentPage from './pages/ConfirmPaymentPage'
import DashboardPage from './pages/DashboardPage'
import LoginPage from './pages/loginPage'
import MyAccountPage from './pages/MyAccountPage'
import SignupPage from './pages/signupPage'
import TransferPage from './pages/TransferPage'

function ProtectedPage({ children }: { children: ReactNode }) {
  const token = localStorage.getItem('banksphere_token')
  return token ? children : <Navigate to="/" replace />
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LoginPage />} />
        <Route path="/singup" element={<SignupPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/dashboard" element={<ProtectedPage><DashboardPage /></ProtectedPage>} />
        <Route path="/transfer" element={<ProtectedPage><TransferPage /></ProtectedPage>} />
        <Route path="/confirm-payment" element={<ProtectedPage><ConfirmPaymentPage /></ProtectedPage>} />
        <Route path="/my-account" element={<ProtectedPage><MyAccountPage /></ProtectedPage>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
