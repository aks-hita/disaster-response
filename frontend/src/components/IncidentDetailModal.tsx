import { useEffect, useState, FormEvent } from 'react'
import type { AppUser, Incident, SupplyRequest } from '../App'
import { getIncident, updateIncident, getSupplyRequests, createSupplyRequest, createSupplyOffer } from '../api'

const STATUSES = ['Reported', 'Acknowledged', 'In Progress', 'Resolved']
const ITEMS = ['water', 'medical-kit', 'food', 'blankets', 'shelter', 'generator']

interface Props {
  incident: Incident
  user: AppUser
  onClose: () => void
  onUpdated: () => void
}

export default function IncidentDetailModal({ incident, user, onClose, onUpdated }: Props) {
  const [detail, setDetail] = useState<Incident>(incident)
  const [reqs, setReqs] = useState<SupplyRequest[]>([])
  const [editingContact, setEditingContact] = useState(false)
  const [cName, setCName] = useState(incident.onSiteContact?.name || '')
  const [cPhone, setCPhone] = useState(incident.onSiteContact?.phone || '')
  const [cNotes, setCNotes] = useState(incident.onSiteContact?.notes || '')
  const [newItem, setNewItem] = useState('water')
  const [newQty, setNewQty] = useState(50)
  const [pledgeQty, setPledgeQty] = useState<Record<string, number>>({})
  const [busy, setBusy] = useState(false)

  const loadDetail = async () => {
    const [incData, reqData] = await Promise.all([
      getIncident(incident.id).catch(() => incident),
      getSupplyRequests(incident.id).catch(() => []),
    ])
    setDetail(incData)
    setCName(incData.onSiteContact?.name || '')
    setCPhone(incData.onSiteContact?.phone || '')
    setCNotes(incData.onSiteContact?.notes || '')
    setReqs(Array.isArray(reqData) ? reqData : [])
  }

  useEffect(() => { loadDetail() }, [incident.id])

  const handlePatch = async (patch: Parameters<typeof updateIncident>[1]) => {
    setBusy(true)
    try {
      const updated = await updateIncident(detail.id, patch)
      setDetail(prev => ({ ...prev, ...updated }))
      onUpdated()
    } finally {
      setBusy(false)
    }
  }

  const handleSaveContact = async (e: FormEvent) => {
    e.preventDefault()
    await handlePatch({ onSiteContact: { name: cName, phone: cPhone, notes: cNotes } })
    setEditingContact(false)
  }

  const handleAddReq = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      await createSupplyRequest({
        item: newItem, quantity: newQty, urgency: detail.severity >= 4 ? 'high' : 'medium',
        incidentId: detail.id, lat: detail.lat, lng: detail.lng, onSiteContact: detail.onSiteContact,
      })
      await loadDetail()
    } finally {
      setBusy(false)
    }
  }

  const handleContribute = async (req: SupplyRequest) => {
    const qty = pledgeQty[req.id] || 10
    setBusy(true)
    try {
      await createSupplyOffer({
        requestId: req.id, item: req.item, quantity: qty, lat: detail.lat, lng: detail.lng,
        contributorName: user.email.split('@')[0], contributorPhone: cPhone || '',
        description: `On-site contribution by ${user.email}`,
      })
      await loadDetail()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content modal-wide" onClick={e => e.stopPropagation()}>
        <div className="detail-header">
          <div>
            <h2>{detail.type.toUpperCase()} — L{detail.severity}</h2>
            <span className={detail.verified ? 'badge-verified' : 'badge-unverified'}>
              {detail.verified ? '✓ Verified' : 'Pending Verification'}
            </span>
            <span className="status-tag" style={{ marginLeft: '0.6rem' }}>{detail.status}</span>
          </div>
          <button type="button" className="btn-secondary" onClick={onClose}>✕</button>
        </div>

        <p className="detail-desc">{detail.description}</p>
        <p className="detail-meta">📍 {detail.lat.toFixed(4)}, {detail.lng.toFixed(4)} • Reported {new Date(detail.createdAt).toLocaleString()}</p>

        {user.role === 'coordinator' && (
          <div className="detail-section admin-bar">
            <button type="button" className="btn-primary" disabled={busy}
              onClick={() => handlePatch({ verified: !detail.verified })}>
              {detail.verified ? 'Unverify Incident' : '✓ Verify Incident'}
            </button>
            <select value={detail.status} disabled={busy}
              onChange={e => handlePatch({ status: e.target.value })}>
              {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        )}

        <div className="detail-section">
          <h4>📸 Submitted Photos ({detail.photoUrls?.length || 0})</h4>
          {detail.photoUrls && detail.photoUrls.length > 0 ? (
            <div className="photo-grid">
              {detail.photoUrls.map((url, idx) => (
                <a key={idx} href={url} target="_blank" rel="noreferrer">
                  <img src={url} alt={`Incident photo ${idx + 1}`} />
                </a>
              ))}
            </div>
          ) : (
            <p className="muted-text">No photos uploaded for this incident.</p>
          )}
        </div>

        <div className="detail-section">
          <div className="section-row">
            <h4>📞 On-Site Contact</h4>
            {user.role === 'coordinator' && (
              <button type="button" className="btn-link" onClick={() => setEditingContact(!editingContact)}>
                {editingContact ? 'Cancel' : 'Edit'}
              </button>
            )}
          </div>
          {user.role === 'coordinator' && editingContact ? (
            <form className="inline-form" onSubmit={handleSaveContact}>
              <input placeholder="Name" value={cName} onChange={e => setCName(e.target.value)} required />
              <input placeholder="Phone" value={cPhone} onChange={e => setCPhone(e.target.value)} required />
              <input placeholder="Staging notes" value={cNotes} onChange={e => setCNotes(e.target.value)} />
              <button type="submit" className="btn-primary" disabled={busy}>Save</button>
            </form>
          ) : detail.onSiteContact?.name ? (
            <p className="contact-box">
              <strong>{detail.onSiteContact.name}</strong> •{' '}
              <a href={`tel:${detail.onSiteContact.phone}`}>{detail.onSiteContact.phone}</a>
              {detail.onSiteContact.notes && <span className="muted-text"> — {detail.onSiteContact.notes}</span>}
            </p>
          ) : (
            <p className="muted-text">No on-site contact assigned yet.</p>
          )}
        </div>

        <div className="detail-section">
          <h4>📦 Requirements & Volunteer Contributions ({reqs.length})</h4>
          {reqs.map(r => (
            <div key={r.id} className="req-row">
              <div>
                <strong>{r.item}</strong> — {r.fulfilledQty || 0}/{r.quantity} ({r.status})
              </div>
              <div className="req-actions">
                <input type="number" min={1} max={r.quantity} value={pledgeQty[r.id] || 10}
                  onChange={e => setPledgeQty({ ...pledgeQty, [r.id]: +e.target.value })} />
                <button type="button" className="btn-primary" disabled={busy || r.status === 'Fulfilled'}
                  onClick={() => handleContribute(r)}>
                  {r.status === 'Fulfilled' ? 'Fulfilled' : 'Contribute'}
                </button>
              </div>
            </div>
          ))}
          <form className="inline-form" onSubmit={handleAddReq} style={{ marginTop: '0.5rem' }}>
            <select value={newItem} onChange={e => setNewItem(e.target.value)}>
              {ITEMS.map(i => <option key={i} value={i}>{i}</option>)}
            </select>
            <input type="number" min={1} value={newQty} onChange={e => setNewQty(+e.target.value)} />
            <button type="submit" className="btn-secondary" disabled={busy}>+ Add Requirement</button>
          </form>
        </div>
      </div>
    </div>
  )
}
