// RR: Placing Clues, Card Abilities, Ownership and Control; weaknesses use their printed type.
import { allPlayerCardDefs } from './content'
import { messageSource } from './effect-source'
import { push } from './state'
import type { GameState, Message } from './types'
/** Observe physical clue placement, including costs, rather than pool additions or clue spending. */
export function observePlayerCluePlacement(
  before: GameState,
  after: GameState,
  m: Message,
): GameState {
  let by: string | undefined,
    location: string | undefined,
    previous = 0,
    current = 0
  if (m.type === 'PlaceCluesOnLocation') {
    const old = before.investigators.find((i) => i.id === m.investigator),
      now = after.investigators.find((i) => i.id === m.investigator)
    if (!old || !now || old.location === null) return after
    by = old.id
    location = old.location
    previous = old.clues
    current = now.clues
  } else if (m.type === 'MoveClues' && m.to.type === 'location') {
    location = m.to.id
    const from = m.from
    if (from.type === 'investigator') {
      const old = before.investigators.find((i) => i.id === from.id),
        now = after.investigators.find((i) => i.id === from.id)
      if (!old || !now || old.location !== location) return after
      by = old.id
      previous = old.clues
      current = now.clues
    } else if (from.type === 'asset') {
      const a = before.assets[from.id]
      if (!a) return after
      const owner = before.investigators.find((i) => i.id === a.owner)
      if (owner?.location !== location) return after
      by = a.owner
      previous = a.clues ?? 0
      current = after.assets[a.id]?.clues ?? 0
    }
  }
  if (!by || !location) return after
  const amount = Math.min(
    previous - current,
    (after.locations[location]?.clues ?? 0) - (before.locations[location]?.clues ?? 0),
  )
  if (amount <= 0) return after
  const source = messageSource(before, m)
  if (
    !source ||
    !allPlayerCardDefs().some(
      (c) => !['enemy', 'treachery'].includes(c.type) && (c.code === source || c.name === source),
    )
  )
    return after
  // Reuse the placement window so Press Pass and Notes can resolve in either order.
  if (m.type === 'PlaceCluesOnLocation') {
    const index = after.queue.findIndex(
      (q) =>
        q.type === 'Forced' &&
        q.trigger.type === 'afterCluesSpentOrPlaced' &&
        q.trigger.investigator === by &&
        q.trigger.amount === amount,
    )
    if (index < 0) return after
    return {
      ...after,
      queue: after.queue.map((q, i) =>
        i === index && q.type === 'Forced' && q.trigger.type === 'afterCluesSpentOrPlaced'
          ? { ...q, trigger: { ...q.trigger, playerCardPlacement: location } }
          : q,
      ),
    }
  }
  return push(after, {
    type: 'Forced',
    trigger: {
      type: 'afterCluesSpentOrPlaced',
      investigator: by,
      amount,
      playerCardPlacement: location,
    },
  })
}
