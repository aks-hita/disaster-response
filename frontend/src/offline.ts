import { createIncident, createSupplyOffer, createSupplyRequest, getPhotoUploadUrl } from './api'

export interface OutboxItem {
  id: string
  kind: 'incident' | 'supply_request' | 'supply_offer'
  payload: Record<string, unknown>
  photos?: string[] // compressed JPEG data URLs
  reqItem?: { item: string; quantity: number; urgency: string; onSiteContact?: unknown }
  createdAt: string
}

const DB_NAME = 'crisismesh-offline'
const STORE = 'outbox'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' })
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function getOutbox(): Promise<OutboxItem[]> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly').objectStore(STORE).getAll()
    tx.onsuccess = () => resolve(tx.result || [])
    tx.onerror = () => reject(tx.error)
  })
}

export async function queueOfflineAction(item: Omit<OutboxItem, 'id' | 'createdAt'>) {
  const db = await openDb()
  const record: OutboxItem = { ...item, id: crypto.randomUUID(), createdAt: new Date().toISOString() }
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put(record)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

export async function removeOutboxItem(id: string) {
  const db = await openDb()
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).delete(id)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

export async function compressImage(file: File, maxDim = 1024, quality = 0.7): Promise<string> {
  const img = await createImageBitmap(file)
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(img.width * scale)
  canvas.height = Math.round(img.height * scale)
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', quality)
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  return (await fetch(dataUrl)).blob()
}

export async function flushOutbox(): Promise<{ synced: number; remaining: number }> {
  const items = await getOutbox()
  let synced = 0
  for (const item of items) {
    try {
      if (item.kind === 'incident') {
        const inc = await createIncident(item.payload)
        if (item.photos?.length) {
          await Promise.all(item.photos.map(async (dataUrl) => {
            const { uploadUrl } = await getPhotoUploadUrl(inc.id)
            const blob = await dataUrlToBlob(dataUrl)
            await fetch(uploadUrl, { method: 'PUT', body: blob, headers: { 'Content-Type': 'image/jpeg' } })
          })).catch(() => {})
        }
        if (item.reqItem) {
          await createSupplyRequest({
            ...item.reqItem, incidentId: inc.id,
            lat: item.payload.lat, lng: item.payload.lng,
          }).catch(() => {})
        }
      } else if (item.kind === 'supply_request') {
        await createSupplyRequest(item.payload)
      } else if (item.kind === 'supply_offer') {
        await createSupplyOffer(item.payload)
      }
      await removeOutboxItem(item.id)
      synced++
    } catch {
      break // stop flushing if network drops mid-sync
    }
  }
  return { synced, remaining: items.length - synced }
}

export async function exportOutboxJson(): Promise<string> {
  const items = await getOutbox()
  return JSON.stringify(items, null, 2)
}

export async function importOutboxJson(jsonText: string): Promise<number> {
  const parsed = JSON.parse(jsonText)
  if (!Array.isArray(parsed)) throw new Error('Invalid bundle format')
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    const store = tx.objectStore(STORE)
    for (const item of parsed) {
      if (item?.kind && item?.payload) {
        store.put({ ...item, id: item.id || crypto.randomUUID(), createdAt: item.createdAt || new Date().toISOString() })
      }
    }
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
  return parsed.length
}
