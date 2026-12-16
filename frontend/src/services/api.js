const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api').replace(/\/$/, '')
const TOKEN_KEY = 'parkflow-access-token'

export function getToken() {
  return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY)
}

export function setToken(token, remember = false) {
  clearToken(false)
  ;(remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token)
  window.dispatchEvent(new Event('parkflow-auth-change'))
}

export function clearToken(announce = true) {
  sessionStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(TOKEN_KEY)
  if (announce) window.dispatchEvent(new Event('parkflow-auth-change'))
}

export async function apiRequest(path, options = {}) {
  const headers = new Headers(options.headers || {})
  if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  const token = getToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)

  let response
  try {
    response = await fetch(`${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`, { ...options, headers })
  } catch {
    throw new Error('ParkFlow API is unavailable. Check that the backend is running and try again.')
  }
  const payload = await response.json().catch(() => ({}))
  if (!response.ok || payload.success === false) {
    if (response.status === 401 && token) clearToken()
    const error = new Error(payload.message || `Request failed (${response.status}).`)
    error.status = response.status
    error.details = payload.errors || []
    throw error
  }
  return payload.data
}

export async function checkApiHealth() {
  return apiRequest('/health')
}

export function endpoint(path, query = {}) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, value)
  }
  const suffix = params.size ? `?${params}` : ''
  return `${path}${suffix}`
}
