import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react'
import { locations as locationDefinitions, sampleVehiclesBySlot, vehicleCatalog } from '../data/mockData.js'
import { ParkingContext } from './parkingContext.js'

const openHarborSlots = new Set(['A03', 'A04', 'A06', 'B02', 'B04', 'B06'])
const seededTicketNumbers = new Set([1029, 1035, 1038, 1041, 1042, 1047, 1048])

function pad(value) {
  return String(value).padStart(2, '0')
}

function formatDate(date) {
  const year = date.getFullYear()
  const month = pad(date.getMonth() + 1)
  const day = pad(date.getDate())
  return `${year}-${month}-${day}`
}

function formatTime(date) {
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

function createSlots() {
  return locationDefinitions.flatMap((location) => location.levels.flatMap((level) => (
    level.zones.flatMap((zone, zoneIndex) => {
      const labels = zone.labels || Array.from({ length: zone.total }, (_, index) => (
        `${String.fromCharCode(65 + zoneIndex)}${pad(index + 1)}`
      ))

      return labels.map((label, index) => {
        const isMapZone = zone.labels && level.code === 'L1' && zone.code === 'A'
        const available = isMapZone
          ? openHarborSlots.has(label)
          : index < zone.available

        return {
          id: `${location.id}-${level.code}-${zone.code}-${label}`,
          locationId: location.id,
          label,
          level: level.level,
          levelCode: level.code,
          zone: zone.name,
          zoneCode: zone.code,
          status: available ? 'AVAILABLE' : 'OCCUPIED',
        }
      })
    })
  )))
}

function makePlate(index) {
  const prefixes = ['RAB', 'RAC', 'RAD', 'RAE', 'RAF', 'RAG', 'RAH', 'RAJ']
  const suffix = String.fromCharCode(65 + (Math.floor(index / prefixes.length) % 26))
  return `${prefixes[index % prefixes.length]} ${String(100 + index).padStart(3, '0')} ${suffix}`
}

function createSession(slot, index, now) {
  const sample = sampleVehiclesBySlot[slot.id]
  const minutesAgo = sample?.minutesAgo ?? 150 + index * 3
  const entryTimestamp = now.getTime() - minutesAgo * 60_000
  const entryDate = new Date(entryTimestamp)
  let ticketNumber = sample?.ticket ?? 700 + index

  if (!sample) {
    while (seededTicketNumbers.has(ticketNumber)) ticketNumber += 1
  }

  const vehicle = sample || vehicleCatalog[index % vehicleCatalog.length]
  const ticket = `PF-${ticketNumber}`

  return {
    id: ticket,
    ticketNumber: ticket,
    licensePlate: sample?.plate ?? makePlate(index),
    vehicleType: vehicle.type,
    phoneNumber: '',
    makeModel: vehicle.makeModel,
    color: vehicle.color,
    slotId: slot.id,
    slotLabel: slot.label,
    level: slot.level,
    zone: slot.zone,
    locationId: slot.locationId,
    entryDate: formatDate(entryDate),
    entryTime: formatTime(entryDate),
    entryTimestamp,
    minutesAgo,
    status: 'ACTIVE',
    vehiclePhoto: sample?.vehiclePhoto ?? '',
  }
}

function createCompletedSessions(slots, now) {
  const completed = []
  let index = 0

  for (const location of locationDefinitions) {
    const availableSlots = slots.filter((slot) => (
      slot.locationId === location.id && slot.status === 'AVAILABLE'
    ))

    for (let localIndex = 0; localIndex < 27; localIndex += 1) {
      const slot = availableSlots[localIndex]
      const durationMinutes = 35 + ((index * 17) % 195)
      const daysAgo = 1 + (index % 6)
      const exitTimestamp = now.getTime() - (index % 12) * 31 * 60_000
      const entryTimestamp = exitTimestamp - durationMinutes * 60_000 - daysAgo * 24 * 60 * 60_000
      const entry = new Date(entryTimestamp)
      const exit = new Date(exitTimestamp)
      const vehicle = vehicleCatalog[index % vehicleCatalog.length]
      const ticket = `PF-${500 + index}`

      completed.push({
        id: ticket,
        ticketNumber: ticket,
        licensePlate: makePlate(500 + index),
        vehicleType: vehicle.type,
        phoneNumber: '',
        makeModel: vehicle.makeModel,
        color: vehicle.color,
        slotId: slot.id,
        slotLabel: slot.label,
        level: slot.level,
        zone: slot.zone,
        locationId: slot.locationId,
        entryDate: formatDate(entry),
        entryTime: formatTime(entry),
        entryTimestamp,
        exitDate: formatDate(exit),
        exitTime: formatTime(exit),
        exitTimestamp,
        durationMinutes,
        fee: Math.ceil(durationMinutes / 60) * 4,
        paymentMethod: ['Card terminal', 'Cash', 'Mobile wallet'][index % 3],
        status: 'COMPLETED',
        vehiclePhoto: '',
      })
      index += 1
    }
  }

  return completed
}

function createActivity(type, session, timestamp, details = {}) {
  const date = new Date(timestamp)
  const location = locationDefinitions.find((item) => item.id === session.locationId)

  return {
    id: `activity-${type.replace(/\s+/g, '-').toLowerCase()}-${session.id}-${timestamp}`,
    type,
    licensePlate: session.licensePlate,
    ticketNumber: session.ticketNumber,
    slotId: session.slotId,
    slotLabel: session.slotLabel,
    level: session.level,
    zone: session.zone,
    locationId: session.locationId,
    locationName: location?.name ?? 'Harbor Center',
    source: details.source ?? (type === 'Vehicle exited' ? 'South exit' : 'Main entrance'),
    attendant: details.attendant ?? 'Alex Morgan',
    timestamp,
    date: formatDate(date),
    time: formatTime(date),
  }
}

function createInitialState() {
  const now = new Date()
  const slots = createSlots()
  const occupiedSlots = slots.filter((slot) => slot.status === 'OCCUPIED')
  const activeSessions = occupiedSlots.map((slot, index) => createSession(slot, index, now))
  const completedSessions = createCompletedSessions(slots, now)
  const activities = []

  for (const location of locationDefinitions) {
    activeSessions
      .filter((session) => session.locationId === location.id)
      .forEach((session) => {
        activities.push(createActivity('Vehicle entered', session, session.entryTimestamp))
      })

    completedSessions
      .filter((session) => session.locationId === location.id)
      .forEach((session) => {
        activities.push(createActivity('Vehicle entered', session, session.entryTimestamp))
        activities.push(createActivity('Vehicle exited', session, session.exitTimestamp))
      })
  }

  const spaceUpdates = [
    { slotId: 'harbor-L1-A-A06', attendant: 'Jamie Chen', minutesAgo: 12 },
    { slotId: 'harbor-L1-A-A04', attendant: 'Jamie Chen', minutesAgo: 28 },
    { slotId: 'harbor-L1-A-B04', attendant: 'Alex Morgan', minutesAgo: 46 },
    { slotId: 'harbor-L1-A-B02', attendant: 'Jamie Chen', minutesAgo: 75 },
    { slotId: 'juniper-L2-B-B03', attendant: 'Priya Shah', minutesAgo: 91 },
    { slotId: 'juniper-L1-A-A03', attendant: 'Priya Shah', minutesAgo: 118 },
    { slotId: 'westline-L3-B-B04', attendant: 'Jordan Lee', minutesAgo: 141 },
    { slotId: 'westline-L1-C-C02', attendant: 'Jordan Lee', minutesAgo: 169 },
  ]

  spaceUpdates.forEach((update) => {
    const slot = slots.find((item) => item.id === update.slotId)
    if (!slot) return
    const location = locationDefinitions.find((item) => item.id === slot.locationId)
    const timestamp = now.getTime() - update.minutesAgo * 60_000
    const date = new Date(timestamp)
    activities.push({
      id: `activity-space-${slot.id}`,
      type: 'Space updated',
      licensePlate: '',
      ticketNumber: '',
      slotId: slot.id,
      slotLabel: slot.label,
      level: slot.level,
      zone: slot.zone,
      locationId: slot.locationId,
      locationName: location?.name ?? '',
      source: slot.zone,
      attendant: update.attendant,
      timestamp,
      date: formatDate(date),
      time: formatTime(date),
    })
  })

  return {
    slots,
    sessions: [...activeSessions, ...completedSessions],
    activities: activities.sort((first, second) => second.timestamp - first.timestamp),
    activeLocationId: 'harbor',
    nextTicketNumber: 1049,
  }
}

function normalizePlate(plate) {
  return plate.trim().replace(/[\s-]+/g, '').toUpperCase()
}

function parkingReducer(state, action) {
  if (action.type === 'set-location') {
    if (!locationDefinitions.some((location) => location.id === action.locationId)) return state
    return { ...state, activeLocationId: action.locationId }
  }

  if (action.type === 'register-vehicle') {
    const plate = normalizePlate(action.session.licensePlate)
    const slot = state.slots.find((item) => item.id === action.session.slotId)
    if (!slot || slot.status !== 'AVAILABLE') return state
    if (state.sessions.some((session) => (
      session.status === 'ACTIVE' && normalizePlate(session.licensePlate) === plate
    ))) return state

    const activity = createActivity('Vehicle entered', action.session, action.session.entryTimestamp)
    return {
      ...state,
      slots: state.slots.map((item) => (
        item.id === slot.id ? { ...item, status: 'OCCUPIED' } : item
      )),
      sessions: [action.session, ...state.sessions],
      activities: [activity, ...state.activities],
      nextTicketNumber: action.nextTicketNumber,
    }
  }

  if (action.type === 'complete-exit') {
    const session = state.sessions.find((item) => item.id === action.sessionId && item.status === 'ACTIVE')
    if (!session) return state

    const completed = {
      ...session,
      status: 'COMPLETED',
      exitDate: action.exitDate,
      exitTime: action.exitTime,
      exitTimestamp: action.exitTimestamp,
      durationMinutes: action.durationMinutes,
      fee: action.fee,
      paymentMethod: action.paymentMethod,
      receiptOption: action.receiptOption,
    }
    const exitActivity = createActivity('Vehicle exited', completed, action.exitTimestamp, { source: 'South exit' })
    const releaseActivity = createActivity('Space released', completed, action.exitTimestamp + 1, { source: session.zone })

    return {
      ...state,
      slots: state.slots.map((item) => (
        item.id === session.slotId ? { ...item, status: 'AVAILABLE' } : item
      )),
      sessions: state.sessions.map((item) => item.id === session.id ? completed : item),
      activities: [releaseActivity, exitActivity, ...state.activities],
    }
  }

  return state
}

export function ParkingProvider({ children }) {
  const [state, dispatch] = useReducer(parkingReducer, undefined, createInitialState)
  const currentState = useRef(state)

  useEffect(() => {
    currentState.current = state
  }, [state])

  const activeLocation = locationDefinitions.find((item) => item.id === state.activeLocationId)
  const slots = useMemo(() => state.slots.filter((slot) => slot.locationId === state.activeLocationId), [state])
  const sessions = useMemo(() => state.sessions.filter((session) => session.locationId === state.activeLocationId), [state])
  const activeSessions = useMemo(() => sessions.filter((session) => session.status === 'ACTIVE'), [sessions])
  const activities = useMemo(() => state.activities.filter((item) => item.locationId === state.activeLocationId), [state])
  const locations = useMemo(() => locationDefinitions.map((location) => {
    const locationSlots = state.slots.filter((slot) => slot.locationId === location.id)
    const available = locationSlots.filter((slot) => slot.status === 'AVAILABLE').length
    const occupied = locationSlots.length - available

    return { ...location, total: locationSlots.length, available, occupied }
  }), [state])
  const stats = useMemo(() => {
    const availableSlots = slots.filter((slot) => slot.status === 'AVAILABLE').length
    const occupiedSlots = slots.length - availableSlots
    const availabilityByLevel = activeLocation.levels.map(({ level }) => ({
      level,
      available: slots.filter((slot) => slot.level === level && slot.status === 'AVAILABLE').length,
    }))

    return {
      totalSlots: slots.length,
      availableSlots,
      occupiedSlots,
      activeSessions: activeSessions.length,
      occupancyPercent: slots.length ? Math.round((occupiedSlots / slots.length) * 100) : 0,
      availabilityByLevel,
    }
  }, [activeLocation, activeSessions.length, slots])
  const networkStats = useMemo(() => {
    const totalSlots = state.slots.length
    const availableSlots = state.slots.filter((slot) => slot.status === 'AVAILABLE').length
    const activeCount = state.sessions.filter((session) => session.status === 'ACTIVE').length
    const completedCount = state.sessions.filter((session) => session.status === 'COMPLETED').length

    return {
      totalSlots,
      availableSlots,
      occupiedSlots: totalSlots - availableSlots,
      activeSessions: activeCount,
      completedSessions: completedCount,
      totalSessions: activeCount + completedCount,
      occupancyPercent: totalSlots ? Math.round(((totalSlots - availableSlots) / totalSlots) * 100) : 0,
    }
  }, [state])

  const setActiveLocation = useCallback((locationId) => {
    dispatch({ type: 'set-location', locationId })
  }, [])

  const registerVehicle = useCallback((details) => {
    const stateSnapshot = currentState.current
    const existing = stateSnapshot.sessions.find((session) => (
      session.status === 'ACTIVE'
      && normalizePlate(session.licensePlate) === normalizePlate(details.licensePlate)
    ))
    if (existing) return { error: 'duplicate' }

    const slot = stateSnapshot.slots.find((item) => item.id === details.slotId)
    if (!slot || slot.status !== 'AVAILABLE') return { error: 'slot-unavailable' }

    const now = new Date()
    const usedTickets = new Set(stateSnapshot.sessions.map((session) => session.ticketNumber))
    let ticketValue = stateSnapshot.nextTicketNumber
    while (usedTickets.has(`PF-${ticketValue}`)) ticketValue += 1
    const ticketNumber = `PF-${ticketValue}`
    const session = {
      ...details,
      id: ticketNumber,
      ticketNumber,
      licensePlate: details.licensePlate.trim().replace(/\s+/g, ' ').toUpperCase(),
      slotLabel: slot.label,
      level: slot.level,
      zone: slot.zone,
      locationId: slot.locationId,
      entryDate: formatDate(now),
      entryTime: formatTime(now),
      entryTimestamp: now.getTime(),
      minutesAgo: 0,
      status: 'ACTIVE',
    }
    const nextTicketNumber = ticketValue + 1
    const nextState = parkingReducer(stateSnapshot, { type: 'register-vehicle', session, nextTicketNumber })
    if (nextState === stateSnapshot) return { error: 'slot-unavailable' }
    currentState.current = nextState
    dispatch({ type: 'register-vehicle', session, nextTicketNumber })
    return { session }
  }, [])

  const completeExit = useCallback((sessionId, paymentMethod = 'Card terminal', receiptOption = 'Print at exit gate') => {
    const stateSnapshot = currentState.current
    const session = stateSnapshot.sessions.find((item) => item.id === sessionId && item.status === 'ACTIVE')
    if (!session) return { error: 'session-not-active' }

    const now = new Date()
    const durationMinutes = Math.max(1, Math.floor((now.getTime() - session.entryTimestamp) / 60_000))
    const fee = Math.ceil(durationMinutes / 60) * 4
    const action = {
      type: 'complete-exit',
      sessionId,
      exitDate: formatDate(now),
      exitTime: formatTime(now),
      exitTimestamp: now.getTime(),
      durationMinutes,
      fee,
      paymentMethod,
      receiptOption,
    }
    const nextState = parkingReducer(stateSnapshot, action)
    if (nextState === stateSnapshot) return { error: 'session-not-active' }
    currentState.current = nextState
    dispatch(action)
    return { session: nextState.sessions.find((item) => item.id === sessionId) }
  }, [])

  const value = useMemo(() => ({
    activeLocation,
    setActiveLocation,
    locations,
    slots,
    allSlots: state.slots,
    sessions,
    activeSessions,
    allSessions: state.sessions,
    activities,
    allActivities: state.activities,
    stats,
    networkStats,
    registerVehicle,
    completeExit,
  }), [
    activeLocation,
    setActiveLocation,
    locations,
    slots,
    state,
    sessions,
    activeSessions,
    activities,
    stats,
    networkStats,
    registerVehicle,
    completeExit,
  ])

  return <ParkingContext.Provider value={value}>{children}</ParkingContext.Provider>
}
