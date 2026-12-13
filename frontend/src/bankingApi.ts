import { clearAuthSession } from './authApi'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000'

export interface PaymentDetails {
  from: {
    name: string
    accountNumber: string
    accountType: string
  }
  to: {
    name: string
    accountNumber: string
    accountType: string
  }
  amount: string
  currency: string
}

export interface TransferResult {
  referenceNumber: string
  amount: string
  currency: string
  status: string
  createdAt: string
}

export async function bankingRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = localStorage.getItem('banksphere_token')
  if (!token) throw new Error('Your session has expired. Please sign in again.')

  const headers = new Headers(options.headers)
  headers.set('Authorization', `Bearer ${token}`)
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const response = await fetch(`${API_URL}/api/banking/${path}`, {
    ...options,
    headers,
  })
  if (response.status === 401) {
    clearAuthSession()
    window.location.replace('/')
    throw new Error('Your session has expired. Please sign in again.')
  }

  const data = (await response.json()) as { message?: string } & T
  if (!response.ok) {
    throw new Error(data.message || 'Unable to process this payment.')
  }
  return data
}

export function formatPaymentAmount(amount: string, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
    }).format(Number(amount))
  } catch {
    return `${amount} ${currency}`
  }
}
