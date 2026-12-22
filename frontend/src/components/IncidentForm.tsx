import { useState, FormEvent } from 'react'
import { createIncident, createSupplyRequest, getPhotoUploadUrl } from '../api'

const TYPES = ['fire', 'flood', 'earthquake', 'medical', 'collapse', 'other']
const SUPPLY_ITEMS = ['water', 'medical-kit', 'food', 'blankets', 'shelter', 'generator']

interface Props {
  lat: number | null
  lng: number | null
  onClose: () => void
  onCreated: () => void
}

export default function IncidentForm({ lat, lng, onClose, onCreated }: Props) {
  const [type, setType] = useState('fire')
  const [severity, setSeverity] = useState(3)
  const [description, setDescription] = useState('')
  const [contactName, setContactName] = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [reqItem, setReqItem] = useState('')
  const [reqQty, setReqQty] = useState(50)
  const [photos, setPhotos] = useState<File[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!lat || !lng) { setError('Click on the map to set location'); return }
    setLoading(true)
    setError('')
    try {
      const onSiteContact = contactName || contactPhone ? { name: contactName, phone: contactPhone } : undefined
      const incident = await createIncident({ type, severity, description, lat, lng, onSiteContact })

      if (photos.length > 0) {
        await Promise.all(photos.slice(0, 3).map(async (file) => {
          const { uploadUrl } = await getPhotoUploadUrl(incident.id)
          await fetch(uploadUrl, { method: 'PUT', body: file, headers: { 'Content-Type': 'image/jpeg' } })
        })).catch(() => {})
      }

      if (reqItem) {
        await createSupplyRequest({
          item: reqItem, quantity: reqQty, urgency: severity >= 4 ? 'high' : 'medium',
          incidentId: incident.id, lat, lng, onSiteContact,
        }).catch(() => {})
      }

      onCreated()
      onClose()
    } catch (err: any) {
      setError(err.message || 'Failed to create incident')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <form className="modal-content" onClick={e => e.stopPropagation()} onSubmit={handleSubmit}>
        <h2>🚨 Report Incident</h2>
        {error && <div className="auth-error">{error}</div>}

        <div className="form-row">
          <div>
            <label>Type</label>
            <select value={type} onChange={e => setType(e.target.value)}>
              {TYPES.map(t => <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>)}
            </select>
          </div>
          <div>
            <label>Severity: {severity}/5</label>
            <input type="range" min={1} max={5} value={severity} onChange={e => setSeverity(+e.target.value)} />
          </div>
        </div>

        <label>Description</label>
        <textarea rows={2} value={description} onChange={e => setDescription(e.target.value)}
          placeholder="Describe the situation..." required />

        <div className="form-row">
          <div>
            <label>On-Site Contact Name</label>
            <input type="text" placeholder="e.g. Inspector Mehta" value={contactName}
              onChange={e => setContactName(e.target.value)} />
          </div>
          <div>
            <label>On-Site Phone</label>
            <input type="tel" placeholder="e.g. +91-98201-11223" value={contactPhone}
              onChange={e => setContactPhone(e.target.value)} />
          </div>
        </div>

        <div className="form-row">
          <div>
            <label>Requirement Needed (Optional)</label>
            <select value={reqItem} onChange={e => setReqItem(e.target.value)}>
              <option value="">None</option>
              {SUPPLY_ITEMS.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label>Quantity</label>
            <input type="number" min={1} value={reqQty} disabled={!reqItem}
              onChange={e => setReqQty(+e.target.value)} />
          </div>
        </div>

        <label>Location: {lat && lng ? `${lat.toFixed(4)}, ${lng.toFixed(4)}` : 'Click on map to set'}</label>

        <label>Photos (max 3)</label>
        <input type="file" accept="image/*" multiple
          onChange={e => setPhotos(Array.from(e.target.files || []).slice(0, 3))} />

        <div className="form-actions">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" disabled={loading}>{loading ? 'Submitting...' : 'Submit Report'}</button>
        </div>
      </form>
    </div>
  )
}
