import { clearAuthSession } from '../authApi'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000'

export type CustomerAccount = {
  userId: string
  name: string
  email: string
  phoneNumber: string | null
  createdAt: string | null
  accountId: string
  accountNumber: string
  currency: string | null
  balance: string | null
  accountStatus: 'ACTIVE' | 'FROZEN'
}

export type EmployeeRecord = {
  employeeId: string
  userId: string
  employeeCode: string
  designation: string
  hireDate: string | null
  branchName: string | null
  name: string
  email: string
  status: string
}

export type EmployeeBranch = {
  branchId: string
  branchCode: string | null
  branchName: string
}

export type CreateEmployeeInput = {
  name: string
  fatherName: string
  email: string
  phoneNumber: string
  password: string
  gender: string
  employeeCode: string
  designation: string
  branchId: string
  hireDate: string
}

export async function operationsRequest<T>(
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

  const response = await fetch(`${API_URL}/api/ops-console/${path}`, {
    ...options,
    headers,
  })
  if (response.status === 401) {
    clearAuthSession()
    window.location.replace('/')
  }
  const data = await response.json() as { message?: string } & T
  if (!response.ok) throw new Error(data.message || 'Unable to complete the request.')
  return data
}

export function createEmployee(input: CreateEmployeeInput) {
  return operationsRequest<{ employee: EmployeeRecord & { phoneNumber?: string } }>(
    'employees',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  )
}

export function updateEmployeeStatus(
  employeeId: string,
  status: 'ACTIVE' | 'TERMINATED',
) {
  return operationsRequest<{ status: string }>(
    `employees/${encodeURIComponent(employeeId)}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    },
  )
}
