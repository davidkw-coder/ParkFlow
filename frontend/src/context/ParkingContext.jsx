import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { apiRequest, endpoint, getToken } from '../services/api.js'
import { ParkingContext } from './parkingContext.js'

const displayTime = (value) => value ? new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(value)) : '—'
const dateOnly = (value) => value ? new Date(value).toISOString().slice(0, 10) : ''
const zoneFor = (label = '') => {
  const prefix = label.match(/[A-Za-z]+/)?.[0]?.toUpperCase() || 'OTHER'
  return { level: 'Facility', levelCode: 'FACILITY', zone: `Slot group ${prefix}`, zoneCode: prefix }
}

function mapFacility(facility, slots = []) {
  const groups = new Map()
  slots.forEach((slot) => {
    const group = zoneFor(slot.slot_number)
    if (!groups.has(group.zoneCode)) groups.set(group.zoneCode, { name: group.zone, code: group.zoneCode })
  })
  const zones = [...groups.values()]
  return {
    id: String(facility.id), databaseId: facility.id, name: facility.name,
    city: facility.location || facility.address || '', address: facility.address || '',
    type: 'Parking facility', total: slots.length,
    available: slots.filter((slot) => slot.status === 'AVAILABLE').length,
    occupied: slots.filter((slot) => slot.status === 'OCCUPIED').length,
    levels: [{ level: 'Facility', code: 'FACILITY', zones }],
  }
}

function mapSlot(slot) {
  const group = zoneFor(slot.slot_number)
  return {
    id: String(slot.id), databaseId: slot.id, facilityId: String(slot.facility_id),
    label: slot.slot_number, level: group.level, levelCode: group.levelCode,
    zone: group.zone, zoneCode: group.zoneCode, status: slot.status,
    type: slot.slot_type,
  }
}

function mapSession(session, facilityById = new Map()) {
  const entry = session.entry_time
  const slot = session.slot || {}
  const vehicle = session.vehicle || {}
  const facility = session.facility || facilityById.get(String(session.facility_id)) || {}
  const group = zoneFor(slot.slot_number)
  const entryTimestamp = entry ? new Date(entry).getTime() : 0
  return {
    id: String(session.id), databaseId: session.id,
    ticketNumber: session.ticket_number, licensePlate: vehicle.registration_number || session.registration_number || '',
    vehicleType: vehicle.vehicle_type || session.vehicle_type || 'OTHER', makeModel: vehicle.vehicle_type || session.vehicle_type || 'Vehicle',
    phoneNumber: vehicle.phone_number || '', vehiclePhoto: vehicle.photo_reference || '',
    slotId: String(slot.id ?? session.slot_id), slotLabel: slot.slot_number || session.slot_number || '',
    level: group.level, zone: group.zone, locationId: String(facility.id ?? session.facility_id),
    facilityName: facility.name || session.facility_name || '',
    entryDate: dateOnly(entry), entryTime: displayTime(entry), entryTimestamp,
    exitDate: dateOnly(session.exit_time), exitTimestamp: session.exit_time ? new Date(session.exit_time).getTime() : null,
    minutesAgo: entryTimestamp ? Math.max(0, Math.floor((Date.now() - entryTimestamp) / 60000)) : 0,
    status: session.status, fee: Number(session.parking_fee || 0),
    durationMinutes: Number(session.duration_minutes || 0), paymentMethod: session.payment_method || '',
  }
}

function mapActivity(item) {
  const timestamp = new Date(item.occurred_at || item.created_at || Date.now()).getTime()
  return {
    id: item.id || `${item.activity_type}-${item.entity_id}`, type: item.action || item.activity_type || 'Activity',
    description: item.description || '', licensePlate: item.registration_number || '', slotLabel: item.slot_number || '', level: '',
    timestamp, date: new Date(timestamp).toISOString().slice(0, 10),
    time: displayTime(timestamp), facilityId: String(item.facility_id || ''),
    locationName: item.facility_name || '', source: item.entity_type || '', attendant: item.user_name || '',
    ticketNumber: item.entity_id ? String(item.entity_id) : '',
  }
}

export function ParkingProvider({ children }) {
  const [facilities, setFacilities] = useState([])
  const [slots, setSlots] = useState([])
  const [allSessions, setAllSessions] = useState([])
  const [activities, setActivities] = useState([])
  const [dashboard, setDashboard] = useState(null)
  const [networkDashboard, setNetworkDashboard] = useState(null)
  const [sessionReport, setSessionReport] = useState(null)
  const [activeLocationId, setActiveLocationId] = useState('')
  const activeLocationRef = useRef('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    if (!getToken()) {
      setFacilities([]); setSlots([]); setAllSessions([]); setActivities([]); setDashboard(null); setNetworkDashboard(null); setSessionReport(null); setActiveLocationId('')
      return
    }
    setLoading(true)
    setError('')
    try {
      const facilitiesData = await apiRequest('/facilities')
      const facilityRows = Array.isArray(facilitiesData) ? facilitiesData : facilitiesData.items || []
      setFacilities(facilityRows)
      if (facilityRows.length === 0) {
        setSlots([]); setAllSessions([]); setActivities([]); setDashboard(null); setNetworkDashboard(null); setSessionReport(null)
        setError('No facilities are assigned to this account. Ask an administrator to grant facility access.')
        return
      }
      const currentId = activeLocationRef.current
      const selectedId = facilityRows.some((item) => String(item.id) === currentId)
        ? currentId : String(facilityRows[0]?.id || '')
      activeLocationRef.current = selectedId
      setActiveLocationId(selectedId)
      if (!selectedId) {
        setSlots([]); setAllSessions([]); setActivities([]); setDashboard(null); setNetworkDashboard(null); setSessionReport(null)
        return
      }
      const [slotResult, sessionResult, dashboardResult, reportResult, networkResult, auditResult] = await Promise.allSettled([
        apiRequest('/slots'),
        apiRequest(endpoint('/sessions/active', { limit: 100 })),
        apiRequest(endpoint('/dashboard/overview', { facility_id: selectedId })),
        apiRequest(endpoint('/reports/sessions', { limit: 100 })),
        apiRequest('/dashboard/overview'),
        apiRequest(endpoint('/audit-logs', { facility_id: selectedId, limit: 100 })),
      ])
      if (slotResult.status === 'rejected') throw slotResult.reason
      if (sessionResult.status === 'rejected') throw sessionResult.reason
      const slotRows = Array.isArray(slotResult.value) ? slotResult.value : slotResult.value.items || []
      const activeRows = sessionResult.value.items || []
      setSlots(slotRows.map(mapSlot))
      const facilityById = new Map(facilityRows.map((item) => [String(item.id), item]))
      const mappedActive = activeRows.map((item) => mapSession(item, facilityById))
      const reportRows = reportResult.status === 'fulfilled' ? (reportResult.value.items || []) : []
      const completed = reportRows.filter((item) => item.status === 'COMPLETED').map((item) => mapSession(item, facilityById))
      setAllSessions([...mappedActive, ...completed])
      setSessionReport(reportResult.status === 'fulfilled' ? reportResult.value : null)
      if (dashboardResult.status === 'fulfilled') setDashboard(dashboardResult.value)
      else setDashboard(null)
      if (networkResult.status === 'fulfilled') setNetworkDashboard(networkResult.value)
      else setNetworkDashboard(null)
      const logs = auditResult.status === 'fulfilled' ? auditResult.value.items || [] : []
      setActivities(logs.map(mapActivity))
    } catch (requestError) {
      setFacilities([]); setSlots([]); setAllSessions([]); setActivities([])
      setDashboard(null); setNetworkDashboard(null); setSessionReport(null)
      setError(requestError.message || 'ParkFlow data could not be loaded.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const startup = window.setTimeout(refresh, 0)
    const onAuth = () => refresh()
    window.addEventListener('parkflow-auth-change', onAuth)
    return () => { window.clearTimeout(startup); window.removeEventListener('parkflow-auth-change', onAuth) }
  }, [refresh])

  const locations = useMemo(() => facilities.map((facility) => mapFacility(
    facility, slots.filter((slot) => slot.facilityId === String(facility.id)),
  )), [facilities, slots])
  const activeLocation = useMemo(() => locations.find((location) => location.id === activeLocationId) || {
    id: '', name: 'Assigned facility', city: '', address: '', levels: [{ level: 'Facility', code: 'FACILITY', zones: [] }],
  }, [locations, activeLocationId])
  const facilitySessions = allSessions.filter((session) => session.locationId === activeLocationId)
  const activeSessions = facilitySessions.filter((session) => session.status === 'ACTIVE')
  const facilityActivities = activities.filter((item) => !item.facilityId || item.facilityId === activeLocationId)
  const facilitySlots = slots.filter((slot) => slot.facilityId === activeLocationId)
  const availableSlots = facilitySlots.filter((slot) => slot.status === 'AVAILABLE').length
  const stats = useMemo(() => ({
    totalSlots: facilitySlots.length, availableSlots, occupiedSlots: facilitySlots.filter((slot) => slot.status === 'OCCUPIED').length,
    activeSessions: activeSessions.length,
    occupancyPercent: facilitySlots.length ? Math.round((facilitySlots.filter((slot) => slot.status === 'OCCUPIED').length / facilitySlots.length) * 100) : 0,
    availabilityByLevel: [{ level: 'Facility', available: availableSlots }],
  }), [facilitySlots, activeSessions.length, availableSlots])
  const networkStats = useMemo(() => networkDashboard ? {
    totalSlots: networkDashboard.parking?.total_slots || 0, availableSlots: networkDashboard.parking?.available_slots || 0,
    occupiedSlots: networkDashboard.parking?.occupied_slots || 0,
    activeSessions: networkDashboard.sessions?.active_sessions || 0,
    completedSessions: sessionReport?.status_counts?.completed || 0,
    totalSessions: sessionReport?.total_sessions || networkDashboard.sessions?.active_sessions || 0,
    occupancyPercent: networkDashboard.parking?.occupancy_percentage || 0,
    revenue: Number(networkDashboard.revenue?.total_successful_revenue || 0),
  } : stats, [networkDashboard, sessionReport, stats])

  const setActiveLocation = useCallback((id) => {
    activeLocationRef.current = String(id)
    setActiveLocationId(String(id))
  }, [])
  const registerVehicle = useCallback(async (details) => {
    const slot = slots.find((item) => item.id === String(details.slotId))
    if (!slot || slot.status !== 'AVAILABLE') return { error: 'slot-unavailable' }
    try {
      const result = await apiRequest('/vehicles', {
        method: 'POST', body: JSON.stringify({
          registration_number: details.licensePlate, vehicle_type: details.vehicleType,
          phone_number: details.phoneNumber || undefined, facility_id: Number(activeLocationId), slot_id: slot.databaseId,
        }),
      })
      await refresh()
      const mapped = mapSession({
        ...result.session, vehicle: result.vehicle, slot: result.slot,
        facility: { id: Number(activeLocationId), name: activeLocation.name },
      }, new Map(facilities.map((item) => [String(item.id), item])))
      return { session: mapped }
    } catch (requestError) {
      return { error: requestError.message }
    }
  }, [activeLocation, activeLocationId, facilities, refresh, slots])

  const findSession = useCallback(async (query) => {
    const result = await apiRequest(endpoint('/sessions/search', { q: query, facility_id: activeLocationId, limit: 100 }))
    return (result.items || []).map((item) => mapSession(item, new Map(facilities.map((row) => [String(row.id), row]))))
  }, [activeLocationId, facilities])

  const calculateCheckout = useCallback(async (sessionId, sessionRecord) => {
    const session = sessionRecord || allSessions.find((item) => item.id === String(sessionId))
    if (!session) throw new Error('Session is no longer available. Search again to refresh it.')
    return apiRequest(`/sessions/${session.databaseId}/checkout`, { method: 'POST', body: '{}' })
  }, [allSessions])

  const completeExit = useCallback(async (sessionId, paymentMethod, sessionRecord) => {
    const session = sessionRecord || allSessions.find((item) => item.id === String(sessionId))
    if (!session) return { error: 'Session not found. Refresh and search again.' }
    try {
      const checkout = await apiRequest(`/sessions/${session.databaseId}/checkout`, { method: 'POST', body: '{}' })
      const method = paymentMethod === 'Cash' ? 'CASH' : 'MOBILE_MONEY'
      const paymentResult = await apiRequest('/payments', {
        method: 'POST', body: JSON.stringify({ session_id: session.databaseId, amount: checkout.parking_fee, method }),
      })
      const payment = paymentResult.payment
      let receiptData = null
      if (payment.status === 'SUCCESS') receiptData = await apiRequest(`/payments/${payment.id}/receipt`)
      await refresh()
      return {
        session: {
          ...session, status: payment.status === 'SUCCESS' ? 'COMPLETED' : 'ACTIVE',
          fee: Number(payment.amount), paymentMethod: payment.payment_method,
          receiptOption: receiptData?.receipt_number || payment.payment_reference,
          paymentStatus: payment.status, ticketNumber: session.ticketNumber,
          durationMinutes: checkout.duration_minutes, currency: checkout.currency,
        }, receipt: receiptData,
      }
    } catch (requestError) {
      return { error: requestError.message }
    }
  }, [allSessions, refresh])

  const value = useMemo(() => ({
    activeLocation, setActiveLocation, locations, slots: facilitySlots, allSlots: slots,
    sessions: facilitySessions, activeSessions, allSessions, activities: facilityActivities,
    allActivities: activities, stats, networkStats, loading, error, refresh,
    registerVehicle, completeExit, findSession, calculateCheckout, dashboard, sessionReport,
  }), [activeLocation, setActiveLocation, locations, slots, facilitySlots, facilitySessions, activeSessions, allSessions, activities, facilityActivities, stats, networkStats, loading, error, refresh, registerVehicle, completeExit, findSession, calculateCheckout, dashboard, sessionReport])

  return <ParkingContext.Provider value={value}>{children}</ParkingContext.Provider>
}
