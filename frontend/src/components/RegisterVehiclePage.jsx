import { useEffect, useRef, useState } from 'react'
import Icon from './Icon.jsx'
import { useParking } from '../context/parkingContext.js'
import './RegisterVehiclePage.css'

const initialForm = {
  licensePlate: '',
  vehicleType: '',
  phoneNumber: '',
  makeModel: '',
  color: 'Silver',
  zoneKey: 'Facility|Slot group A',
  slotId: '',
}

function validatePhone(phone) {
  return /^\+?[\d\s().-]{7,20}$/.test(phone) && phone.replace(/\D/g, '').length >= 7
}

function normalizePlate(plate) {
  return plate.trim().replace(/[\s-]+/g, '').toUpperCase()
}

function ParkingOption({ slot, verbose = false }) {
  return (
    <option value={slot.id} disabled={slot.status !== 'AVAILABLE'}>
      {slot.label}{verbose && ` · ${slot.level} · ${slot.zone}`} · {slot.status === 'AVAILABLE' ? 'Available' : 'Occupied'}
    </option>
  )
}

function PhotoPanel({
  photo,
  photoMessage,
  onChooseFile,
  onOpenCamera,
  onRemovePhoto,
  fileInput,
  cameraFileInput,
}) {
  return (
    <section className="card vehicle-photo-card">
      <div className="photo-heading">
        <h2>Vehicle photo</h2>
        <span>PREVIEW</span>
      </div>
      <div className={`photo-preview ${photo ? 'has-photo' : ''}`}>
        {photo
          ? <img src={photo} alt="Selected vehicle preview" />
          : <div className="photo-placeholder"><Icon name="car" size={30} /><span>Photo is optional</span></div>}
        {photo && (
          <button type="button" className="remove-photo" onClick={onRemovePhoto} aria-label="Remove selected photo">
            <Icon name="x" size={15} />
          </button>
        )}
      </div>
      <input ref={fileInput} className="visually-hidden" type="file" accept="image/*" onChange={onChooseFile} />
      <input ref={cameraFileInput} className="visually-hidden" type="file" accept="image/*" capture="environment" onChange={onChooseFile} />
      <div className="photo-actions">
        <button type="button" className="button button-outline" onClick={() => fileInput.current?.click()}>
          <Icon name="upload" size={15} /> Upload photo
        </button>
        <button type="button" className="button button-outline" onClick={onOpenCamera}>
          <Icon name="camera" size={15} /> Capture
        </button>
      </div>
      {photoMessage
        ? <p className="photo-message" role="status">{photoMessage}</p>
        : <p className="photo-hint">JPG or PNG, up to 10 MB.</p>}
    </section>
  )
}

function EntrySummary({ form, selectedSlot, session, location }) {
  const plate = session?.licensePlate || form.licensePlate.trim().toUpperCase() || 'Vehicle registration'
  const type = session?.vehicleType || form.vehicleType || 'Vehicle type'
  const slot = session
    ? `${session.slotLabel} · ${session.level}`
    : selectedSlot
      ? `${selectedSlot.label} · ${selectedSlot.level}`
      : 'Select a parking slot'

  return (
    <section className="card entry-summary-card">
      <p className="eyebrow">ENTRY SUMMARY</p>
      <div className="summary-title-row">
        <h2>{plate}</h2>
        <span className={`session-status ${session ? 'status-active' : ''}`}>{session ? 'Active' : 'Draft'}</span>
      </div>
      <p className="summary-vehicle">{type}{form.makeModel && ` · ${form.makeModel}`}</p>
      <dl>
        <div><dt>Location</dt><dd>{location.name}</dd></div>
        <div><dt>Entry gate</dt><dd>Main entrance</dd></div>
        <div><dt>Assigned space</dt><dd>{slot}</dd></div>
        <div><dt>Entry time</dt><dd>{session?.entryTime || 'Recorded at check-in'}</dd></div>
        {session && <div><dt>Ticket number</dt><dd>{session.ticketNumber}</dd></div>}
      </dl>
    </section>
  )
}

function AvailableSpaces({ stats }) {
  return (
    <section className="card available-spaces-card">
      <div className="available-spaces-heading">
        <span className="summary-icon"><Icon name="parking" size={16} /></span>
        <div>
          <strong>{stats.availableSlots} slots available</strong>
          <small>Across all 3 levels</small>
        </div>
      </div>
      <div className="level-availability">
        {stats.availabilityByLevel.map((level) => (
          <div key={level.level}><span>{level.level}</span><strong>{level.available} available</strong></div>
        ))}
      </div>
    </section>
  )
}

function RegistrationSuccess({ session, onAnother, onViewSessions }) {
  return (
    <section className="card registration-success">
      <span className="success-check"><Icon name="check" size={19} /></span>
      <p className="eyebrow">ENTRY CONFIRMED</p>
      <h2>Vehicle registered</h2>
      <p className="success-description">
        {session.licensePlate} is checked in and slot {session.slotLabel} is now occupied.
      </p>
      <dl className="ticket-details">
        <div><dt>Ticket number</dt><dd>{session.ticketNumber}</dd></div>
        <div><dt>Parking slot</dt><dd>{session.slotLabel} · {session.level}</dd></div>
        <div><dt>Vehicle type</dt><dd>{session.vehicleType}</dd></div>
        <div><dt>Entry date</dt><dd>{session.entryDate}</dd></div>
        <div><dt>Entry time</dt><dd>{session.entryTime}</dd></div>
      </dl>
      <div className="success-actions">
        <button className="button button-outline" type="button" onClick={onViewSessions}>View active sessions</button>
        <button className="button" type="button" onClick={onAnother}>
          <Icon name="arrow" size={15} /> Register another vehicle
        </button>
      </div>
    </section>
  )
}

function CameraDialog({ stream, videoRef, onClose, onCapture, cameraError }) {
  return (
    <div className="camera-backdrop" role="presentation" onClick={onClose}>
      <section
        className="camera-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="camera-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="camera-dialog-heading">
          <h2 id="camera-title">Capture vehicle photo</h2>
          <button type="button" className="camera-close" onClick={onClose} aria-label="Close camera">
            <Icon name="x" size={18} />
          </button>
        </div>
        {cameraError
          ? <p className="camera-error">{cameraError}</p>
          : <video ref={videoRef} autoPlay playsInline aria-label="Live camera preview" />}
        <div className="camera-dialog-actions">
          <button type="button" className="button button-outline" onClick={onClose}>Cancel</button>
          <button type="button" className="button" onClick={onCapture} disabled={!stream || Boolean(cameraError)}>
            <Icon name="camera" size={15} /> Capture photo
          </button>
        </div>
      </section>
    </div>
  )
}

export default function RegisterVehiclePage({ onCancel, onViewSessions }) {
  const { activeLocation, slots, sessions, stats, registerVehicle } = useParking()
  const [form, setForm] = useState(initialForm)
  const [errors, setErrors] = useState({})
  const [photo, setPhoto] = useState('')
  const [photoMessage, setPhotoMessage] = useState('')
  const [cameraStream, setCameraStream] = useState(null)
  const [cameraError, setCameraError] = useState('')
  const [registeredSession, setRegisteredSession] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const fileInput = useRef(null)
  const cameraFileInput = useRef(null)
  const videoRef = useRef(null)

  const zoneOptions = Array.from(new Map(slots.map((slot) => [
    `${slot.level}|${slot.zone}`,
    { key: `${slot.level}|${slot.zone}`, level: slot.level, zone: slot.zone },
  ])).values())
  const slotsInZone = slots.filter((slot) => `${slot.level}|${slot.zone}` === form.zoneKey)
  const selectedSlot = slots.find((slot) => slot.id === form.slotId)

  useEffect(() => {
    if (videoRef.current && cameraStream) videoRef.current.srcObject = cameraStream
  }, [cameraStream])

  useEffect(() => () => {
    cameraStream?.getTracks().forEach((track) => track.stop())
  }, [cameraStream])

  function updateField(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
    setErrors((current) => ({ ...current, [name]: '' }))
  }

  function handleZoneChange(event) {
    setForm((current) => ({ ...current, zoneKey: event.target.value, slotId: '' }))
    setErrors((current) => ({ ...current, slotId: '' }))
  }

  function handleSlotChange(event) {
    const slot = slots.find((item) => item.id === event.target.value)
    setForm((current) => ({
      ...current,
      slotId: event.target.value,
      zoneKey: slot ? `${slot.level}|${slot.zone}` : current.zoneKey,
    }))
    setErrors((current) => ({ ...current, slotId: '' }))
  }

  function handlePhotoChange(event) {
    const file = event.target.files?.[0]
    if (!file) return
    event.target.value = ''

    if (!file.type.startsWith('image/')) {
      setPhotoMessage('Choose an image file to preview a vehicle photo.')
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      setPhotoMessage('The photo must be 10 MB or smaller.')
      return
    }

    const reader = new FileReader()
    reader.onerror = () => setPhotoMessage('The photo could not be read. Try another image.')
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        setPhotoMessage('The photo could not be previewed. Try another image.')
        return
      }
      setPhoto(reader.result)
      setPhotoMessage('')
    }
    reader.readAsDataURL(file)
  }

  async function openCamera() {
    setPhotoMessage('')
    setCameraError('')

    if (!navigator.mediaDevices?.getUserMedia) {
      setPhotoMessage('Live camera is not supported here. Choose a photo from your device instead.')
      cameraFileInput.current?.click()
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } })
      setCameraStream(stream)
    } catch (error) {
      if (error instanceof DOMException && error.name === 'NotAllowedError') {
        setPhotoMessage('Camera permission was denied. Allow camera access or upload a photo instead.')
      } else if (error instanceof DOMException && error.name === 'NotFoundError') {
        setPhotoMessage('No camera was found. Upload a photo from your device instead.')
      } else {
        setPhotoMessage('The camera could not be started. Upload a photo from your device instead.')
      }
    }
  }

  function closeCamera() {
    cameraStream?.getTracks().forEach((track) => track.stop())
    setCameraStream(null)
    setCameraError('')
  }

  function captureCameraPhoto() {
    const video = videoRef.current
    if (!video?.videoWidth || !video.videoHeight) {
      setCameraError('The camera is still starting. Wait a moment and try again.')
      return
    }
    const scale = Math.min(1, 1280 / video.videoWidth)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(video.videoWidth * scale)
    canvas.height = Math.round(video.videoHeight * scale)
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height)
    setPhoto(canvas.toDataURL('image/jpeg', 0.86))
    setPhotoMessage('')
    closeCamera()
  }

  function validateForm() {
    const nextErrors = {}
    if (!form.licensePlate.trim()) nextErrors.licensePlate = 'Registration number is required.'
    if (!form.vehicleType) nextErrors.vehicleType = 'Select a vehicle type.'
    if (form.phoneNumber.trim() && !validatePhone(form.phoneNumber.trim())) {
      nextErrors.phoneNumber = 'Enter a valid phone number or leave this field empty.'
    }
    if (!form.slotId) nextErrors.slotId = 'Select an available parking slot.'
    else if (!selectedSlot || selectedSlot.status !== 'AVAILABLE') {
      nextErrors.slotId = 'This slot is no longer available. Choose another slot.'
    }

    if (form.licensePlate.trim() && !nextErrors.licensePlate) {
      const plate = normalizePlate(form.licensePlate)
      const duplicate = sessions.some((session) => (
        session.status === 'ACTIVE'
        && normalizePlate(session.licensePlate) === plate
      ))
      if (duplicate) nextErrors.licensePlate = 'This vehicle is already in an active parking session.'
    }

    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (!validateForm()) return

    setSubmitting(true)
    try {
      const result = await registerVehicle({
        licensePlate: form.licensePlate,
        vehicleType: form.vehicleType,
        phoneNumber: form.phoneNumber.trim(),
        makeModel: form.makeModel.trim(),
        slotId: form.slotId,
      })
      if (result.error && !['duplicate', 'slot-unavailable'].includes(result.error)) {
        setErrors((current) => ({ ...current, submit: result.error }))
        return
      }
      if (result.error === 'duplicate') {
        setErrors((current) => ({ ...current, licensePlate: 'This vehicle is already in an active parking session.' }))
        return
      }
      if (result.error === 'slot-unavailable') {
        setErrors((current) => ({ ...current, slotId: 'This slot is no longer available. Choose another slot.' }))
        return
      }
      setRegisteredSession(result.session)
    } finally {
      setSubmitting(false)
    }
  }

  function registerAnother() {
    setForm(initialForm)
    setErrors({})
    setPhoto('')
    setPhotoMessage('')
    setRegisteredSession(null)
  }

  return (
    <div className="vehicle-entry-page">
      <div className="vehicle-entry-heading">
        <div className="page-header">
          <p className="eyebrow">OPERATIONS / {activeLocation.name.toUpperCase()}</p>
          <h1>Register vehicle</h1>
          <p>Start a parking session and assign an available space.</p>
        </div>
        <button type="button" className="button button-outline back-overview" onClick={onCancel}>
          <Icon name="arrow" size={14} /> Back to overview
        </button>
      </div>

      <div className="vehicle-entry-layout">
        <div className="vehicle-entry-main">
          {registeredSession ? (
            <RegistrationSuccess
              session={registeredSession}
              onAnother={registerAnother}
              onViewSessions={onViewSessions}
            />
          ) : (
            <form className="vehicle-entry-form" onSubmit={handleSubmit} noValidate>
              {errors.submit && <div className="login-alert" role="alert">{errors.submit}</div>}
              <div className="entry-cards">
                <section className="card entry-form-card">
                  <div className="entry-section-heading">
                    <span className="entry-section-icon"><Icon name="car" size={17} /></span>
                    <div><h2>Vehicle details</h2><p>Identify the vehicle at the entry gate.</p></div>
                  </div>
                  <div className="entry-field-grid details-field-grid">
                    <div className={`form-field ${errors.licensePlate ? 'has-error' : ''}`}>
                      <label htmlFor="licensePlate">License plate <span>*</span></label>
                      <input
                        id="licensePlate"
                        name="licensePlate"
                        value={form.licensePlate}
                        onChange={updateField}
                        placeholder="Enter registration number"
                        autoComplete="off"
                        aria-invalid={Boolean(errors.licensePlate)}
                        aria-describedby={errors.licensePlate ? 'licensePlate-error' : undefined}
                      />
                      {errors.licensePlate
                        ? <span className="field-error" id="licensePlate-error">{errors.licensePlate}</span>
                        : <small className="field-hint">Use the plate as shown on the vehicle.</small>}
                    </div>
                    <div className={`form-field ${errors.vehicleType ? 'has-error' : ''}`}>
                      <label htmlFor="vehicleType">Vehicle type <span>*</span></label>
                      <select id="vehicleType" name="vehicleType" value={form.vehicleType} onChange={updateField} aria-invalid={Boolean(errors.vehicleType)}>
                        <option value="">Select vehicle type</option>
                        {[['CAR', 'Car'], ['MOTORCYCLE', 'Motorcycle'], ['VAN', 'Van'], ['TRUCK', 'Truck'], ['BUS', 'Bus'], ['OTHER', 'Other']].map(([value, label]) => (
                          <option value={value} key={value}>{label}</option>
                        ))}
                      </select>
                      {errors.vehicleType && <span className="field-error">{errors.vehicleType}</span>}
                    </div>
                    <div className={`form-field ${errors.phoneNumber ? 'has-error' : ''}`}>
                      <label htmlFor="phoneNumber">Customer phone <span className="optional-label">(optional)</span></label>
                      <input
                        id="phoneNumber"
                        name="phoneNumber"
                        type="tel"
                        value={form.phoneNumber}
                        onChange={updateField}
                        placeholder="+1 (415) 555-0148"
                        autoComplete="tel"
                        aria-invalid={Boolean(errors.phoneNumber)}
                      />
                      {errors.phoneNumber && <span className="field-error">{errors.phoneNumber}</span>}
                    </div>
                    <div className="form-field entry-optional-desktop">
                      <label htmlFor="makeModel">Make and model <span className="optional-label">(display only)</span></label>
                      <input id="makeModel" name="makeModel" value={form.makeModel} onChange={updateField} placeholder="e.g. Hyundai Tucson" />
                    </div>
                    <div className="form-field entry-optional-desktop">
                      <label htmlFor="color">Color <span className="optional-label">(display only)</span></label>
                      <select id="color" name="color" value={form.color} onChange={updateField}>
                        {['Silver', 'Black', 'White', 'Gray', 'Blue', 'Red', 'Other'].map((color) => (
                          <option value={color} key={color}>{color}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </section>

                <section className="card entry-form-card space-assignment-card">
                  <div className="entry-section-heading">
                    <span className="entry-section-icon parking-section-icon"><Icon name="parking" size={17} /></span>
                    <div><h2>Space assignment</h2><p>Choose an available space for this vehicle.</p></div>
                  </div>
                  <div className="entry-field-grid">
                    <div className="form-field desktop-zone-field">
                      <label htmlFor="zoneKey">Level and zone <span>*</span></label>
                      <select id="zoneKey" value={form.zoneKey} onChange={handleZoneChange}>
                        {zoneOptions.map((zone) => (
                          <option value={zone.key} key={zone.key}>{zone.level} · {zone.zone}</option>
                        ))}
                      </select>
                    </div>
                    <div className={`form-field desktop-slot-field ${errors.slotId ? 'has-error' : ''}`}>
                      <label htmlFor="slotId">Parking slot <span>*</span></label>
                      <select
                        id="slotId"
                        value={form.slotId}
                        onChange={handleSlotChange}
                        aria-invalid={Boolean(errors.slotId)}
                        aria-describedby={errors.slotId ? 'slotId-error' : undefined}
                      >
                        <option value="">Select an available slot</option>
                        {slotsInZone.map((slot) => <ParkingOption slot={slot} key={slot.id} />)}
                      </select>
                    </div>
                    <div className={`form-field mobile-slot-field ${errors.slotId ? 'has-error' : ''}`}>
                      <label htmlFor="mobileSlotId">Parking slot <span>*</span></label>
                      <select
                        id="mobileSlotId"
                        value={form.slotId}
                        onChange={handleSlotChange}
                        aria-invalid={Boolean(errors.slotId)}
                        aria-describedby={errors.slotId ? 'slotId-error' : undefined}
                      >
                        <option value="">Select an available slot</option>
                        {zoneOptions.map((zone) => (
                          <optgroup label={`${zone.level} · ${zone.zone}`} key={zone.key}>
                            {slots.filter((slot) => `${slot.level}|${slot.zone}` === zone.key).map((slot) => (
                              <ParkingOption slot={slot} verbose key={slot.id} />
                            ))}
                          </optgroup>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className={`slot-availability-note ${errors.slotId ? 'slot-note-error' : ''}`}>
                    <Icon name={errors.slotId ? 'x' : 'check'} size={14} />
                    <span>
                      {errors.slotId
                        ? <span id="slotId-error">{errors.slotId}</span>
                        : selectedSlot?.status === 'AVAILABLE'
                          ? `${selectedSlot.label} is available and will be held when you register this vehicle.`
                          : `${stats.availableSlots} available spaces across ${activeLocation.name}.`}
                    </span>
                  </div>
                </section>
              </div>
              <div className="entry-form-actions">
                <button type="button" className="button button-outline" onClick={onCancel}>Cancel</button>
                <button type="submit" className="button" disabled={submitting}>
                  <Icon name="plus" size={15} /> {submitting ? 'Registering…' : 'Register Vehicle'}
                </button>
              </div>
            </form>
          )}
        </div>

        <aside className="vehicle-entry-aside">
          <EntrySummary form={form} selectedSlot={selectedSlot} session={registeredSession} location={activeLocation} />
          <PhotoPanel
            photo={photo}
            photoMessage={photoMessage}
            onChooseFile={handlePhotoChange}
            onOpenCamera={openCamera}
            onRemovePhoto={() => {
              setPhoto('')
              setPhotoMessage('')
            }}
            fileInput={fileInput}
            cameraFileInput={cameraFileInput}
          />
          <AvailableSpaces stats={stats} />
        </aside>
      </div>
      {cameraStream && (
        <CameraDialog
          stream={cameraStream}
          videoRef={videoRef}
          onClose={closeCamera}
          onCapture={captureCameraPhoto}
          cameraError={cameraError}
        />
      )}
    </div>
  )
}
