const MOCK_PASSWORD = 'ParkFlow2026!'
const STORAGE_KEY = 'parkflow-remembered-user'

const accounts = [
  {
    id: 'owner',
    name: 'Taylor Brooks',
    email: 'owner@parkflow.demo',
    phone: '+1 415 555 0101',
    role: 'Owner',
  },
  {
    id: 'manager',
    name: 'Priya Shah',
    email: 'manager@parkflow.demo',
    phone: '+1 415 555 0102',
    role: 'Manager',
  },
  {
    id: 'attendant',
    name: 'Alex Morgan',
    email: 'attendant@parkflow.demo',
    phone: '+1 415 555 0103',
    role: 'Attendant',
  },
  {
    id: 'cashier',
    name: 'Jordan Lee',
    email: 'cashier@parkflow.demo',
    phone: '+1 415 555 0104',
    role: 'Cashier',
  },
]

export const navigationByRole = {
  Owner: [
    { label: 'Dashboard', icon: 'dashboard' },
    { label: 'Parking spaces', icon: 'parking' },
    { label: 'Active sessions', icon: 'clock' },
    { label: 'Activity log', icon: 'activity' },
    { label: 'Locations', icon: 'map' },
    { label: 'Reports', icon: 'activity' },
    { label: 'Team & access', icon: 'users' },
  ],
  Manager: [
    { label: 'Dashboard', icon: 'dashboard' },
    { label: 'Parking spaces', icon: 'parking' },
    { label: 'Active sessions', icon: 'clock' },
    { label: 'Register vehicle', icon: 'plus' },
    { label: 'Process exit', icon: 'exit' },
    { label: 'Activity log', icon: 'activity' },
    { label: 'Locations', icon: 'map' },
    { label: 'Reports', icon: 'activity' },
  ],
  Attendant: [
    { label: 'Dashboard', icon: 'dashboard' },
    { label: 'Parking spaces', icon: 'parking' },
    { label: 'Active sessions', icon: 'clock' },
    { label: 'Register vehicle', icon: 'plus' },
    { label: 'Process exit', icon: 'exit' },
  ],
  Cashier: [
    { label: 'Dashboard', icon: 'dashboard' },
    { label: 'Active sessions', icon: 'clock' },
    { label: 'Process exit', icon: 'exit' },
    { label: 'Activity log', icon: 'activity' },
  ],
}

function getSafeUser(account) {
  const { id, name, email, phone, role } = account
  return { id, name, email, phone, role }
}

export async function authenticate(identifier, password) {
  await new Promise((resolve) => window.setTimeout(resolve, 650))
  const normalized = identifier.trim().toLowerCase()
  const digits = normalized.replace(/\D/g, '')
  const account = accounts.find((candidate) => (
    candidate.email === normalized || candidate.phone.replace(/\D/g, '') === digits
  ))

  if (!account || password !== MOCK_PASSWORD) return null
  return getSafeUser(account)
}

export function getRememberedUser() {
  const email = window.localStorage.getItem(STORAGE_KEY)
  const account = accounts.find((candidate) => candidate.email === email)
  if (!email || !account) return null
  return getSafeUser(account)
}

export function rememberUser(user) {
  window.localStorage.setItem(STORAGE_KEY, user.email)
}

export function forgetUser() {
  window.localStorage.removeItem(STORAGE_KEY)
}
