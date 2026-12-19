import { clearAuthSession } from '../authApi'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000'

export type Pagination = {
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export type EmployeeUser = {
  userId: string
  name: string
  email: string
  phoneNumber: string | null
  createdAt: string | null
  userStatus: string
  accountCount: number
  totalBalance: string | null
  accountStatus: string | null
  currency: string | null
}

export type EmployeeAccount = {
  accountId: string
  accountNumber: string
  currency: string | null
  balance: string | null
  accountStatus: string | null
  openedAt: string | null
  accountType: string | null
  userId: string
  accountHolder: string
  accountHolderEmail?: string
  accountHolderPhone?: string | null
  userStatus?: string
  branchName?: string | null
  branchCode?: string | null
}

export type EmployeeTransaction = {
  transactionId: string
  referenceNumber: string | null
  transactionType: string | null
  amount: string | null
  currency: string | null
  status: string | null
  createdAt: string | null
  initiatedByUserId: string | null
  sourceAccountId: string | null
  sourceAccountNumber: string | null
  senderName: string | null
  destinationAccountId: string | null
  destinationAccountNumber: string | null
  receiverName: string | null
}

export type EmployeeFilters = {
  page?: number
  pageSize?: number
  search?: string
  sort?: string
  status?: string
  accountStatus?: string
  type?: string
  dateFrom?: string
  dateTo?: string
}

export async function employeeRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = localStorage.getItem('banksphere_token')
  if (!token) throw new Error('Your session has expired.')
  const headers = new Headers(options.headers)
  headers.set('Authorization', `Bearer ${token}`)
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  const response = await fetch(`${API_URL}/api/employee/${path}`, { ...options, headers })
  if (response.status === 401 || response.status === 403) {
    clearAuthSession()
    window.location.replace('/')
  }
  const data = await response.json() as { message?: string } & T
  if (!response.ok) throw new Error(data.message || 'Unable to load employee data.')
  return data
}

export function employeeQuery(filters: EmployeeFilters) {
  const params = new URLSearchParams()
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== '') params.set(key, String(value))
  })
  return params.toString()
}

export function formatDate(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

export function formatMoney(value: string | number | null | undefined, currency = 'PKR') {
  if (value === null || value === undefined || value === '') return '—'
  const amount = Number(value)
  if (!Number.isFinite(amount)) return `${value} ${currency}`
  if (/^[A-Za-z]{3}$/.test(currency)) {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: currency.toUpperCase(),
      maximumFractionDigits: 2,
    }).format(amount)
  }
  return `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(amount)} ${currency}`
}

export function maskAccount(value: string | null | undefined) {
  if (!value) return '—'
  return `•••• ${value.slice(-4)}`
}
