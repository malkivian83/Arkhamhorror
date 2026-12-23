import { resolvingCopy } from './event-copy-source'
import { playerCardBehavior, playerCardDef } from './content'
import { canPlayByEffect } from './actions'
import { recordRemovedBonded } from './bonded'
// RR: Event cards remain in limbo until their effects finish resolving.
import {
  actualDiscardIndex,
  discardLocked,
  getInvestigator,
  push,
  updateInvestigator,
} from './state'
export { actualDiscard } from './state'
import type { GameState, Message } from './types'

export function pendingEvent(s: GameState, by: string, code: string, id?: string) {
  return s.resolvingPlayerEvents?.find(
    (f) => f.id === id && f.investigator === by && f.code === code && f.provisional,
  )
}

export function eventDiscardIndex(
  s: GameState,
  by: string,
  code: string,
  id?: string,
  source?: string,
): number {
  const frame = s.resolvingPlayerEvents?.find(
    (f) => f.id === id && f.investigator === by && f.code === code,
  )
  if (frame && (source === code || source === playerCardDef(code)?.name))
    return frame.provisional ? getInvestigator(s, by).discard.lastIndexOf(code) : -1
  return actualDiscardIndex(s, by, code)
}

export function eventMovementBlocked(
  s: GameState,
  by: string,
  code: string,
  id?: string,
  source?: string,
): boolean {
  return (
    discardLocked(s, by) &&
    !(
      (pendingEvent(s, by, code, id) || resolvingCopy(s, by, code, id)) &&
      (source === code || source === playerCardDef(code)?.name)
    )
  )
}

/** Keep a resolving physical event distinct from older copies and nested event plays. */
export function settleResolvingEvents(
  before: GameState,
  after: GameState,
  message: Message,
): GameState {
  if (
    ![
      'RemoveFromDiscard',
      'ShufflePlayedEvent',
      'EventToVictory',
      'AttachPlayerCardToEnemy',
      'AttachEventToLocation',
      'AttachEventToAsset',
      'PutEventIntoPlay',
      'SealToken',
      'DiscardToHand',
    ].includes(message.type)
  )
    return after
  if (message.type === 'DiscardToHand' && !message.playedEvent) return after
  if (!message.eventCopy || !after.resolvingPlayerEvents?.length) return after
  const frame = after.resolvingPlayerEvents.find((f) => f.id === message.eventCopy && f.provisional)
  if (
    !frame ||
    (message.effectSource !== frame.code &&
      message.effectSource !== playerCardDef(frame.code)?.name)
  )
    return after
  const count = (s: GameState) =>
    getInvestigator(s, frame.investigator).discard.filter((c) => c === frame.code).length
  if (count(after) >= count(before)) return after
  const attached = frame.afterPlay ? newAttachment(before, after, frame.code) : undefined
  return {
    ...after,
    resolvingPlayerEvents: after.resolvingPlayerEvents.map((f) =>
      f.id === frame.id ? { ...f, provisional: false, ...(attached ? { attached } : {}) } : f,
    ),
  }
}

type Frame = NonNullable<GameState['resolvingPlayerEvents']>[number]

function newAttachment(before: GameState, after: GameState, code: string): Frame['attached'] {
  const added = (
    now: Record<string, { code: string }> | undefined,
    old: Record<string, unknown> | undefined,
  ) => Object.entries(now ?? {}).find(([id, x]) => x.code === code && !old?.[id])?.[0]
  const treachery = added(after.treacheries, before.treacheries)
  if (treachery) return { zone: 'treachery', id: treachery }
  const location = added(after.locationAttachments, before.locationAttachments)
  if (location) return { zone: 'location', id: location }
  const asset = added(after.assets, before.assets)
  if (asset) return { zone: 'asset', id: asset }
  const host = Object.values(after.assets).find(
    (a) => (a.upgrades?.length ?? 0) > (before.assets[a.id]?.upgrades?.length ?? 0),
  )
  return host ? { zone: 'upgrade', id: host.id } : undefined
}

/** Move a resolved event to the destination fixed by the effect that allowed its play. */
export function finishPlayedEvent(state: GameState, frame: Frame): GameState {
  const { afterPlay, attached, code, investigator } = frame
  if (!afterPlay) return state
  if (frame.provisional) {
    const at = getInvestigator(state, investigator).discard.lastIndexOf(code)
    if (at < 0) return state
    const taken = updateInvestigator(state, investigator, (i) => ({
      ...i,
      discard: i.discard.filter((_, n) => n !== at),
    }))
    if (afterPlay.type === 'remove') return recordRemovedBonded(taken, investigator, code)
    const host = state.assets[afterPlay.asset]
    // It stays in the discard pile if the asset left play or already holds another card.
    if (!host || host.owner !== investigator || host.storedCards?.length) return state
    return {
      ...taken,
      assets: {
        ...taken.assets,
        [host.id]: { ...host, storedCards: [{ code, owner: investigator }] },
      },
    }
  }
  // FAQ (Eldritch Tongue): an attached event is removed once its attachment has resolved.
  if (afterPlay.type !== 'remove' || !attached) return state
  const index = (state.assets[attached.id]?.upgrades ?? []).map((u) => u.code).lastIndexOf(code)
  const leave: Message | undefined =
    attached.zone === 'treachery'
      ? state.treacheries[attached.id] && { type: 'DiscardTreachery', treachery: attached.id }
      : attached.zone === 'location'
        ? state.locationAttachments?.[attached.id] && {
            type: 'DiscardLocationAttachment',
            attachment: attached.id,
          }
        : attached.zone === 'asset'
          ? state.assets[attached.id] && { type: 'DiscardAsset', asset: attached.id }
          : index >= 0
            ? { type: 'DiscardUpgrade', asset: attached.id, index }
            : undefined
  return leave ? push(state, leave, { type: 'RemoveFromDiscard', investigator, code }) : state
}

/** The resolved card, taken from where it rests and held as if it were in hand. */
function asIfInHand(
  s: GameState,
  by: string,
  code: string,
  from: 'discard' | 'deck',
): GameState | undefined {
  const at =
    from === 'discard'
      ? discardLocked(s, by)
        ? -1
        : actualDiscardIndex(s, by, code)
      : getInvestigator(s, by).deck.at(-1) === code
        ? getInvestigator(s, by).deck.length - 1
        : -1
  return at < 0
    ? undefined
    : updateInvestigator(s, by, (i) => ({
        ...i,
        [from]: i[from].filter((_, n) => n !== at),
        hand: [...i.hand, code],
      }))
}

export function canReplayEvent(
  s: GameState,
  by: string,
  code: string,
  from: 'discard' | 'deck',
): boolean {
  const held = asIfInHand(s, by, code, from)
  return !!held && !!playerCardBehavior(code)?.play && canPlayByEffect(held, by, code, 'hand')
}

export function replayEvent(s: GameState, m: Extract<Message, { type: 'ReplayEvent' }>): GameState {
  const held = asIfInHand(s, m.investigator, m.code, m.from)
  if (!held || !canReplayEvent(s, m.investigator, m.code, m.from)) return s
  return push(held, {
    type: 'PlayCard',
    investigator: m.investigator,
    code: m.code,
    from: 'hand',
    byEffect: true,
    noOpportunity: true,
  })
}
