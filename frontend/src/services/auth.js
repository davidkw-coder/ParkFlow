import { apiRequest, clearToken, getToken, setToken } from './api.js'

export const navigationByRole = {
  OWNER: [
    { label: 'Dashboard', icon: 'dashboard' }, { label: 'Parking spaces', icon: 'parking' },
    { label: 'Active sessions', icon: 'clock' }, { label: 'Activity log', icon: 'activity' },
    { label: 'Locations', icon: 'map' }, { label: 'Reports', icon: 'activity' }, { label: 'Team & access', icon: 'users' },
  ],
  MANAGER: [
    { label: 'Dashboard', icon: 'dashboard' }, { label: 'Parking spaces', icon: 'parking' },
    { label: 'Active sessions', icon: 'clock' }, { label: 'Process exit', icon: 'exit' }, { label: 'Activity log', icon: 'activity' },
    { label: 'Locations', icon: 'map' }, { label: 'Reports', icon: 'activity' },
  ],
  ATTENDANT: [
    { label: 'Dashboard', icon: 'dashboard' }, { label: 'Parking spaces', icon: 'parking' },
    { label: 'Active sessions', icon: 'clock' }, { label: 'Register vehicle', icon: 'plus' },
  ],
  CASHIER: [
    { label: 'Dashboard', icon: 'dashboard' }, { label: 'Active sessions', icon: 'clock' },
    { label: 'Process exit', icon: 'exit' },
  ],
}

export function mapUser(user) {
  return {
    id: user.id,
    name: user.full_name,
    email: user.email,
    phone: user.phone || '',
    role: user.role,
    facilities: user.facilities || [],
  }
}

export async function authenticate(email, password, remember = false) {
  const data = await apiRequest('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
  })
  setToken(data.accessToken, remember)
  return mapUser(data.user)
}

export async function restoreSession() {
  if (!getToken()) return null
  try {
    const data = await apiRequest('/auth/me')
    return mapUser(data.user)
  } catch {
    clearToken()
    return null
  }
}

export async function logout() {
  try {
    if (getToken()) await apiRequest('/auth/logout', { method: 'POST' })
  } finally {
    clearToken()
  }
}
