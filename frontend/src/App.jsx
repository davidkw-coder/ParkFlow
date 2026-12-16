import { useEffect, useState } from 'react'
import { authenticate, logout, navigationByRole, restoreSession } from './services/auth.js'
import { checkApiHealth, getToken } from './services/api.js'
import Icon from './components/Icon.jsx'
import { ParkingProvider } from './context/ParkingContext.jsx'
import { useParking } from './context/parkingContext.js'
import RegisterVehiclePage from './components/RegisterVehiclePage.jsx'
import {
  ActiveSessionsPage,
  ActivityLogPage,
  DashboardPage,
  LocationsPage,
  ParkingSpacesPage,
  ProcessExitPage,
  ReportsPage,
  TeamAccessPage,
} from './components/WorkspacePages.jsx'
import './App.css'

function Button({ children, className = '', ...props }) {
  return <button className={`button ${className}`} {...props}>{children}</button>
}

function Input({ label, error, id, ...props }) {
  return (
    <div className={`form-field ${error ? 'has-error' : ''}`}>
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined} {...props} />
      {error && <span className="field-error" id={`${id}-error`}>{error}</span>}
    </div>
  )
}

function PasswordInput({ error, value, onChange }) {
  const [visible, setVisible] = useState(false)

  return (
    <div className={`form-field ${error ? 'has-error' : ''}`}>
      <label htmlFor="password">Password</label>
      <div className="password-wrap">
        <input
          id="password"
          type={visible ? 'text' : 'password'}
          placeholder="Enter your password"
          value={value}
          onChange={onChange}
          autoComplete="current-password"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'password-error' : undefined}
        />
        <button
          className="password-toggle"
          type="button"
          aria-label={visible ? 'Hide password' : 'Show password'}
          onClick={() => setVisible((current) => !current)}
        >
          <Icon name={visible ? 'eyeOff' : 'eye'} size={17} />
        </button>
      </div>
      {error && <span className="field-error" id="password-error">{error}</span>}
    </div>
  )
}

function Card({ className = '', children }) {
  return <section className={`card ${className}`}>{children}</section>
}

function Badge({ children, tone = 'teal' }) {
  return <span className={`badge badge-${tone}`}>{children}</span>
}

function Brand({ compact = false }) {
  return (
    <div className={`brand ${compact ? 'brand-compact' : ''}`}>
      <span className="brand-mark">
        <img src="/parkflow-logo.png" alt="" />
      </span>
      <span>ParkFlow</span>
    </div>
  )
}

function ParkingPreview() {
  return (
    <div className="parking-preview">
      <div className="preview-label">PARKING LAYOUT ILLUSTRATION</div>
      <div className="preview-slots">
        {['A01', 'A02', 'A03', 'A04', 'A05', 'A06', 'B01', 'B02', 'B03', 'B04', 'B05', 'B06'].map((slot, index) => (
          <div className={`preview-slot ${index === 2 ? 'preview-available' : ''}`} key={slot}>
            <Icon name={index === 2 ? 'parking' : index % 3 === 0 ? 'car' : 'parking'} size={14} />
            <span>{slot}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function LoginPage({ onLogin }) {
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(false)
  const [errors, setErrors] = useState({})
  const [loginError, setLoginError] = useState('')
  const [helpMessage, setHelpMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [apiUnavailable, setApiUnavailable] = useState(false)

  useEffect(() => {
    let mounted = true
    checkApiHealth().then(() => { if (mounted) setApiUnavailable(false) })
      .catch(() => { if (mounted) setApiUnavailable(true) })
    return () => { mounted = false }
  }, [])

  function validate() {
    const nextErrors = {}
    const trimmedIdentifier = identifier.trim()
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedIdentifier)
    if (!trimmedIdentifier) nextErrors.identifier = 'Email is required.'
    else if (!isEmail) nextErrors.identifier = 'Enter a valid work email address.'
    if (!password) nextErrors.password = 'Password is required.'

    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setLoginError('')
    setHelpMessage('')
    if (!validate()) return

    setLoading(true)
    try {
      const user = await authenticate(identifier, password, remember)
      onLogin(user, remember)
    } catch (error) {
      setLoginError(error.status === 401
        ? 'Invalid email or password. Sign-in requires an active account registered in the ParkFlow backend; frontend demo credentials are not accepted.'
        : error.message || 'Unable to sign in. Check your credentials and try again.')
    } finally {
      setLoading(false)
    }
  }

  function updateIdentifier(event) {
    setIdentifier(event.target.value)
    setErrors((current) => ({ ...current, identifier: '' }))
    setLoginError('')
  }

  function updatePassword(event) {
    setPassword(event.target.value)
    setErrors((current) => ({ ...current, password: '' }))
    setLoginError('')
  }

  return (
    <main className="auth-layout">
      <header className="mobile-brandbar"><Brand compact /></header>
      <section className="auth-brand-panel">
        <Brand />
        <div className="brand-copy">
          <p className="eyebrow">PARKING OPERATIONS PLATFORM</p>
          <h1>Parking Management<br className="desktop-break" /> System</h1>
          <p className="brand-description">Register vehicles, assign slots, and keep track of every parking session in one workspace.</p>
          <ParkingPreview />
        </div>
        <p className="brand-footer">PARKING OPERATIONS WORKSPACE</p>
      </section>

      <section className="auth-form-panel">
        <div className="auth-form-content">
          <Card className="login-card">
            <p className="eyebrow">SECURE ACCESS</p>
            <h2>Sign in</h2>
            <p className="login-description">Use your work credentials to access ParkFlow.</p>
            {loginError && (
              <div className="login-alert" role="alert">
                <span className="alert-symbol">!</span>
                {loginError}
              </div>
            )}
            {apiUnavailable && <div className="login-alert" role="status">ParkFlow API is unavailable. Start the backend and verify VITE_API_BASE_URL.</div>}
            {helpMessage && <p className="help-message" role="status">{helpMessage}</p>}
            <form onSubmit={handleSubmit} noValidate>
              <Input
                id="identifier"
                label="Work email"
                placeholder="Enter your work email"
                value={identifier}
                onChange={updateIdentifier}
                autoComplete="username"
                error={errors.identifier}
              />
              <PasswordInput error={errors.password} value={password} onChange={updatePassword} />
              <div className="form-options">
                <label className="remember-option">
                  <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
                  <span className="custom-checkbox"><Icon name="check" size={12} /></span>
                  Remember me
                </label>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => setHelpMessage('Please contact your parking administrator to reset your password.')}
                >
                  Forgot password?
                </button>
              </div>
              <Button type="submit" className="login-button" disabled={loading}>
                {loading ? <><span className="spinner" /> Signing in...</> : <>Log in <Icon name="arrow" size={16} /></>}
              </Button>
            </form>
          </Card>
          <p className="access-note"><Icon name="lock" size={13} /> Need access? Contact your parking administrator.</p>
        </div>
      </section>
    </main>
  )
}

function UserProfile({ user, onClick }) {
  return (
    <button className="user-profile" type="button" onClick={onClick} aria-label="Open account menu">
      <span className="avatar"><Icon name="user" size={17} /></span>
      <span className="profile-copy"><strong>{user.name}</strong><small>{user.role}</small></span>
      <Icon name="chevron" size={14} />
    </button>
  )
}

function NavigationItem({ item, active, onClick }) {
  return (
    <button className={`navigation-item ${active ? 'is-active' : ''}`} type="button" onClick={onClick}>
      <Icon name={item.icon} size={17} />
      <span>{item.label}</span>
      {active && <span className="active-dot" />}
    </button>
  )
}

function Sidebar({ user, location, activePage, onNavigate, onLogout, open, onClose, apiStatus }) {
  const items = navigationByRole[user.role] || navigationByRole.ATTENDANT

  return (
    <>
      {open && <button className="sidebar-backdrop" aria-label="Close navigation" onClick={onClose} />}
      <aside className={`sidebar ${open ? 'sidebar-open' : ''}`}>
        <div className="sidebar-brand"><Brand /></div>
        {items.some((item) => item.label === 'Locations') ? <button className="location-switcher" type="button" onClick={() => onNavigate('Locations')}>
          <span className="location-icon"><Icon name="map" size={16} /></span>
          <span><strong>{location.name}</strong><small>{location.city}</small></span>
          <Icon name="chevron" size={14} />
        </button> : <div className="location-switcher" aria-label="Assigned facility">
          <span className="location-icon"><Icon name="map" size={16} /></span>
          <span><strong>{location.name}</strong><small>{location.city}</small></span>
        </div>}
        <p className="nav-section-label">OPERATIONS</p>
        <nav className="main-navigation" aria-label="Main navigation">
          {items.map((item) => (
            <NavigationItem
              key={item.label}
              item={item}
              active={activePage === item.label}
              onClick={() => {
                onNavigate(item.label)
                onClose()
              }}
            />
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="system-status"><span /> {apiStatus ? 'All systems operational' : 'API connection unavailable'}</div>
          <button className="sidebar-logout" type="button" onClick={onLogout}><Icon name="logout" size={17} /> Sign out</button>
        </div>
      </aside>
    </>
  )
}

function Topbar({ user, activePage, onMenu, onProfile }) {
  return (
    <header className="topbar">
      <div className="mobile-topbar-brand"><Brand compact /></div>
      <button className="mobile-menu-button" type="button" onClick={onMenu} aria-label="Open navigation">
        <Icon name="menu" size={20} />
      </button>
      <div className="breadcrumbs"><span>Workspace</span><span className="breadcrumb-separator">›</span><strong>{activePage}</strong></div>
      <div className="topbar-actions">
        <Badge><span className="status-dot" /> Shift active</Badge>
        <button className="icon-button notification-button" type="button" aria-label="Notifications"><Icon name="bell" size={17} /></button>
        <UserProfile user={user} onClick={onProfile} />
      </div>
    </header>
  )
}

function MobileNav({ user, activePage, onNavigate }) {
  const shortLabels = {
    Dashboard: 'Dashboard',
    'Parking spaces': 'Slots',
    'Register vehicle': 'Entry',
    'Active sessions': 'Sessions',
  }
  const roleItems = new Map((navigationByRole[user.role] || []).map((item) => [item.label, item]))
  const shortcuts = ['Dashboard', 'Parking spaces', 'Register vehicle', 'Active sessions']
    .filter((label) => roleItems.has(label))
    .map((label) => roleItems.get(label))

  return (
    <nav className="mobile-bottom-nav" aria-label="Workspace navigation">
      {shortcuts.map((item) => (
        <button
          className={activePage === item.label ? 'mobile-nav-active' : ''}
          key={item.label}
          type="button"
          onClick={() => onNavigate(item.label)}
        >
          <Icon name={item.icon} size={18} />
          <span>{shortLabels[item.label]}</span>
        </button>
      ))}
    </nav>
  )
}

function ParkFlowApp() {
  const [user, setUser] = useState(null)
  const [sessionReady, setSessionReady] = useState(false)
  const [activePage, setActivePage] = useState('Dashboard')
  const [menuOpen, setMenuOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [exitSession, setExitSession] = useState(null)
  const { activeLocation, setActiveLocation, error: dataError, loading: dataLoading, refresh } = useParking()

  useEffect(() => {
    let mounted = true
    restoreSession().then((restored) => {
      if (mounted) { setUser(restored); setSessionReady(true); if (restored) refresh() }
    })
    return () => { mounted = false }
  }, [refresh])

  useEffect(() => {
    const onAuthChange = () => {
      if (!getToken()) setUser(null)
    }
    window.addEventListener('parkflow-auth-change', onAuthChange)
    return () => window.removeEventListener('parkflow-auth-change', onAuthChange)
  }, [])

  useEffect(() => {
    document.title = user ? `${activePage} | ParkFlow` : 'ParkFlow | Sign in'
  }, [activePage, user])

  function handleLogin(nextUser) {
    setUser(nextUser)
    setActivePage('Dashboard')
  }

  async function handleLogout() {
    await logout()
    setUser(null)
    setActivePage('Dashboard')
    setMenuOpen(false)
    setProfileOpen(false)
  }

  function navigatePage(page) {
    setActivePage(page)
    setExitSession(null)
    setProfileOpen(false)
  }

  function openExit(session) {
    setExitSession(session)
    setActivePage('Process exit')
    setProfileOpen(false)
  }

  function openRegistration() {
    setActivePage('Register vehicle')
    setProfileOpen(false)
  }

  if (!sessionReady) return <main className="auth-layout"><section className="auth-form-panel"><div className="auth-form-content">Connecting to ParkFlow…</div></section></main>
  if (!user) return <LoginPage onLogin={handleLogin} />

  return (
    <div className="workspace">
      <Sidebar
        user={user}
        location={activeLocation}
        activePage={activePage}
        onNavigate={navigatePage}
        onLogout={handleLogout}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        apiStatus={!dataError && !dataLoading}
      />
      <div className="workspace-main">
        <Topbar
          user={user}
          activePage={activePage}
          onMenu={() => setMenuOpen(true)}
          onProfile={() => setProfileOpen((current) => !current)}
        />
        {profileOpen && (
          <div className="profile-menu">
            <span><strong>{user.name}</strong><small>{user.email}</small></span>
            <button type="button" onClick={handleLogout}><Icon name="logout" size={16} /> Sign out</button>
          </div>
        )}
        <main className="page-content">
          {dataError && <div className="login-alert" role="alert">{dataError} <button type="button" className="text-button" onClick={refresh}>Retry</button></div>}
          {!dataError && dataLoading && <div className="inline-notice" role="status">Refreshing live ParkFlow data…</div>}
          {activePage === 'Dashboard' || activePage === 'Overview' ? (
            <DashboardPage user={user} onNavigate={navigatePage} onProcessExit={openExit} onRegister={openRegistration} />
          ) : activePage === 'Parking spaces' ? (
            <ParkingSpacesPage role={user.role} onProcessExit={openExit} onRegister={openRegistration} />
          ) : activePage === 'Register vehicle' ? (
            <RegisterVehiclePage onCancel={() => navigatePage('Dashboard')} onViewSessions={() => navigatePage('Active sessions')} />
          ) : activePage === 'Active sessions' ? (
            <ActiveSessionsPage role={user.role} onProcessExit={openExit} onRegister={openRegistration} />
          ) : activePage === 'Process exit' ? (
            <ProcessExitPage initialSession={exitSession} onNavigate={navigatePage} />
          ) : activePage === 'Activity log' ? (
            <ActivityLogPage />
          ) : activePage === 'Locations' ? (
            <LocationsPage onSwitchLocation={(locationId) => { setActiveLocation(locationId); refresh(); navigatePage('Dashboard') }} />
          ) : activePage === 'Reports' ? (
            <ReportsPage />
          ) : activePage === 'Team & access' ? (
            <TeamAccessPage />
          ) : (
            <DashboardPage user={user} onNavigate={navigatePage} onProcessExit={openExit} onRegister={openRegistration} />
          )}
        </main>
      </div>
      <MobileNav user={user} activePage={activePage} onNavigate={navigatePage} />
    </div>
  )
}

function App() {
  return (
    <ParkingProvider>
      <ParkFlowApp />
    </ParkingProvider>
  )
}

export default App
