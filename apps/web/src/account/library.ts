import { shallowRef } from 'vue'
import type { CloudDocument, CloudMetadata, DocumentKind, DocumentWrite } from '@lcg/shared'
import { canonical, openSession, SESSION_KEY } from '@lcg/saves'
import type { DeckList } from '@lcg/cards'
import { account, api, ApiError, recoverAccountSession } from './api'
import { accountStorage, discardGuest, guestValue, onLocalChange, tabStorage } from './storage'

export interface LibraryDocument extends CloudDocument {
  dirty: boolean
  operation: DocumentWrite | null
  conflict: boolean
}
export const documents = shallowRef<LibraryDocument[]>([])
export const syncStatus = shallowRef('saving')
export const syncError = shallowRef('')
const records = new Map<string, LibraryDocument>()
let running = false,
  stopped = false,
  loaded = false
let flushing: Promise<void> | undefined
let timer: ReturnType<typeof setTimeout> | undefined
let unsubscribe: (() => void) | undefined
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T
const refresh = () => {
  documents.value = [...records.values()].map(clone)
}
function schedule() {
  if (stopped) return
  clearTimeout(timer)
  timer = setTimeout(() => {
    void flush()
  }, 800)
}
function pending() {
  return [...records.values()].some((d) => d.dirty || d.operation)
}

/** Keep in-flight writes stable in memory until the server acknowledges them. */
export function flush(): Promise<void> {
  return (flushing ??= runFlush().finally(() => {
    flushing = undefined
  }))
}
/** The server refused this document itself: retrying it unchanged cannot succeed. */
const isRejection = (error: unknown): error is ApiError =>
  error instanceof ApiError && [400, 413, 422].includes(error.status)
async function runFlush() {
  if (running || stopped || !account.value.user || !pending()) return
  running = true
  let rejected = ''
  try {
    await recoverAccountSession()
    for (const record of records.values()) {
      if (record.conflict || (!record.dirty && !record.operation)) continue
      syncStatus.value = 'saving'
      if (!record.operation) {
        record.operation = {
          kind: record.kind,
          name: record.name,
          payload: clone(record.payload),
          archived: record.archived,
          deleted: record.deleted,
          revision: record.revision,
          operationId: crypto.randomUUID(),
        }
        record.dirty = false
      }
      const sent = record.operation
      try {
        const result = await api<{ revision: number }>(`/library/${record.id}`, 'PUT', sent)
        if (result?.revision !== sent.revision + 1) throw new ApiError('network', 0)
        if (stopped) return
        record.revision = result.revision
        record.operation = null
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) {
          record.conflict = true
          continue
        }
        if (isRejection(error)) {
          // Nothing was stored. Rebuild the write from the latest local copy next time, and
          // let the other documents through meanwhile.
          record.operation = null
          record.dirty = true
          rejected ||= error.code
          continue
        }
        throw error
      }
    }
    syncStatus.value = [...records.values()].some((d) => d.conflict)
      ? 'conflict'
      : rejected
        ? 'error'
        : pending()
          ? 'pending'
          : 'saved'
    syncError.value = rejected
    // A rejected document waits for the next change instead of being resent in a loop.
    if (syncStatus.value === 'pending') schedule()
  } catch (error) {
    syncError.value = error instanceof ApiError ? error.code : 'internal'
    syncStatus.value = syncError.value === 'network' ? 'offline' : 'error'
    if (syncStatus.value === 'offline') {
      clearTimeout(timer)
      timer = setTimeout(() => {
        void flush()
      }, 15000)
    }
  } finally {
    running = false
    refresh()
  }
}

export async function saveDocument(
  kind: DocumentKind,
  name: string,
  payload: unknown,
  id?: string,
) {
  const owner = account.value.user?.id
  if (!owner || stopped) return
  if (!loaded) throw new ApiError('network', 0)
  const documentId = id ?? crypto.randomUUID()
  let record = records.get(documentId)
  if (!record) {
    record = {
      id: documentId,
      kind,
      name,
      payload,
      revision: 0,
      updatedAt: Date.now(),
      archived: false,
      deleted: false,
      dirty: true,
      operation: null,
      conflict: false,
    }
    records.set(documentId, record)
  } else {
    record.name = name
    record.payload = clone(payload)
    record.updatedAt = Date.now()
    record.dirty = true
  }
  refresh()
  syncStatus.value = record.conflict ? 'conflict' : 'pending'
  schedule()
  return documentId
}
function activeId() {
  return accountStorage.getItem('active-save')
}
/**
 * The open adventure is remembered in this tab so a reload reopens it, but it only
 * reaches the library when the player saves it. `id` is the library entry it was
 * opened from or saved to, and `base` the server revision the copy builds on: while
 * the server has not gone past it, the copy holds changes that were not saved.
 */
interface TabAdventure {
  id: string | null
  base: number
  payload: unknown
}
const unreadableKey = () => `lcg:unreadable-adventure:${account.value.user?.id}`
/** The open adventure has changes that are not in the library. */
export const unsavedGame = shallowRef(false)
const tabKey = () => `lcg:active-adventure:${account.value.user?.id}`
/** `raw`: the payload already serialized, to avoid stringifying a whole game again. */
function rememberAdventure(id: string | null, base: number, payload: unknown, raw?: string) {
  const value: TabAdventure = { id, base, payload }
  tabStorage((storage) => {
    try {
      storage.setItem(
        tabKey(),
        raw === undefined
          ? JSON.stringify(value)
          : `{"id":${JSON.stringify(id)},"base":${base},"payload":${raw}}`,
      )
    } catch {
      // Full: the reload reopens the library copy, without the latest changes.
      storage.setItem(tabKey(), JSON.stringify({ id, base: -1, payload: null }))
    }
  })
}
const baseRevision = (record: LibraryDocument) =>
  record.operation ? record.operation.revision + 1 : record.revision
export function newAdventure() {
  accountStorage.removeItem('active-save')
  tabStorage((storage) => storage.removeItem(tabKey()))
  unsavedGame.value = false
}
const isEmpty = (value: { campaign?: unknown; state?: unknown }) => !value.campaign && !value.state
/** Keep the open adventure in this tab; the library only changes with `saveGame`. */
/** Canonical text of each library payload, computed once instead of on every decision. */
const canonicalPayloads = new WeakMap<object, string>()
function canonicalPayload(payload: unknown) {
  if (typeof payload !== 'object' || payload === null) return canonical(payload)
  let text = canonicalPayloads.get(payload)
  if (text === undefined) canonicalPayloads.set(payload, (text = canonical(payload)))
  return text
}
export function trackGame(raw: string) {
  const value = JSON.parse(raw)
  if (isEmpty(value)) {
    newAdventure()
    return
  }
  const id = activeId()
  const record = id ? records.get(id) : undefined
  unsavedGame.value = !record || canonicalPayload(record.payload) !== canonical(value)
  rememberAdventure(id, record ? baseRevision(record) : -1, value, raw)
}
/** Save the open adventure to the library, as a new entry the first time. */
export async function saveGame(raw: string) {
  const value = JSON.parse(raw)
  if (isEmpty(value)) return
  // Assign before the async write so repeated saves cannot create duplicate entries.
  const id = activeId() ?? crypto.randomUUID()
  accountStorage.setItem('active-save', id)
  const name = records.get(id)?.name ?? value.campaign?.id ?? value.state.scenarioId
  await saveDocument('campaign', name, value, id)
  const record = records.get(id)
  if (record && activeId() === id) {
    rememberAdventure(id, baseRevision(record), value)
    unsavedGame.value = false
  }
  await flush()
}
async function trackDecks(raw: string) {
  if (!loaded) throw new ApiError('network', 0)
  const decks = JSON.parse(raw) as DeckList[]
  const owned = [...records.values()].filter((d) => d.kind === 'deck' && !d.deleted)
  for (const deck of decks) {
    const existing = owned.find((d) => (d.payload as DeckList).id === deck.id)
    if (!existing || JSON.stringify(existing.payload) !== JSON.stringify(deck))
      await saveDocument('deck', deck.name, deck, existing?.id)
  }
  for (const old of owned)
    if (!decks.some((d) => d.id === (old.payload as DeckList).id))
      await editMetadata(old.id, { deleted: true })
}
export async function editMetadata(
  id: string,
  change: { name?: string; archived?: boolean; deleted?: boolean },
) {
  const record = records.get(id)
  if (!record) return
  Object.assign(record, change, { dirty: true, updatedAt: Date.now() })
  syncStatus.value = record.conflict ? 'conflict' : 'pending'
  refresh()
  schedule()
  const wasActive = change.deleted && activeId() === id
  if (wasActive) {
    newAdventure()
    accountStorage.removeItem(SESSION_KEY)
  }
  return !!wasActive
}
/** Documents downloaded at once: one by one, a long library delayed every start. */
const PARALLEL_DOWNLOADS = 6
/** The rest of the library, still arriving after the start (see `initializeLibrary`). */
let remaining: Promise<void> = Promise.resolve()
export async function refreshLibrary(initial = false) {
  await remaining
  const list = await api<{ documents: CloudMetadata[] }>('/library')
  await download(list.documents, initial)
  settleLibrary()
}
/** Decks and the open adventure are needed to start; other campaigns arrive meanwhile. */
async function startLibrary() {
  const list = await api<{ documents: CloudMetadata[] }>('/library')
  const open = tabStorage((storage) => {
    const raw = storage.getItem(tabKey())
    return raw ? (JSON.parse(raw) as TabAdventure).id : null
  })
  const needed = (d: CloudMetadata) => d.kind !== 'campaign' || d.id === open
  await download(list.documents.filter(needed), true)
  settleLibrary()
  const others = list.documents.filter((d) => !needed(d))
  if (!others.length) return
  remaining = download(others, true)
    .then(refresh)
    .catch((error: unknown) => {
      // Opening the library asks for whatever is missing again.
      if (stopped) return
      syncStatus.value = 'offline'
      syncError.value = error instanceof ApiError ? error.code : 'internal'
    })
}
async function download(list: CloudMetadata[], initial: boolean) {
  const queue = [...list]
  let failed = false
  const worker = async () => {
    for (let next = queue.shift(); next && !failed && !stopped; next = queue.shift())
      await receive(next, initial).catch((error) => {
        failed = true
        throw error
      })
  }
  await Promise.all(Array.from({ length: PARALLEL_DOWNLOADS }, worker))
}
async function receive(remote: CloudMetadata, initial: boolean) {
  const local = records.get(remote.id)
  if (local?.dirty || local?.operation || local?.conflict) return
  if (local && local.revision === remote.revision) return
  if (!initial && local && activeId() === remote.id) {
    local.conflict = true
    syncStatus.value = 'conflict'
    return
  }
  if (remote.deleted) {
    if (local) {
      Object.assign(local, remote)
    }
    return
  }
  const doc = await api<CloudDocument>(`/library/${remote.id}`)
  if (stopped) return
  const latest = records.get(doc.id)
  if (latest?.dirty || latest?.operation || latest?.conflict) return
  const record: LibraryDocument = {
    ...doc,
    dirty: false,
    operation: null,
    conflict: false,
  }
  records.set(doc.id, record)
}
function settleLibrary() {
  loaded = true
  syncError.value = ''
  if ([...records.values()].some((d) => d.conflict)) syncStatus.value = 'conflict'
  else if (!pending()) syncStatus.value = 'saved'
  restoreWorkingDecks()
  refresh()
}
export async function resolveConflict(id: string, keepLocal: boolean, copyName?: string) {
  const record = records.get(id)
  if (!record) return
  if (keepLocal && !record.deleted) {
    const name = (copyName ?? `${record.name} (copy)`).slice(0, 160)
    const payload =
      record.kind === 'deck'
        ? { ...(record.payload as DeckList), id: crypto.randomUUID(), name }
        : record.payload
    await saveDocument(record.kind, name, payload)
  }
  const remote = await api<CloudDocument>(`/library/${id}`).catch((error) => {
    if (error instanceof ApiError && error.status === 404) return null
    throw error
  })
  if (remote) Object.assign(record, remote)
  else record.deleted = true
  record.operation = null
  record.dirty = false
  record.conflict = false
  refresh()
  // The working copy is not silently overwritten. Reopen the desired campaign from the library.
  const wasActive = activeId() === id
  if (wasActive) {
    newAdventure()
    accountStorage.removeItem(SESSION_KEY)
  }
  restoreWorkingDecks()
  schedule()
  return wasActive
}
export async function activateCampaign(id: string, load: (raw: string) => boolean) {
  await flush()
  await refreshLibrary()
  const record = records.get(id)
  if (!record || record.deleted || record.conflict) return false
  const raw = JSON.stringify(record.payload)
  openSession(raw)
  accountStorage.setItem('active-save', id)
  rememberAdventure(id, record.revision, record.payload)
  unsavedGame.value = false
  return load(raw)
}
/** Reopen the adventure this tab had open, keeping the changes that were not saved. */
function reopenAdventure() {
  const saved = tabStorage((storage) => {
    const raw = storage.getItem(tabKey())
    return raw ? (JSON.parse(raw) as TabAdventure) : null
  })
  if (!saved) return
  const record = saved.id ? records.get(saved.id) : undefined
  if ((saved.id && (!record || record.deleted)) || (!record && saved.payload == null)) {
    newAdventure()
    return
  }
  const local =
    saved.payload != null &&
    (!record ||
      (saved.base >= record.revision && canonical(saved.payload) !== canonical(record.payload)))
  const open = (payload: unknown, unsaved: boolean) => {
    const raw = JSON.stringify(payload)
    try {
      openSession(raw)
    } catch {
      return false
    }
    if (record) accountStorage.setItem('active-save', record.id)
    accountStorage.setItem(SESSION_KEY, raw)
    unsavedGame.value = unsaved
    return true
  }
  if (local) {
    if (open(saved.payload, true)) return
    // Changes that exist only here: set them aside before anything else uses the tab copy.
    const raw = JSON.stringify(saved)
    tabStorage((storage) => {
      storage.removeItem(tabKey())
      storage.setItem(unreadableKey(), raw)
    })
    syncStatus.value = 'error'
    syncError.value = 'invalid_save'
  }
  if (record && open(record.payload, false)) {
    rememberAdventure(record.id, record.revision, record.payload)
    return
  }
  newAdventure()
  // Left as the working copy so that the game reports it; the library keeps its own entry.
  accountStorage.setItem(SESSION_KEY, JSON.stringify(local ? saved.payload : record!.payload))
}
function restoreWorkingDecks() {
  const live = [...records.values()].filter((d) => !d.deleted)
  accountStorage.setItem(
    'lcg:decks',
    JSON.stringify(live.filter((d) => d.kind === 'deck').map((d) => d.payload)),
  )
  accountStorage.setItem(
    'lcg:rewards',
    JSON.stringify([
      ...new Set(live.filter((d) => d.kind === 'rewards').flatMap((d) => d.payload as string[])),
    ]),
  )
}
export async function initializeLibrary() {
  if (!account.value.user) return
  stopped = false
  unsubscribe?.()
  unsubscribe = onLocalChange((kind, raw) => {
    if (kind === 'game') {
      trackGame(raw)
      return
    }
    const task =
      kind === 'decks'
        ? trackDecks(raw)
        : saveDocument(
            'rewards',
            'Rewards',
            JSON.parse(raw),
            [...records.values()].find((d) => d.kind === 'rewards')?.id,
          )
    void task.catch((error) => {
      syncError.value = error instanceof ApiError ? error.code : 'internal'
      syncStatus.value = syncError.value === 'network' ? 'offline' : 'error'
    })
  })
  try {
    await startLibrary()
    reopenAdventure()
  } catch (error) {
    syncStatus.value = 'offline'
    syncError.value = error instanceof ApiError ? error.code : 'internal'
  }
}
export async function stopLibrary() {
  stopped = true
  clearTimeout(timer)
  unsubscribe?.()
  unsubscribe = undefined
  await flushing
  await remaining
  remaining = Promise.resolve()
  newAdventure()
  loaded = false
  records.clear()
  accountStorage.clear()
  refresh()
}

/** A guest's game and decks still kept in this tab, offered to the account that signs in. */
export const guestWork = shallowRef<{ game: boolean; decks: number } | null>(null)
function readGuest() {
  const decks = JSON.parse(guestValue('lcg:decks') ?? '[]') as DeckList[]
  const raw = guestValue(SESSION_KEY)
  const game = raw ? openSession(raw).data : null
  return { decks, game: game && !isEmpty(game) ? game : null }
}
export function findGuestWork() {
  guestWork.value = null
  if (!account.value.user) return
  try {
    const { decks, game } = readGuest()
    if (game || decks.length) guestWork.value = { game: !!game, decks: decks.length }
  } catch {
    // Unreadable in this version: there is nothing to offer.
  }
}
/** One id per tab, so retrying after a failed save cannot duplicate the adventure. */
const guestGameId = crypto.randomUUID()
/** Copies the guest's work into the account; the tab copy goes only once the server has it. */
export async function adoptGuest(): Promise<boolean> {
  const { decks, game } = readGuest()
  const ids: string[] = []
  if (game) {
    const name = game.campaign?.id ?? game.state!.scenarioId
    ids.push((await saveDocument('campaign', name, game, guestGameId))!)
  }
  for (const deck of decks) {
    const same = [...records.values()].find(
      (d) => d.kind === 'deck' && !d.deleted && (d.payload as DeckList).id === deck.id,
    )
    ids.push(same?.id ?? (await saveDocument('deck', deck.name, deck))!)
  }
  restoreWorkingDecks()
  // A write already under way does not include these documents: go round again.
  await flush()
  await flush()
  if (ids.some((id) => !records.get(id) || records.get(id)!.dirty || records.get(id)!.operation))
    return false
  dismissGuest()
  return true
}
export function dismissGuest() {
  discardGuest()
  guestWork.value = null
}
