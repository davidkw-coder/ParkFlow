import { useEffect, useMemo, useState } from 'react'
import Icon from './Icon.jsx'
import { teamMembers } from '../data/mockData.js'
import { useParking } from '../context/parkingContext.js'
import './WorkspacePages.css'

const pageDescriptions = {
  Dashboard: 'Monitor availability, active sessions, and gate activity at this location.',
  'Parking spaces': 'Check availability by level, inspect individual spaces, and manage their status.',
  'Active sessions': 'Find parked vehicles and monitor their parking duration in real time.',
  'Process exit': 'Find an active session, confirm the fee, and release the space.',
  'Activity log': 'Review gate movements and parking space updates for this location.',
  Locations: 'Switch between parking facilities and compare live capacity across the organization.',
  Reports: 'Review parking activity and export session records across your facilities.',
  'Team & access': 'Review staff accounts and their access to ParkFlow operations.',
}

function PageHeader({ title, description, eyebrow, actions }) {
  return (
    <header className="page-header workspace-page-header">
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <div className="workspace-page-title-row">
        <div>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        {actions && <div className="workspace-page-actions">{actions}</div>}
      </div>
    </header>
  )
}

function Panel({ children, className = '' }) {
  return <section className={`card workspace-panel ${className}`}>{children}</section>
}

function PanelHeading({ title, description, action }) {
  return (
    <div className="workspace-panel-heading">
      <div><h2>{title}</h2>{description && <p>{description}</p>}</div>
      {action}
    </div>
  )
}

function MetricCard({ label, value, note, icon = 'parking' }) {
  return (
    <section className="card workspace-metric-card">
      <span className="summary-icon"><Icon name={icon} size={16} /></span>
      <span>{label}</span>
      <strong>{value}</strong>
      {note && <small>{note}</small>}
    </section>
  )
}

function SearchField({ value, onChange, placeholder, className = '' }) {
  return (
    <label className={`workspace-search ${className}`}>
      <Icon name="search" size={16} />
      <input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} />
    </label>
  )
}

function EmptyRows({ children, colSpan = 6 }) {
  return <tr><td className="empty-table-state" colSpan={colSpan}>{children}</td></tr>
}

function Pagination({ page, pageCount, resultCount, pageSize, onChange }) {
  const first = resultCount === 0 ? 0 : (page - 1) * pageSize + 1
  const last = Math.min(page * pageSize, resultCount)

  return (
    <div className="table-pagination">
      <span>Showing {first}–{last} of {resultCount} records</span>
      <div className="pagination-buttons">
        <button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => onChange(page - 1)}>
          <Icon name="chevronLeft" size={15} />
        </button>
        <span>{page} / {pageCount}</span>
        <button type="button" aria-label="Next page" disabled={page >= pageCount} onClick={() => onChange(page + 1)}>
          <Icon name="chevronRight" size={15} />
        </button>
      </div>
    </div>
  )
}

function useCurrentTime() {
  const [now, setNow] = useState(0)

  useEffect(() => {
    const update = () => setNow(Date.now())
    update()
    const interval = setInterval(update, 60_000)
    return () => clearInterval(interval)
  }, [])

  return now
}

function durationLabel(session, now = 0) {
  const minutes = session.status === 'COMPLETED'
    ? session.durationMinutes
    : now
      ? Math.max(1, Math.floor((now - session.entryTimestamp) / 60_000))
      : Math.max(1, session.minutesAgo ?? 1)
  const hours = Math.floor(minutes / 60)
  const remaining = minutes % 60
  return hours ? `${hours}h ${String(remaining).padStart(2, '0')}m` : `${remaining} min`
}

function dateLabel(date) {
  if (!date) return '—'
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(new Date(`${date}T12:00:00`))
}

function dateKey(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function eventIcon(type) {
  if (type === 'Vehicle exited') return 'exit'
  if (type === 'Space updated' || type === 'Space released') return 'parking'
  return 'arrow'
}

function eventTone(type) {
  if (type === 'Vehicle exited' || type === 'Space released') return 'event-tone-slate'
  if (type === 'Space updated') return 'event-tone-amber'
  return 'event-tone-teal'
}

function StatusBadge({ children, muted = false }) {
  return <span className={`status-badge ${muted ? 'status-badge-muted' : ''}`}><span />{children}</span>
}

function exportCsv(filename, rows, columns) {
  const escapeValue = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`
  const content = [
    columns.map((column) => escapeValue(column.label)).join(','),
    ...rows.map((row) => columns.map((column) => escapeValue(column.value(row))).join(',')),
  ].join('\r\n')
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function DashboardPage({ user, onNavigate, onProcessExit, onRegister }) {
  const { activeLocation, slots, activeSessions, activities, stats } = useParking()
  const now = useCurrentTime()
  const mapSlots = slots.filter((slot) => slot.level === 'Level 1' && slot.zone === 'Zone A')
  const recentSessions = [...activeSessions].sort((a, b) => b.entryTimestamp - a.entryTimestamp).slice(0, 3)
  const recentActivities = activities.slice(0, 5)

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={pageDescriptions.Dashboard}
        eyebrow={`OPERATIONS / ${activeLocation.name.toUpperCase()}`}
        actions={(
          <>
            <button type="button" className="button button-outline" onClick={() => onNavigate('Process exit')}>
              <Icon name="exit" size={15} /> Process exit
            </button>
            <button type="button" className="button" onClick={onRegister}>
              <Icon name="plus" size={15} /> Register vehicle
            </button>
          </>
        )}
      />
      <div className="workspace-metrics metrics-four">
        <MetricCard label="Total slots" value={stats.totalSlots} note="Facility capacity" icon="parking" />
        <MetricCard label="Available" value={stats.availableSlots} note="Ready to assign" icon="car" />
        <MetricCard label="Occupied" value={stats.occupiedSlots} note={`${stats.occupancyPercent}% of total slots`} icon="exit" />
        <MetricCard label="Active sessions" value={stats.activeSessions} note="Vehicles currently parked" icon="clock" />
      </div>

      <div className="dashboard-content-grid">
        <Panel className="live-map-panel">
          <PanelHeading
            title="Live parking map"
            description="Level 1 · Zone A"
            action={<button className="button button-outline compact-control" type="button" onClick={() => onNavigate('Parking spaces')}>View spaces <Icon name="arrow" size={13} /></button>}
          />
          <div className="parking-map-grid">
            {mapSlots.slice(0, 6).map((slot) => {
              const session = activeSessions.find((item) => item.slotId === slot.id)
              return (
                <button
                  type="button"
                  className={`map-slot ${slot.status === 'AVAILABLE' ? 'map-slot-open' : ''}`}
                  key={slot.id}
                  onClick={() => onNavigate('Parking spaces')}
                  aria-label={`${slot.label}, ${slot.status === 'AVAILABLE' ? 'available' : session?.licensePlate ?? 'occupied'}`}
                >
                  <strong>{slot.label}</strong>
                  <span>{session?.licensePlate ?? 'Available'}</span>
                </button>
              )
            })}
            <div className="map-aisle"><span /> <Icon name="arrow" size={13} /> ONE-WAY AISLE <span /></div>
            {mapSlots.slice(6, 12).map((slot) => {
              const session = activeSessions.find((item) => item.slotId === slot.id)
              return (
                <button
                  type="button"
                  className={`map-slot ${slot.status === 'AVAILABLE' ? 'map-slot-open' : ''}`}
                  key={slot.id}
                  onClick={() => onNavigate('Parking spaces')}
                  aria-label={`${slot.label}, ${slot.status === 'AVAILABLE' ? 'available' : session?.licensePlate ?? 'occupied'}`}
                >
                  <strong>{slot.label}</strong>
                  <span>{session?.licensePlate ?? 'Available'}</span>
                </button>
              )
            })}
          </div>
          <div className="map-legend"><span><i className="legend-open" /> Available</span><span><i /> Occupied</span></div>
          <div className="map-capacity">
            <div><span>ZONE A CAPACITY</span><strong>{mapSlots.filter((slot) => slot.status === 'OCCUPIED').length} occupied / {mapSlots.length} slots</strong></div>
            <div className="capacity-track"><span style={{ width: `${mapSlots.length ? mapSlots.filter((slot) => slot.status === 'OCCUPIED').length / mapSlots.length * 100 : 0}%` }} /></div>
          </div>
        </Panel>

        <Panel className="shift-activity-panel">
          <PanelHeading
            title="Shift activity"
            description="Latest gate events"
            action={<StatusBadge>Live</StatusBadge>}
          />
          <div className="activity-preview-list">
            {recentActivities.map((activity) => (
              <div className="activity-preview-row" key={activity.id}>
                <span className={`activity-event-icon ${eventTone(activity.type)}`}><Icon name={eventIcon(activity.type)} size={14} /></span>
                <span className="activity-preview-copy"><strong>{activity.type}</strong><small>{activity.licensePlate || `${activity.slotLabel} · ${activity.level}`}</small></span>
                <time>{activity.time}</time>
              </div>
            ))}
          </div>
          <button type="button" className="text-link activity-panel-link" onClick={() => onNavigate('Activity log')}>View activity log <Icon name="arrow" size={13} /></button>
        </Panel>
      </div>

      <Panel className="dashboard-sessions-panel">
        <PanelHeading
          title="Currently parked vehicles"
          description="Most recent vehicles currently parked"
          action={<button type="button" className="button button-outline compact-control" onClick={() => onNavigate('Active sessions')}>View all sessions <Icon name="arrow" size={13} /></button>}
        />
        <div className="table-scroll">
          <table className="workspace-table dashboard-table">
            <thead><tr><th>License plate</th><th>Vehicle</th><th>Space</th><th>Entry time</th><th>Duration</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              {recentSessions.map((session) => (
                <tr key={session.id}>
                  <td className="strong-cell">{session.licensePlate}</td>
                  <td>{session.makeModel}</td>
                  <td>{session.slotLabel}</td>
                  <td>{session.entryTime}</td>
                  <td>{durationLabel(session, now)}</td>
                  <td><StatusBadge>Active</StatusBadge></td>
                  <td><button type="button" className="table-action" onClick={() => onProcessExit(session)}>Process exit <Icon name="arrow" size={13} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <p className="dashboard-greeting">Shift operated by {user.name} · {activeLocation.city}</p>
    </>
  )
}

export function ParkingSpacesPage({ onProcessExit, onRegister }) {
  const { activeLocation, slots, activeSessions, stats } = useParking()
  const [level, setLevel] = useState('Level 1')
  const [zone, setZone] = useState('Zone A')
  const [statusFilter, setStatusFilter] = useState('All')
  const [vehicleType, setVehicleType] = useState('All vehicle types')
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [manageMode, setManageMode] = useState(false)
  const [manageNotice, setManageNotice] = useState('')
  const levelDef = activeLocation.levels.find((item) => item.level === level) ?? activeLocation.levels[0]
  const zones = levelDef.zones

  const visibleSlots = useMemo(() => {
    const activeBySlot = new Map(activeSessions.map((session) => [session.slotId, session]))
    return slots.filter((slot) => {
      if (slot.level !== level || slot.zone !== zone) return false
      if (statusFilter === 'Available' && slot.status !== 'AVAILABLE') return false
      if (statusFilter === 'Occupied' && slot.status !== 'OCCUPIED') return false
      const session = activeBySlot.get(slot.id)
      if (vehicleType !== 'All vehicle types' && session?.vehicleType !== vehicleType) return false
      const query = search.trim().toLowerCase()
      return !query || slot.label.toLowerCase().includes(query) || session?.licensePlate.toLowerCase().includes(query)
    })
  }, [activeSessions, level, search, slots, statusFilter, vehicleType, zone])
  const selectedSlot = slots.find((slot) => slot.id === selectedId) ?? visibleSlots[0] ?? slots.find((slot) => slot.level === level && slot.zone === zone)
  const selectedSession = selectedSlot ? activeSessions.find((session) => session.slotId === selectedSlot.id) : null
  const types = [...new Set(activeSessions.map((session) => session.vehicleType))].sort()
  const statusOptions = ['All', 'Available', 'Occupied']

  function chooseLevel(nextLevel) {
    setLevel(nextLevel)
    const nextDefinition = activeLocation.levels.find((item) => item.level === nextLevel)
    setZone(nextDefinition?.zones[0]?.name ?? 'Zone A')
  }

  function toggleManageMode() {
    setManageMode((current) => !current)
    setManageNotice('Select a space to inspect its current session. Occupied spaces are released from Process exit.')
  }

  return (
    <>
      <PageHeader
        title="Parking spaces"
        description={pageDescriptions['Parking spaces']}
        eyebrow={`OPERATIONS / ${activeLocation.name.toUpperCase()}`}
        actions={(
          <>
            <button type="button" className="button button-outline" onClick={toggleManageMode}><Icon name="parking" size={15} />{manageMode ? 'Done' : 'Manage space'}</button>
            <button type="button" className="button" onClick={onRegister}><Icon name="plus" size={15} /> Register vehicle</button>
          </>
        )}
      />
      <div className="workspace-metrics metrics-three">
        <MetricCard label="Total slots" value={stats.totalSlots} icon="parking" />
        <MetricCard label="Occupied" value={stats.occupiedSlots} icon="car" />
        <MetricCard label="Available" value={stats.availableSlots} icon="activity" />
      </div>
      <div className="space-tools">
        <div className="level-tabs" role="tablist" aria-label="Parking levels">
          {activeLocation.levels.map((item) => (
            <button type="button" role="tab" aria-selected={level === item.level} className={level === item.level ? 'is-selected' : ''} key={item.level} onClick={() => chooseLevel(item.level)}>{item.level}</button>
          ))}
        </div>
        <div className="status-filter-tabs" role="group" aria-label="Filter spaces by availability">
          {statusOptions.map((option) => <button type="button" className={statusFilter === option ? 'is-selected' : ''} key={option} onClick={() => setStatusFilter(option)}>{option}</button>)}
        </div>
        <label className="select-control"><span className="sr-only">Zone</span><select value={zone} onChange={(event) => setZone(event.target.value)}>{zones.map((item) => <option key={item.code}>{item.name}</option>)}</select></label>
        <SearchField value={search} onChange={(value) => { setSearch(value); setSelectedId('') }} placeholder="Search by slot or plate" />
        <label className="select-control"><span className="sr-only">Vehicle type</span><select value={vehicleType} onChange={(event) => setVehicleType(event.target.value)}><option>All vehicle types</option>{types.map((type) => <option key={type}>{type}</option>)}</select></label>
      </div>
      <div className="parking-space-layout">
        <Panel className="space-map-panel">
          <PanelHeading title={`${level} · ${zone}`} description="Select a slot to see its vehicle and session details." action={<StatusBadge>Live map</StatusBadge>} />
          {manageNotice && manageMode && <div className="inline-notice"><Icon name="activity" size={15} />{manageNotice}</div>}
          <div className="space-slot-grid">
            {visibleSlots.map((slot, index) => {
              const session = activeSessions.find((item) => item.slotId === slot.id)
              return (
                <button
                  type="button"
                  className={`space-slot ${slot.status === 'AVAILABLE' ? 'space-slot-open' : ''} ${selectedSlot?.id === slot.id ? 'space-slot-selected' : ''} ${index === 6 ? 'aisle-break' : ''}`}
                  key={slot.id}
                  onClick={() => { setSelectedId(slot.id); setManageNotice('') }}
                >
                  <strong>{slot.label}</strong>
                  <span>{session?.licensePlate ?? 'Available'}</span>
                </button>
              )
            })}
            {visibleSlots.length === 0 && <p className="no-results">No parking spaces match these filters.</p>}
          </div>
          <div className="map-legend"><span><i className="legend-open" /> Available</span><span><i /> Occupied</span></div>
          <div className="map-capacity">
            <div><span>{zone.toUpperCase()} CAPACITY</span><strong>{slots.filter((slot) => slot.level === level && slot.zone === zone && slot.status === 'OCCUPIED').length} occupied / {slots.filter((slot) => slot.level === level && slot.zone === zone).length} slots</strong></div>
            <div className="capacity-track"><span style={{ width: `${slots.filter((slot) => slot.level === level && slot.zone === zone).length ? slots.filter((slot) => slot.level === level && slot.zone === zone && slot.status === 'OCCUPIED').length / slots.filter((slot) => slot.level === level && slot.zone === zone).length * 100 : 0}%` }} /></div>
          </div>
          <p className="map-footnote"><Icon name="activity" size={14} /> Showing {visibleSlots.length} of {slots.filter((slot) => slot.level === level && slot.zone === zone).length} spaces in this zone. The map updates as vehicles enter and exit.</p>
        </Panel>
        <Panel className="selected-space-panel">
          <p className="eyebrow">SELECTED SPACE</p>
          {selectedSlot ? (
            <>
              <div className="selected-space-title"><h2>{selectedSlot.label}</h2><StatusBadge muted={selectedSlot.status === 'AVAILABLE'}>{selectedSlot.status === 'AVAILABLE' ? 'Available' : 'Occupied'}</StatusBadge></div>
              <p className="selected-space-subtitle">{selectedSlot.level} · {selectedSlot.zone} · Standard</p>
              <div className="selected-space-details">
                {selectedSession
                  ? <>
                    <strong>Current session</strong>
                    <div><span>License plate</span><b>{selectedSession.licensePlate}</b></div>
                    <div><span>Vehicle</span><b>{selectedSession.makeModel}</b></div>
                    <div><span>Entry time</span><b>{selectedSession.entryTime}</b></div>
                    <div><span>Session ID</span><b>{selectedSession.ticketNumber}</b></div>
                    <button type="button" className="button" onClick={() => onProcessExit(selectedSession)}><Icon name="exit" size={15} /> Process exit</button>
                  </>
                  : <div className="available-space-copy"><Icon name="check" size={18} /><span>This space is ready for a new vehicle.</span><button type="button" className="button button-outline" onClick={onRegister}>Register vehicle</button></div>}
              </div>
            </>
          ) : <p className="no-results">Select a space to see its details.</p>}
        </Panel>
      </div>
    </>
  )
}

export function ActiveSessionsPage({ onProcessExit, onRegister }) {
  const { activeLocation, activeSessions, sessions, activities } = useParking()
  const now = useCurrentTime()
  const [search, setSearch] = useState('')
  const [level, setLevel] = useState('All levels')
  const [vehicleType, setVehicleType] = useState('All vehicle types')
  const [page, setPage] = useState(1)
  const pageSize = 8
  const types = [...new Set(activeSessions.map((session) => session.vehicleType))].sort()
  const filtered = useMemo(() => activeSessions.filter((session) => {
    if (level !== 'All levels' && session.level !== level) return false
    if (vehicleType !== 'All vehicle types' && session.vehicleType !== vehicleType) return false
    const query = search.trim().toLowerCase()
    return !query || [session.licensePlate, session.ticketNumber, session.slotLabel, session.makeModel].some((value) => value.toLowerCase().includes(query))
  }).sort((a, b) => b.entryTimestamp - a.entryTimestamp), [activeSessions, level, search, vehicleType])
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const rows = filtered.slice((Math.min(page, pageCount) - 1) * pageSize, Math.min(page, pageCount) * pageSize)
  const completed = sessions.filter((session) => session.status === 'COMPLETED')
  const averageStay = completed.length
    ? `${Math.floor(completed.reduce((total, session) => total + session.durationMinutes, 0) / completed.length / 60)}h ${Math.round(completed.reduce((total, session) => total + session.durationMinutes, 0) / completed.length % 60)}m`
    : '—'
  const today = dateKey(new Date(activities[0]?.timestamp ?? 0))
  const entriesThisShift = activities.filter((activity) => (
    activity.type === 'Vehicle entered'
    && activity.date === today
  )).length

  return (
    <>
      <PageHeader
        title="Active sessions"
        description={pageDescriptions['Active sessions']}
        eyebrow={`OPERATIONS / ${activeLocation.name.toUpperCase()}`}
        actions={(
          <>
            <button type="button" className="button button-outline" onClick={() => onProcessExit(null)}><Icon name="exit" size={15} /> Process exit</button>
            <button type="button" className="button" onClick={onRegister}><Icon name="plus" size={15} /> Register vehicle</button>
          </>
        )}
      />
      <div className="workspace-metrics metrics-three">
        <MetricCard label="Active now" value={activeSessions.length} note="Across all levels" icon="parking" />
        <MetricCard label="Average stay" value={averageStay} note="Completed sessions" icon="clock" />
        <MetricCard label="Entries this shift" value={entriesThisShift} note="Today · current location" icon="arrow" />
      </div>
      <Panel className="data-table-panel">
        <PanelHeading title="Current sessions" description="Vehicle, space, and timing details for every active parking session." />
        <div className="table-tools">
          <SearchField value={search} onChange={(value) => { setSearch(value); setPage(1) }} placeholder="Search plate, vehicle, or session ID" />
          <div className="table-filters">
            <label className="select-control"><span className="sr-only">Filter by level</span><select value={level} onChange={(event) => { setLevel(event.target.value); setPage(1) }}><option>All levels</option>{activeLocation.levels.map((item) => <option key={item.level}>{item.level}</option>)}</select></label>
            <label className="select-control"><span className="sr-only">Filter by vehicle type</span><select value={vehicleType} onChange={(event) => { setVehicleType(event.target.value); setPage(1) }}><option>All vehicle types</option>{types.map((type) => <option key={type}>{type}</option>)}</select></label>
          </div>
        </div>
        <div className="table-scroll desktop-sessions-table">
          <table className="workspace-table active-sessions-table">
            <thead><tr><th>Entry photo</th><th>Ticket no.</th><th>Plate number</th><th>Vehicle type</th><th>Slot</th><th>Entry time</th><th>Duration</th><th>Action</th></tr></thead>
            <tbody>
              {rows.map((session) => (
                <tr key={session.id}>
                  <td><span className="vehicle-thumb">{session.vehiclePhoto ? <img src={session.vehiclePhoto} alt={`${session.makeModel} entry`} /> : <Icon name="car" size={19} />}</span></td>
                  <td>{session.ticketNumber}</td>
                  <td className="strong-cell">{session.licensePlate}</td>
                  <td><strong className="vehicle-type-name">{session.vehicleType}</strong><small className="table-subtext">{session.makeModel}</small></td>
                  <td>{session.slotLabel}</td>
                  <td>{session.entryTime}</td>
                  <td>{durationLabel(session, now)}</td>
                  <td><button type="button" className="table-action" onClick={() => onProcessExit(session)}>Process exit <Icon name="arrow" size={13} /></button></td>
                </tr>
              ))}
              {rows.length === 0 && <EmptyRows colSpan={8}>No active sessions match your search.</EmptyRows>}
            </tbody>
          </table>
        </div>
        <div className="mobile-session-cards">
          {rows.map((session) => (
            <article className="mobile-session-card" key={session.id}>
              <div className="mobile-session-card-heading">
                <span className="vehicle-thumb">{session.vehiclePhoto ? <img src={session.vehiclePhoto} alt={`${session.makeModel} entry`} /> : <Icon name="car" size={19} />}</span>
                <div><h3>{session.licensePlate}</h3><p>{session.makeModel} · {session.vehicleType}</p><small>Ticket {session.ticketNumber} · Slot {session.slotLabel}</small></div>
              </div>
              <div className="mobile-session-meta"><span>Entry time<strong>{session.entryTime}</strong></span><span>Duration<strong>{durationLabel(session, now)}</strong></span></div>
              <button type="button" className="button button-outline" onClick={() => onProcessExit(session)}><Icon name="exit" size={14} /> Process exit</button>
            </article>
          ))}
          {rows.length === 0 && <p className="no-results">No active sessions match your search.</p>}
        </div>
        <Pagination page={Math.min(page, pageCount)} pageCount={pageCount} resultCount={filtered.length} pageSize={pageSize} onChange={setPage} />
      </Panel>
    </>
  )
}

function money(amount) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount)
}

export function ProcessExitPage({ initialSession, onNavigate }) {
  const { activeLocation, activeSessions, completeExit } = useParking()
  const now = useCurrentTime()
  const initialQuery = initialSession?.licensePlate
    ?? activeSessions.find((session) => session.licensePlate === '7VKR 608')?.licensePlate
    ?? activeSessions[0]?.licensePlate
    ?? ''
  const [query, setQuery] = useState(initialQuery)
  const [matchedId, setMatchedId] = useState(initialSession?.id ?? (initialQuery ? activeSessions.find((session) => session.licensePlate === initialQuery)?.id : ''))
  const [paymentMethod, setPaymentMethod] = useState('Card terminal')
  const [receipt, setReceipt] = useState('Print at exit gate')
  const [message, setMessage] = useState('')
  const [processedSession, setProcessedSession] = useState(null)
  const activeMatch = activeSessions.find((session) => session.id === matchedId)
  const session = activeMatch
  const durationMinutes = session
    ? now
      ? Math.max(1, Math.floor((now - session.entryTimestamp) / 60_000))
      : Math.max(1, session.minutesAgo ?? 1)
    : 0
  const fee = durationMinutes ? Math.ceil(durationMinutes / 60) * 4 : 0

  function findSession(event) {
    event.preventDefault()
    const normalized = query.trim().replace(/[\s-]+/g, '').toUpperCase()
    const found = activeSessions.find((item) => (
      item.ticketNumber.replace(/[\s-]+/g, '').toUpperCase() === normalized
      || item.licensePlate.replace(/[\s-]+/g, '').toUpperCase() === normalized
    ))
    setMatchedId(found?.id ?? '')
    setMessage(found ? '' : 'No active session matches that plate or ticket number.')
    setProcessedSession(null)
  }

  function confirmExit() {
    if (!session) return
    const result = completeExit(session.id, paymentMethod, receipt)
    if (result.error) {
      setMessage('This session is no longer active. Search again to refresh the result.')
      setMatchedId('')
      return
    }
    setProcessedSession(result.session)
    setMatchedId('')
    setMessage('')
  }

  return (
    <>
      <PageHeader
        title="Process exit"
        description={pageDescriptions['Process exit']}
        eyebrow={`OPERATIONS / ${activeLocation.name.toUpperCase()}`}
        actions={<button type="button" className="button button-outline" onClick={() => onNavigate('Dashboard')}><Icon name="chevronLeft" size={15} /> Back to overview</button>}
      />
      {processedSession ? (
        <Panel className="exit-success-card">
          <span className="success-check"><Icon name="check" size={19} /></span>
          <p className="eyebrow">EXIT CONFIRMED</p>
          <h2>Vehicle checked out</h2>
          <p>{processedSession.licensePlate} has exited. Space {processedSession.slotLabel} is available again.</p>
          <dl className="ticket-details">
            <div><dt>Ticket number</dt><dd>{processedSession.ticketNumber}</dd></div>
            <div><dt>Parking duration</dt><dd>{durationLabel(processedSession)}</dd></div>
            <div><dt>Amount collected</dt><dd>{money(processedSession.fee)}</dd></div>
            <div><dt>Payment method</dt><dd>{processedSession.paymentMethod}</dd></div>
            <div><dt>Receipt</dt><dd>{processedSession.receiptOption}</dd></div>
          </dl>
          <div className="success-actions">
            <button type="button" className="button button-outline" onClick={() => onNavigate('Active sessions')}>View active sessions</button>
            <button type="button" className="button" onClick={() => { setProcessedSession(null); setQuery(''); setMessage('') }}>Process another exit</button>
          </div>
        </Panel>
      ) : (
        <div className="exit-layout">
          <div className="exit-main-column">
            <Panel>
              <div className="find-session-heading"><span className="entry-section-icon"><Icon name="search" size={17} /></span><div><h2>Find vehicle</h2><p>Search by license plate or session ID.</p></div></div>
              <form className="find-session-form" onSubmit={findSession}>
                <label htmlFor="exit-search">License plate or session ID</label>
                <div><input id="exit-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="e.g. 7VKR 608 or PF-1042" /><button className="button" type="submit">Find session</button></div>
                {message && <span className="field-error" role="alert">{message}</span>}
              </form>
            </Panel>

            {session && (
              <Panel>
                <div className="matched-session-heading"><div className="find-session-heading"><span className="entry-section-icon"><Icon name="car" size={17} /></span><div><h2>Matched session</h2><p>Ticket {session.ticketNumber} · {activeLocation.name}</p></div></div><StatusBadge>Active</StatusBadge></div>
                <div className="matched-session-details">
                  <div><span>License plate</span><strong>{session.licensePlate}</strong></div>
                  <div><span>Vehicle</span><strong>{session.makeModel}</strong></div>
                  <div><span>Parking space</span><strong>{session.slotLabel} · {session.level}</strong></div>
                  <div><span>Entry time</span><strong>{session.entryTime}</strong></div>
                </div>
                {session.vehiclePhoto && <div className="exit-entry-photo"><img src={session.vehiclePhoto} alt={`${session.makeModel} entry`} /><span><strong>Entry photo</strong><small>Ticket {session.ticketNumber} · captured at entry</small></span></div>}
              </Panel>
            )}

            <Panel>
              <div className="find-session-heading"><span className="entry-section-icon"><Icon name="ticket" size={17} /></span><div><h2>Payment</h2><p>Choose how the parking fee was collected.</p></div></div>
              <div className="payment-fields">
                <label>Payment method<select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}><option>Card terminal</option><option>Cash</option><option>Mobile wallet</option></select></label>
                <label>Receipt<select value={receipt} onChange={(event) => setReceipt(event.target.value)}><option>Print at exit gate</option><option>Email receipt</option><option>No receipt</option></select></label>
              </div>
            </Panel>
            <div className="exit-actions">
              <button type="button" className="button button-outline" onClick={() => onNavigate('Dashboard')}>Cancel</button>
              <button type="button" className="button" disabled={!session} onClick={confirmExit}><Icon name="exit" size={15} /> Confirm exit</button>
            </div>
          </div>
          <aside className="exit-summary-column">
            <Panel className="exit-summary-panel">
              <p className="eyebrow">EXIT SUMMARY</p>
              <h2>Parking charges</h2>
              <div className="charge-row"><span>Entry time</span><strong>{session?.entryTime ?? '—'}</strong></div>
              <div className="charge-row"><span>Exit time</span><strong>{session ? new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(new Date(now || session.entryTimestamp)) : '—'}</strong></div>
              <div className="charge-row"><span>Parked duration</span><strong>{session ? durationLabel(session, now) : '—'}</strong></div>
              <div className="charge-row"><span>Rate · first hour</span><strong>{money(session ? 4 : 0)}</strong></div>
              <div className="charge-row"><span>Discount</span><strong>$0.00</strong></div>
              <div className="charge-total"><span>Total due</span><strong>{money(fee)}</strong></div>
            </Panel>
            <div className="inline-notice"><Icon name="activity" size={15} /><span>Confirming exit closes the session and makes the space available immediately.</span></div>
          </aside>
        </div>
      )}
    </>
  )
}

export function ActivityLogPage() {
  const { activeLocation, activities } = useParking()
  const [search, setSearch] = useState('')
  const [eventType, setEventType] = useState('All event types')
  const [period, setPeriod] = useState('Today')
  const [page, setPage] = useState(1)
  const pageSize = 8
  const today = dateKey(new Date(activities[0]?.timestamp ?? 0))
  const todayEvents = activities.filter((activity) => activity.date === today)
  const filtered = useMemo(() => activities.filter((activity) => {
    if (eventType !== 'All event types' && activity.type !== eventType) return false
    if (period === 'Today' && activity.date !== today) return false
    const referenceTimestamp = activities[0]?.timestamp ?? activity.timestamp
    if (period === 'Last 7 days' && referenceTimestamp - activity.timestamp > 7 * 24 * 60 * 60 * 1000) return false
    const query = search.trim().toLowerCase()
    return !query || [activity.type, activity.licensePlate, activity.slotLabel, activity.attendant, activity.ticketNumber].some((value) => value.toLowerCase().includes(query))
  }), [activities, eventType, period, search, today])
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const rows = filtered.slice((Math.min(page, pageCount) - 1) * pageSize, Math.min(page, pageCount) * pageSize)
  const columns = [
    { label: 'Event', value: (row) => row.type },
    { label: 'License plate / space', value: (row) => row.licensePlate || `${row.slotLabel} · ${row.level}` },
    { label: 'Location', value: (row) => row.locationName },
    { label: 'Source', value: (row) => row.source },
    { label: 'Attendant', value: (row) => row.attendant },
    { label: 'Date', value: (row) => row.date },
    { label: 'Time', value: (row) => row.time },
  ]

  function handleExport() {
    exportCsv('parkflow-activity-log.csv', filtered, columns)
  }

  return (
    <>
      <PageHeader
        title="Activity log"
        description={pageDescriptions['Activity log']}
        eyebrow={`MANAGEMENT / ${activeLocation.name.toUpperCase()}`}
        actions={<button type="button" className="button button-outline" onClick={handleExport}><Icon name="download" size={15} /> Export CSV</button>}
      />
      <div className="workspace-metrics metrics-three">
        <MetricCard label="Vehicle entries" value={todayEvents.filter((item) => item.type === 'Vehicle entered').length} note="Today · current location" icon="arrow" />
        <MetricCard label="Vehicle exits" value={todayEvents.filter((item) => item.type === 'Vehicle exited').length} note="Today · current location" icon="exit" />
        <MetricCard label="Space updates" value={todayEvents.filter((item) => item.type.includes('Space')).length} note="Today · current location" icon="parking" />
      </div>
      <Panel className="data-table-panel">
        <PanelHeading title="Recent activity" description={`${new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(new Date())} · local time`} />
        <div className="table-tools">
          <SearchField value={search} onChange={(value) => { setSearch(value); setPage(1) }} placeholder="Search plate, space, or attendant" />
          <div className="table-filters">
            <label className="select-control"><span className="sr-only">Filter event type</span><select value={eventType} onChange={(event) => { setEventType(event.target.value); setPage(1) }}><option>All event types</option><option>Vehicle entered</option><option>Vehicle exited</option><option>Space updated</option><option>Space released</option></select></label>
            <label className="select-control"><span className="sr-only">Filter time period</span><select value={period} onChange={(event) => { setPeriod(event.target.value); setPage(1) }}><option>Today</option><option>Last 7 days</option><option>All time</option></select></label>
          </div>
        </div>
        <div className="table-scroll">
          <table className="workspace-table activity-table">
            <thead><tr><th>Event</th><th>License plate / space</th><th>Source</th><th>Attendant</th><th>Time</th></tr></thead>
            <tbody>
              {rows.map((activity) => (
                <tr key={activity.id}>
                  <td><span className="event-cell"><span className={`activity-event-icon ${eventTone(activity.type)}`}><Icon name={eventIcon(activity.type)} size={14} /></span><strong>{activity.type}</strong></span></td>
                  <td>{activity.licensePlate || `${activity.slotLabel} · ${activity.level}`}</td>
                  <td>{activity.source}</td>
                  <td>{activity.attendant}</td>
                  <td>{activity.time}</td>
                </tr>
              ))}
              {rows.length === 0 && <EmptyRows colSpan={5}>No activity matches these filters.</EmptyRows>}
            </tbody>
          </table>
        </div>
        <Pagination page={Math.min(page, pageCount)} pageCount={pageCount} resultCount={filtered.length} pageSize={pageSize} onChange={setPage} />
      </Panel>
    </>
  )
}

export function LocationsPage({ onSwitchLocation }) {
  const { activeLocation, locations, networkStats } = useParking()
  const [search, setSearch] = useState('')
  const [facilityType, setFacilityType] = useState('All facility types')
  const [notice, setNotice] = useState('')
  const [operatorOpen, setOperatorOpen] = useState(false)
  const types = [...new Set(locations.map((location) => location.type))]
  const filtered = locations.filter((location) => (
    (facilityType === 'All facility types' || location.type === facilityType)
    && (!search.trim() || `${location.name} ${location.address} ${location.city}`.toLowerCase().includes(search.trim().toLowerCase()))
  ))

  return (
    <>
      <PageHeader
        title="Locations"
        description={pageDescriptions.Locations}
        eyebrow="MANAGEMENT / ORGANIZATION"
        actions={<button type="button" className="button" onClick={() => setNotice('Adding a new facility is not enabled in this demo workspace.')}><Icon name="plus" size={15} /> Add location</button>}
      />
      <Panel className="operator-card">
        <span className="location-icon"><Icon name="building" size={20} /></span>
        <div><p className="eyebrow">OPERATOR WORKSPACE</p><h2>Bayline Parking Group</h2><p>San Francisco Bay Area · {locations.length} facilities</p></div>
        <div className="operator-action-wrap">
          <button type="button" className="button button-outline" onClick={() => setOperatorOpen((open) => !open)}><Icon name="chevron" size={14} /> Switch operator</button>
          {operatorOpen && <div className="operator-popover"><strong>Bayline Parking Group</strong><span>Current operator · {locations.length} facilities</span></div>}
        </div>
      </Panel>
      {notice && <div className="inline-notice location-notice" role="status">{notice}<button type="button" aria-label="Dismiss message" onClick={() => setNotice('')}><Icon name="x" size={14} /></button></div>}
      <div className="workspace-metrics metrics-three location-metrics">
        <MetricCard label="Total spaces" value={networkStats.totalSlots} note="Network capacity" icon="parking" />
        <MetricCard label="Occupied spaces" value={networkStats.occupiedSlots} note={`${networkStats.occupancyPercent}% of network capacity`} icon="clock" />
        <MetricCard label="Available now" value={networkStats.availableSlots} note={`Across all ${locations.length} facilities`} icon="map" />
      </div>
      <div className="directory-heading">
        <div><h2>Facility directory</h2><p>{filtered.length} active locations</p></div>
        <SearchField value={search} onChange={setSearch} placeholder="Search locations" />
        <label className="select-control"><span className="sr-only">Facility type</span><select value={facilityType} onChange={(event) => setFacilityType(event.target.value)}><option>All facility types</option>{types.map((type) => <option key={type}>{type}</option>)}</select></label>
      </div>
      <div className="location-card-grid">
        {filtered.map((location) => {
          const occupancy = location.total ? Math.round((location.occupied / location.total) * 100) : 0
          const current = location.id === activeLocation.id
          return (
            <Panel className="location-card" key={location.id}>
              <div className="location-card-top"><span className="location-icon"><Icon name="building" size={18} /></span><StatusBadge muted={!current}>{current ? 'Current location' : 'Operational'}</StatusBadge></div>
              <h3>{location.name}</h3>
              <p className="location-type">{location.type}</p>
              <p className="location-address"><Icon name="map" size={13} /> {location.address}</p>
              <div className="location-occupancy"><div><span>Occupancy</span><strong>{occupancy}%</strong></div><div className="capacity-track"><span style={{ width: `${occupancy}%` }} /></div></div>
              <div className="location-stat-row"><div><strong>{location.total}</strong><span>Capacity</span></div><div><strong>{location.occupied}</strong><span>Occupied</span></div><div><strong>{location.available}</strong><span>Available</span></div></div>
              <button type="button" className={`button ${current ? '' : 'button-outline'}`} onClick={() => onSwitchLocation(location.id)}><Icon name="arrow" size={14} />{current ? 'Open overview' : 'Switch to location'}</button>
            </Panel>
          )
        })}
        {filtered.length === 0 && <Panel className="no-results">No locations match your search.</Panel>}
      </div>
    </>
  )
}

export function ReportsPage() {
  const { networkStats, allSessions, locations } = useParking()
  const [search, setSearch] = useState('')
  const [locationFilter, setLocationFilter] = useState('All locations')
  const [statusFilter, setStatusFilter] = useState('All statuses')
  const [period, setPeriod] = useState('Last 30 days')
  const [page, setPage] = useState(1)
  const pageSize = 10
  const locationNameById = useMemo(() => new Map(locations.map((location) => [location.id, location.name])), [locations])
  const referenceTimestamp = allSessions.reduce((latest, session) => (
    Math.max(latest, session.exitTimestamp ?? session.entryTimestamp)
  ), 0)
  const today = dateKey(new Date(referenceTimestamp))
  const filtered = useMemo(() => allSessions.filter((session) => {
    if (locationFilter !== 'All locations' && locationNameById.get(session.locationId) !== locationFilter) return false
    if (statusFilter !== 'All statuses' && session.status !== (statusFilter === 'Active' ? 'ACTIVE' : 'COMPLETED')) return false
    if (period !== 'All time') {
      const dayCount = period === 'Today' ? 1 : period === 'Last 7 days' ? 7 : 30
      const sessionDate = session.status === 'COMPLETED' ? session.exitDate : session.entryDate
      if (period === 'Today' && sessionDate !== today) return false
      if (period !== 'Today') {
        const age = Math.floor((referenceTimestamp - new Date(`${sessionDate}T23:59:59`).getTime()) / (24 * 60 * 60 * 1000))
        if (age >= dayCount) return false
      }
    }
    const query = search.trim().toLowerCase()
    return !query || [session.licensePlate, session.ticketNumber, session.slotLabel, session.makeModel].some((value) => value.toLowerCase().includes(query))
  }).sort((a, b) => b.entryTimestamp - a.entryTimestamp), [allSessions, locationFilter, locationNameById, period, today, referenceTimestamp, search, statusFilter])
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const rows = filtered.slice((Math.min(page, pageCount) - 1) * pageSize, Math.min(page, pageCount) * pageSize)
  const columns = [
    { label: 'Ticket', value: (row) => row.ticketNumber },
    { label: 'Plate', value: (row) => row.licensePlate },
    { label: 'Vehicle', value: (row) => `${row.makeModel} (${row.vehicleType})` },
    { label: 'Location', value: (row) => locationNameById.get(row.locationId) },
    { label: 'Space', value: (row) => row.slotLabel },
    { label: 'Entry date', value: (row) => row.entryDate },
    { label: 'Exit date', value: (row) => row.exitDate ?? '' },
    { label: 'Status', value: (row) => row.status },
    { label: 'Fee', value: (row) => row.fee ? money(row.fee) : '' },
  ]

  return (
    <>
      <PageHeader
        title="Reports"
        description={pageDescriptions.Reports}
        eyebrow="MANAGEMENT / ORGANIZATION"
        actions={<button type="button" className="button button-outline" onClick={() => exportCsv('parkflow-session-report.csv', filtered, columns)}><Icon name="download" size={15} /> Export CSV</button>}
      />
      <div className="workspace-metrics metrics-four">
        <MetricCard label="Total sessions" value={networkStats.totalSessions} note="Active and completed" icon="ticket" />
        <MetricCard label="Active sessions" value={networkStats.activeSessions} note="Vehicles currently parked" icon="clock" />
        <MetricCard label="Available spaces" value={networkStats.availableSlots} note="Across all locations" icon="parking" />
        <MetricCard label="Occupancy" value={`${networkStats.occupancyPercent}%`} note={`${networkStats.occupiedSlots} spaces occupied`} icon="activity" />
      </div>
      <Panel className="data-table-panel">
        <PanelHeading title="Parking session report" description="Filter and export entry and exit records across locations." />
        <div className="table-tools report-tools">
          <SearchField value={search} onChange={(value) => { setSearch(value); setPage(1) }} placeholder="Search plate, ticket, or space" />
          <div className="table-filters">
            <label className="select-control"><span className="sr-only">Filter by location</span><select value={locationFilter} onChange={(event) => { setLocationFilter(event.target.value); setPage(1) }}><option>All locations</option>{locations.map((location) => <option key={location.id}>{location.name}</option>)}</select></label>
            <label className="select-control"><span className="sr-only">Filter by status</span><select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1) }}><option>All statuses</option><option>Active</option><option>Completed</option></select></label>
            <label className="select-control"><span className="sr-only">Filter by date</span><select value={period} onChange={(event) => { setPeriod(event.target.value); setPage(1) }}><option>Today</option><option>Last 7 days</option><option>Last 30 days</option><option>All time</option></select></label>
          </div>
        </div>
        <div className="table-scroll">
          <table className="workspace-table report-table">
            <thead><tr><th>Ticket</th><th>Plate</th><th>Vehicle</th><th>Location</th><th>Space</th><th>Entry</th><th>Exit</th><th>Status</th><th>Fee</th></tr></thead>
            <tbody>
              {rows.map((session) => (
                <tr key={session.id}>
                  <td>{session.ticketNumber}</td>
                  <td className="strong-cell">{session.licensePlate}</td>
                  <td>{session.makeModel}</td>
                  <td>{locationNameById.get(session.locationId)}</td>
                  <td>{session.slotLabel}</td>
                  <td>{dateLabel(session.entryDate)}</td>
                  <td>{dateLabel(session.exitDate)}</td>
                  <td><StatusBadge muted={session.status === 'COMPLETED'}>{session.status === 'ACTIVE' ? 'Active' : 'Completed'}</StatusBadge></td>
                  <td>{session.fee ? money(session.fee) : '—'}</td>
                </tr>
              ))}
              {rows.length === 0 && <EmptyRows colSpan={9}>No sessions match these report filters.</EmptyRows>}
            </tbody>
          </table>
        </div>
        <Pagination page={Math.min(page, pageCount)} pageCount={pageCount} resultCount={filtered.length} pageSize={pageSize} onChange={setPage} />
      </Panel>
    </>
  )
}

export function TeamAccessPage() {
  const [search, setSearch] = useState('')
  const filtered = teamMembers.filter((member) => `${member.name} ${member.email} ${member.role}`.toLowerCase().includes(search.trim().toLowerCase()))

  return (
    <>
      <PageHeader
        title="Team & access"
        description={pageDescriptions['Team & access']}
        eyebrow="MANAGEMENT / ORGANIZATION"
      />
      <div className="workspace-metrics metrics-three">
        <MetricCard label="Team members" value={teamMembers.length} note="Across all roles" icon="users" />
        <MetricCard label="Active accounts" value={teamMembers.filter((member) => member.status === 'Active').length} note="Access enabled" icon="check" />
        <MetricCard label="Roles" value={new Set(teamMembers.map((member) => member.role)).size} note="Owner, manager, and operations" icon="user" />
      </div>
      <Panel className="data-table-panel">
        <PanelHeading title="Team members" description="Demo accounts and their current role access." />
        <div className="table-tools"><SearchField value={search} onChange={setSearch} placeholder="Search name, email, or role" /></div>
        <div className="table-scroll">
          <table className="workspace-table">
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Access</th></tr></thead>
            <tbody>
              {filtered.map((member) => (
                <tr key={member.id}><td className="strong-cell">{member.name}</td><td>{member.email}</td><td>{member.role}</td><td><StatusBadge>Active</StatusBadge></td></tr>
              ))}
              {filtered.length === 0 && <EmptyRows colSpan={4}>No team members match your search.</EmptyRows>}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  )
}

