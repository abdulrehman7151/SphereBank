const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000'

export async function authRequest(path: string, body: object) {
  const response = await fetch(`${API_URL}/api/auth/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

  const data = await response.json()
  if (!response.ok) {
    throw new Error(data.message || 'Authentication request failed')
  }
  return data
}

export function saveAuthSession(token: string, user: object) {
  localStorage.setItem('banksphere_token', token)
  localStorage.setItem('banksphere_user', JSON.stringify(user))
}

export function clearAuthSession() {
  localStorage.removeItem('banksphere_token')
  localStorage.removeItem('banksphere_user')
}
