import { PutCommand } from '@aws-sdk/lib-dynamodb';
import { docClient, TABLE_NAME, geohash } from '../lib/db.js';

if (!TABLE_NAME) {
  console.error('Usage: TABLE_NAME=<your-dynamodb-table> npm run seed');
  process.exit(1);
}

const now = new Date().toISOString();

const incidents = [
  { id: 'seed-inc-1', type: 'flood', severity: 4, status: 'In Progress', verified: true, description: 'River embankment overflow near Bridge 4, evacuation underway', lat: 19.076, lng: 72.8777, onSiteContact: { name: 'Inspector Arjun Mehta', phone: '+91-90000-00001', notes: 'Staging at Bridge 4 Checkpost' } },
  { id: 'seed-inc-2', type: 'fire', severity: 5, status: 'Reported', verified: false, description: 'Industrial warehouse fire spreading to adjacent storage units', lat: 28.6139, lng: 77.209, onSiteContact: { name: 'Rohan Kapoor', phone: '+91-90000-00002', notes: 'Gate 2 East Wing' } },
  { id: 'seed-inc-3', type: 'medical', severity: 3, status: 'Acknowledged', verified: true, description: 'Field clinic urgently needs sterile water, bandages, and ORS', lat: 13.0827, lng: 80.2707, onSiteContact: { name: 'Dr. Kavitha Iyer', phone: '+91-90000-00003', notes: 'Community Hall Relief Camp' } },
  { id: 'seed-inc-4', type: 'earthquake', severity: 5, status: 'In Progress', verified: true, description: '6.1 magnitude tremor damaged multi-story residential block', lat: 23.0225, lng: 72.5714, onSiteContact: { name: 'Neha Patel', phone: '+91-90000-00004', notes: 'Sector 7 Assembly Point' } },
  { id: 'seed-inc-5', type: 'collapse', severity: 4, status: 'Reported', verified: false, description: 'Partial road bridge collapse blocking main highway access', lat: 12.9716, lng: 77.5946, onSiteContact: { name: 'Suresh Gowda', phone: '+91-90000-00005', notes: 'North Approach Barrier' } },
].map(i => ({
  pk: `INCIDENT#${i.id}`, sk: 'METADATA', ...i,
  reportedBy: 'seed-script', createdAt: now, updatedAt: now,
  gsi1pk: i.type, gsi1sk: String(i.severity), gsi2pk: i.status, gsi2sk: now, gsi3pk: geohash(i.lat, i.lng),
}));

const volunteers = [
  { userId: 'seed-vol-1', name: 'Dr. Ananya Rao', skills: ['medical', 'triage'], phone: '+91-90000-00006', lat: 19.082, lng: 72.881 },
  { userId: 'seed-vol-2', name: 'Vikram Singh', skills: ['rescue', 'transport'], phone: '+91-90000-00007', lat: 28.62, lng: 77.215 },
  { userId: 'seed-vol-3', name: 'Meera Nair', skills: ['supplies', 'logistics'], phone: '+91-90000-00008', lat: 13.09, lng: 80.265 },
].map(v => ({
  pk: `USER#${v.userId}`, sk: 'PROFILE', ...v,
  isAvailable: true, createdAt: now, updatedAt: now, gsi3pk: geohash(v.lat, v.lng),
}));

const supplyRequests = [
  { id: 'seed-req-1', item: 'water', quantity: 200, fulfilledQty: 40, urgency: 'high', incidentId: 'seed-inc-1', lat: 19.076, lng: 72.8777, onSiteContact: { name: 'Inspector Arjun Mehta', phone: '+91-90000-00001' } },
  { id: 'seed-req-2', item: 'medical-kit', quantity: 50, fulfilledQty: 10, urgency: 'high', incidentId: 'seed-inc-3', lat: 13.0827, lng: 80.2707, onSiteContact: { name: 'Dr. Kavitha Iyer', phone: '+91-90000-00003' } },
].map(r => ({
  pk: `SUPPLY_REQ#${r.id}`, sk: 'METADATA', ...r, contributions: [],
  status: 'Open', createdAt: now, gsi4pk: r.item, gsi4sk: 'Open', gsi3pk: geohash(r.lat, r.lng),
}));

const supplyOffers = [
  { id: 'seed-offer-1', item: 'water', quantity: 300, description: 'Bottled drinking water pallets', lat: 19.1, lng: 72.89 },
  { id: 'seed-offer-2', item: 'medical-kit', quantity: 75, description: 'Trauma & first-aid kits', lat: 13.07, lng: 80.26 },
].map(o => ({
  pk: `SUPPLY_OFFER#${o.id}`, sk: 'METADATA', ...o,
  status: 'Open', createdAt: now, gsi4pk: o.item, gsi4sk: 'Open', gsi3pk: geohash(o.lat, o.lng),
}));

async function main() {
  const items = [...incidents, ...volunteers, ...supplyRequests, ...supplyOffers];
  await Promise.all(items.map(Item => docClient.send(new PutCommand({ TableName: TABLE_NAME, Item }))));
  console.log(`Seeded ${items.length} items (${incidents.length} incidents, ${volunteers.length} volunteers, ${supplyRequests.length} requests, ${supplyOffers.length} offers) into ${TABLE_NAME}.`);
  console.log('\nMeasure p95 latency (replace <API_URL> and <JWT_TOKEN>):');
  console.log('  hey -n 200 -c 10 -H "Authorization: <JWT_TOKEN>" "<API_URL>/incidents"');
  console.log('  hey -n 200 -c 10 -H "Authorization: <JWT_TOKEN>" "<API_URL>/volunteers"');
}

main().catch(err => { console.error(err); process.exit(1); });
