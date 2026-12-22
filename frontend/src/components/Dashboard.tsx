import { useState, useEffect, useMemo, FormEvent } from 'react'
import type { AppUser, Incident, SupplyRequest } from '../App'
import { getIncidents, getSupplyRequests, createSupplyOffer, saveVolunteerProfile } from '../api'
import MapView from './MapView'
import IncidentList from './IncidentList'
import IncidentForm from './IncidentForm'
import IncidentDetailModal from './IncidentDetailModal'

type Tab = 'map' | 'requirements' | 'profile'

export default function Dashboard({ user, onLogout }: { user: AppUser; onLogout: () => void }) {
  const [tab, setTab] = useState<Tab>('map')
  const [incidents, setIncidents] = useState<Incident[]>([])
  const [requirements, setRequirements] = useState<SupplyRequest[]>([])
  const [typeFilter, setTypeFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [showForm, setShowForm] = useState(false)
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null)
  const [detailIncident, setDetailIncident] = useState<Incident | null>(null)

  const [pledgeQty, setPledgeQty] = useState<Record<string, number>>({})
  const [pledgeNote, setPledgeNote] = useState<Record<string, string>>({})
  const [profName, setProfName] = useState(user.email.split('@')[0])
  const [profPhone, setProfPhone] = useState('')
  const [profSkills, setProfSkills] = useState('rescue, supplies')
  const [profSaved, setProfSaved] = useState('')

  const loadData = async () => {
    const [incRes, reqRes] = await Promise.all([
      getIncidents().catch(() => []),
      getSupplyRequests().catch(() => []),
    ])
    setIncidents(Array.isArray(incRes) ? incRes : [])
    setRequirements(Array.isArray(reqRes) ? reqRes : [])
  }

  useEffect(() => { loadData() }, [])

  const filtered = useMemo(() => incidents.filter(i => {
    if (typeFilter !== 'all' && i.type !== typeFilter) return false
    if (statusFilter !== 'all' && i.status !== statusFilter) return false
    return true
  }), [incidents, typeFilter, statusFilter])

  const handleContribute = async (req: SupplyRequest) => {
    await createSupplyOffer({
      requestId: req.id, item: req.item, quantity: pledgeQty[req.id] || 10,
      lat: req.lat, lng: req.lng,
      contributorName: profName, contributorPhone: profPhone,
      description: pledgeNote[req.id] || 'On-site volunteer contribution',
    })
    await loadData()
  }

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault()
    await saveVolunteerProfile({
      name: profName, phone: profPhone,
      skills: profSkills.split(',').map(s => s.trim()).filter(Boolean),
      lat: 20.5937, lng: 78.9629,
    })
    setProfSaved('On-site contact profile saved.')
  }

  return (
    <div className="dashboard-container">
      <header className="topbar">
        <div className="logo-section">
          <h2>🚨 CrisisMesh</h2>
          <span className="role-badge">{user.role.toUpperCase()}</span>
          <nav className="tab-nav">
            <button type="button" className={tab === 'map' ? 'tab-active' : 'btn-secondary'} onClick={() => setTab('map')}>🗺️ Map</button>
            <button type="button" className={tab === 'requirements' ? 'tab-active' : 'btn-secondary'} onClick={() => setTab('requirements')}>📦 Requirements ({requirements.length})</button>
            <button type="button" className={tab === 'profile' ? 'tab-active' : 'btn-secondary'} onClick={() => setTab('profile')}>👤 On-Site Profile</button>
          </nav>
        </div>
        <div className="topbar-actions">
          <button className="btn-primary" onClick={() => setShowForm(true)}>+ Report Incident</button>
          <button className="btn-secondary" onClick={onLogout}>Logout</button>
          <div className="user-avatar">{(user.email?.[0] || 'U').toUpperCase()}</div>
        </div>
      </header>

      {tab === 'map' && (
        <div className="dashboard-body">
          <aside className="sidebar">
            <div className="filter-group">
              <label>Filter Type</label>
              <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}>
                <option value="all">All Types</option>
                {['fire', 'flood', 'earthquake', 'medical', 'collapse', 'other'].map(t => (
                  <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>
                ))}
              </select>
              <label>Filter Status</label>
              <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                <option value="all">All Statuses</option>
                {['Reported', 'Acknowledged', 'In Progress', 'Resolved'].map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <IncidentList
              incidents={filtered}
              selectedId={detailIncident?.id}
              onSelect={i => setDetailIncident(i)}
            />
          </aside>

          <main className="map-wrapper">
            <MapView
              incidents={filtered}
              showVolunteers={user.role === 'coordinator'}
              onMapClick={(lat, lng) => { setPin({ lat, lng }); setShowForm(true) }}
              onSelectIncident={i => setDetailIncident(i)}
            />
            <div className="map-hint">Click an incident to view photos &amp; details, or click the map to report</div>
          </main>
        </div>
      )}

      {tab === 'requirements' && (
        <div className="panel-view">
          <h3>Active Site Requirements &amp; Volunteer Contributions</h3>
          <div className="req-grid">
            {requirements.map(r => {
              const linked = incidents.find(i => i.id === r.incidentId)
              const contact = r.onSiteContact || linked?.onSiteContact
              return (
                <div key={r.id} className="req-card">
                  <div className="card-header">
                    <strong>📦 {r.item.toUpperCase()}</strong>
                    <span className={r.status === 'Fulfilled' ? 'badge-verified' : 'status-tag'}>{r.status}</span>
                  </div>
                  <p>Progress: <strong>{r.fulfilledQty || 0} / {r.quantity}</strong> • Urgency: {r.urgency}</p>
                  {linked && <p className="muted-text">Incident: {linked.type} — {linked.description.slice(0, 70)}</p>}
                  {contact?.name ? (
                    <p className="contact-box">📞 On-Site Contact: <strong>{contact.name}</strong> ({contact.phone})</p>
                  ) : (
                    <p className="muted-text">No on-site contact listed</p>
                  )}
                  <div className="inline-form" style={{ marginTop: '0.6rem' }}>
                    <input type="number" min={1} value={pledgeQty[r.id] || 10}
                      onChange={e => setPledgeQty({ ...pledgeQty, [r.id]: +e.target.value })} />
                    <input type="text" placeholder="What are you bringing?" value={pledgeNote[r.id] || ''}
                      onChange={e => setPledgeNote({ ...pledgeNote, [r.id]: e.target.value })} />
                    <button type="button" className="btn-primary" disabled={r.status === 'Fulfilled'}
                      onClick={() => handleContribute(r)}>
                      {r.status === 'Fulfilled' ? 'Fulfilled' : 'Contribute'}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {tab === 'profile' && (
        <div className="panel-view">
          <form className="modal-content" onSubmit={handleSaveProfile}>
            <h3>👤 On-Site Contact &amp; Volunteer Profile</h3>
            {profSaved && <div className="badge-verified" style={{ padding: '0.5rem' }}>{profSaved}</div>}
            <label>Full Name</label>
            <input value={profName} onChange={e => setProfName(e.target.value)} required />
            <label>On-Site Phone Number</label>
            <input type="tel" placeholder="+91-98000-00000" value={profPhone} onChange={e => setProfPhone(e.target.value)} required />
            <label>Skills (comma-separated)</label>
            <input value={profSkills} onChange={e => setProfSkills(e.target.value)} />
            <button type="submit" className="btn-primary">Save On-Site Profile</button>
          </form>
        </div>
      )}

      {showForm && (
        <IncidentForm
          lat={pin?.lat || null}
          lng={pin?.lng || null}
          onClose={() => { setShowForm(false); setPin(null) }}
          onCreated={loadData}
        />
      )}

      {detailIncident && (
        <IncidentDetailModal
          incident={detailIncident}
          user={user}
          onClose={() => setDetailIncident(null)}
          onUpdated={loadData}
        />
      )}
    </div>
  )
}
