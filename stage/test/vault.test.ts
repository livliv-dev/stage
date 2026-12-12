// An imported character is kept in this browser's IndexedDB (src/vault.ts keep) for next time. When it can't be (the
// storage full, a private window with no IndexedDB), keep says so instead of swallowing it: the import is on the stage
// from memory, and the add card or the drop says it won't be there after a reload (library.ts Pick unsaved).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { keep } from '../src/vault'

const files = new Map([['model.vrm', new Blob(['vrm'])]])

test('no IndexedDB at all (some private windows): keep fails', async () => {
  assert.equal(typeof indexedDB, 'undefined')
  await assert.rejects(keep({ key: 'k1', name: 'Nana', at: 1, format: 'vrm' }, files))
})

test('the storage full: keep fails with the browser\'s QuotaExceededError', async () => {
  const quota = new DOMException('The quota has been exceeded.', 'QuotaExceededError')
  const puts: unknown[] = []
  const store = { put: (value: unknown) => { puts.push(value); return {} } }
  const db = { objectStoreNames: { contains: () => true }, transaction: () => {
    const tx: { objectStore: () => typeof store; error: DOMException | null; onabort?: () => void; oncomplete?: () => void } = { objectStore: () => store, error: null }
    setTimeout(() => { tx.error = quota; tx.onabort?.() })
    return tx
  } }
  ;(globalThis as { indexedDB?: unknown }).indexedDB = { open: () => {
    const request: { result?: unknown; onsuccess?: () => void } = {}
    setTimeout(() => { request.result = db; request.onsuccess?.() })
    return request
  } }
  try {
    await assert.rejects(keep({ key: 'k2', name: 'Nana', at: 2, format: 'vrm' }, files), (error) => error === quota)
    assert.equal(puts.length, 1, 'it was tried')
  } finally { delete (globalThis as { indexedDB?: unknown }).indexedDB }
})
