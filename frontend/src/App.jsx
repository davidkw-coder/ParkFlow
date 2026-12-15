import { useState } from 'react'
import {
  authenticate,
  getRememberedUser,
  navigationByRole,
  rememberUser,
  forgetUser,
} from './services/mockAuth.js'
import './App.css'

function Icon({ name, size = 18 }) {
  const paths = {
    activity: <><path d="M3 12h4l3-8 4 16 3-8h4" /></>,
    arrow: <><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></>,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></>,
    car: <><path d="m5 11 1.5-4h11L19 11" /><path d="M3 11h18v7H3z" /><path d="M6 18v2m12-2v2M6 14h2m8 0h2" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    chevron: <path d="m7 10 5 5 5-5" />,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    dashboard: <><rect x="3" y="3" width="8" height="8" rx="1" /><rect x="13" y="3" width="8" height="5" rx="1" /><rect x="13" y="10" width="8" height="11" rx="1" /><rect x="3" y="13" width="8" height="8" rx="1" /></>,
    eye: <><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" /><circle cx="12" cy="12" r="2.5" /></>,
    eyeOff: <><path d="m3 3 18 18M10.6 6.2A10.7 10.7 0 0 1 12 6c6.5 0 10 6 10 6a16 16 0 0 1-3.2 3.7M6.2 6.3C3.5 8 2 12 2 12s3.5 6 10 6a10 10 0 0 0 2.2-.2" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></>,
    grid: <><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><rect x="14" y="14" width="6" height="6" rx="1" /></>,
    lock: <><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>,
    logout: <><path d="M10 17l5-5-5-5m5 5H3" /><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" /></>,
    map: <><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z" /><path d="M9 3v15m6-12v15" /></>,
    menu: <><path d="M4 6h16M4 12h16M4 18h16" /></>,
    parking: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M10 17V7h4a3 3 0 1 1 0 6h-4" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    user: <><circle cx="12" cy="8" r="4" /><path d="M5 21a7 7 0 0 1 14 0" /></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" /></>,
    exit: <><path d="M10 17l5-5-5-5m5 5H3" /><path d="M13 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></>,
  }

  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name] || paths.dashboard}
    </svg>
  )
}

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
      <div className="preview-label">HARBOR CENTER&nbsp; / &nbsp;LEVEL 1</div>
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
  const [remember, setRemember] = useState(true)
  const [errors, setErrors] = useState({})
  const [loginError, setLoginError] = useState('')
  const [helpMessage, setHelpMessage] = useState('')
  const [loading, setLoading] = useState(false)

  function validate() {
    const nextErrors = {}
    const trimmedIdentifier = identifier.trim()
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedIdentifier)
    const isPhone = /^\+?[\d\s().-]{7,20}$/.test(trimmedIdentifier) && trimmedIdentifier.replace(/\D/g, '').length >= 7

    if (!trimmedIdentifier) nextErrors.identifier = 'Email or phone is required.'
    else if (!isEmail && !isPhone) nextErrors.identifier = 'Enter a valid email address or phone number.'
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
      const user = await authenticate(identifier, password)
      if (!user) {
        setLoginError('Check your credentials before trying again.')
        return
      }
      onLogin(user, remember)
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
        <p className="brand-footer">ATTENDANT WORKSPACE</p>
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
            {helpMessage && <p className="help-message" role="status">{helpMessage}</p>}
            <form onSubmit={handleSubmit} noValidate>
              <Input
                id="identifier"
                label="Email or phone"
                placeholder="Enter your email or phone"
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

function PageHeader({ title, description, eyebrow }) {
  return (
    <header className="page-header">
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h1>{title}</h1>
      <p>{description}</p>
    </header>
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

function Sidebar({ user, activePage, onNavigate, onLogout, open, onClose }) {
  const items = navigationByRole[user.role]

  return (
    <>
      {open && <button className="sidebar-backdrop" aria-label="Close navigation" onClick={onClose} />}
      <aside className={`sidebar ${open ? 'sidebar-open' : ''}`}>
        <div className="sidebar-brand"><Brand /></div>
        <button className="location-switcher" type="button" onClick={() => onNavigate('Locations')}>
          <span className="location-icon"><Icon name="map" size={16} /></span>
          <span><strong>Harbor Center</strong><small>San Francisco, CA</small></span>
          <Icon name="chevron" size={14} />
        </button>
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
          <div className="system-status"><span /> All systems operational</div>
          <button className="sidebar-logout" type="button" onClick={onLogout}><Icon name="logout" size={17} /> Sign out</button>
        </div>
      </aside>
    </>
  )
}

function Topbar({ user, activePage, onMenu, onProfile }) {
  return (
    <header className="topbar">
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

function Dashboard({ user }) {
  const roleCopy = {
    Owner: 'Your operations overview and team access are ready.',
    Manager: 'Your location operations workspace is ready.',
    Attendant: 'Your attendant workspace is ready for the shift.',
    Cashier: 'Your cashier workspace is ready for the shift.',
  }

  return (
    <>
      <PageHeader
        eyebrow="OPERATIONS / HARBOR CENTER"
        title="Dashboard"
        description="Monitor your parking workspace and role-specific tools at Harbor Center."
      />
      <div className="summary-grid">
        <Card className="summary-card">
          <span className="summary-icon"><Icon name="user" size={17} /></span>
          <span className="summary-label">Signed in as</span>
          <strong>{user.name}</strong>
          <small>{user.email}</small>
        </Card>
        <Card className="summary-card">
          <span className="summary-icon"><Icon name="parking" size={17} /></span>
          <span className="summary-label">Workspace</span>
          <strong>Harbor Center</strong>
          <small>San Francisco, CA</small>
        </Card>
        <Card className="summary-card">
          <span className="summary-icon"><Icon name="lock" size={17} /></span>
          <span className="summary-label">Access level</span>
          <strong>{user.role}</strong>
          <small>Role-based workspace</small>
        </Card>
      </div>
      <Card className="welcome-card">
        <div className="welcome-icon"><Icon name="grid" size={22} /></div>
        <div>
          <Badge><span className="status-dot" /> Workspace ready</Badge>
          <h2>Welcome to ParkFlow, {user.name.split(' ')[0]}</h2>
          <p>{roleCopy[user.role]} Use the navigation to explore the sections available to your role. Operational workflows will be added in Part 3.</p>
        </div>
      </Card>
    </>
  )
}

function PlaceholderPage({ title }) {
  return (
    <>
      <PageHeader title={title} description="This section is part of your ParkFlow workspace." />
      <Card className="placeholder-card">
        <span className="placeholder-icon"><Icon name="grid" size={23} /></span>
        <h2>{title}</h2>
        <p>This workspace section is prepared for Part 3. No parking operations are performed in this assessment stage.</p>
      </Card>
    </>
  )
}

function App() {
  const [user, setUser] = useState(() => getRememberedUser())
  const [activePage, setActivePage] = useState('Dashboard')
  const [menuOpen, setMenuOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)

  function handleLogin(nextUser, shouldRemember) {
    if (shouldRemember) rememberUser(nextUser)
    else forgetUser()
    setUser(nextUser)
    setActivePage('Dashboard')
  }

  function handleLogout() {
    forgetUser()
    setUser(null)
    setActivePage('Dashboard')
    setMenuOpen(false)
    setProfileOpen(false)
  }

  if (!user) return <LoginPage onLogin={handleLogin} />

  return (
    <div className="workspace">
      <Sidebar
        user={user}
        activePage={activePage}
        onNavigate={(page) => {
          setActivePage(page)
          setProfileOpen(false)
        }}
        onLogout={handleLogout}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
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
          {activePage === 'Dashboard' || activePage === 'Overview'
            ? <Dashboard user={user} />
            : <PlaceholderPage title={activePage} />}
        </main>
      </div>
    </div>
  )
}

export default App
