// RR: Ownership and Control, Play, Costs, Leaves Play, Set Aside, Out of Play.
import { canPlayByEffect, cardCost, spendableFor } from './actions'
import { playerCardDef } from './content'
import { discardLocked, getInvestigator, push, updateInvestigator } from './state'
import type { CardCode, GameState, InvestigatorId, Message } from './types'

type Play = Extract<Message, { type: 'PlayCard' }>
type Borrowed = NonNullable<GameState['borrowedCards']>[number]

const without = <T>(all: T[], at: number) => all.filter((_, n) => n !== at)
const record = (s: GameState, borrowedCards: Borrowed[]): GameState => {
  const { borrowedCards: _old, ...rest } = s
  return borrowedCards.length ? { ...rest, borrowedCards } : rest
}

/** Cards set aside that any investigator may play as if they were in hand (Black Market). */
export const marketCards = (s: GameState): { code: CardCode; owner: InvestigatorId }[] =>
  s.market ?? []

/** Take the card from its owner's zone and play it as if it were in the player's hand. */
export function prepareBorrowedPlay(s: GameState, m: Play): GameState | undefined {
  if (m.from || m.fromDeck || m.fromStored || m.borrowId) return undefined
  const player = getInvestigator(s, m.investigator)
  let source = m.borrowed
  if (!source) {
    const offered = marketCards(s).find((c) => c.code === m.code)
    if (!offered) return undefined
    source = { owner: offered.owner, zone: 'market' }
    if (player.hand.includes(m.code))
      return push(s, {
        type: 'Ask',
        investigator: player.id,
        question: {
          kind: 'chooseOne',
          prompt: 'prompt.storedSource',
          alwaysAsk: true,
          choices: [
            { label: 'choice.playFromHand', then: [{ ...m, from: 'hand' }] },
            { label: 'choice.playFromMarket', then: [{ ...m, borrowed: source }] },
          ],
        },
      })
  }
  const { owner, zone } = source
  let taken = s
  if (zone === 'hand') {
    const at = getInvestigator(s, owner).hand.indexOf(m.code)
    if (at < 0) return s
    taken = updateInvestigator(s, owner, (i) => ({ ...i, hand: without(i.hand, at) }))
  } else if (zone === 'deck') {
    const at = getInvestigator(s, owner).deck.indexOf(m.code)
    if (at < 0) return s
    taken = updateInvestigator(s, owner, (i) => ({ ...i, deck: without(i.deck, at) }))
  } else if (zone === 'discard') {
    if (discardLocked(s, owner)) return s
    const at = getInvestigator(s, owner).discard.lastIndexOf(m.code)
    if (at < 0) return s
    taken = updateInvestigator(s, owner, (i) => ({ ...i, discard: without(i.discard, at) }))
  } else if (zone === 'market') {
    const at = marketCards(s).findIndex((c) => c.code === m.code && c.owner === owner)
    if (at < 0) return s
    taken = { ...s, market: without(marketCards(s), at) }
  }
  const projected = updateInvestigator(taken, player.id, (i) => ({
    ...i,
    hand: [m.code, ...i.hand],
  }))
  const { borrowed: _source, ...play } = m
  // A reaction already checked its own conditions when it was offered.
  const legal = m.effect
    ? m.noCost ||
      cardCost(projected, player.id, m.code, m.discount) <=
        spendableFor(projected, player.id, m.code)
    : canPlayByEffect(
        projected,
        player.id,
        m.code,
        'hand',
        m.noCost,
        m.discount,
        m.additionalActionsPaid,
        !m.modifiersResolved,
        m.asFast,
      )
  if (!legal) return s
  const id = 'borrowed-' + s.nextId
  return push(
    record({ ...projected, nextId: s.nextId + 1 }, [
      ...(s.borrowedCards ?? []),
      {
        id,
        code: m.code,
        owner,
        holder: player.id,
        zone,
        played: false,
        ...(source.then ? { then: source.then } : {}),
      },
    ]),
    {
      ...play,
      from: 'hand',
      borrowId: id,
      ...(m.effect ? {} : { byEffect: true }),
      ...(owner === player.id ? {} : { originalOwner: owner }),
    },
    { type: 'SettleBorrowedPlay', id },
  )
}

export const markBorrowedPlayed = (s: GameState, id: string): GameState =>
  record(
    s,
    (s.borrowedCards ?? []).map((b) => (b.id === id ? { ...b, played: true } : b)),
  )

/** A card that could not be paid for after all returns to the zone it came from. */
export function settleBorrowedPlay(s: GameState, id: string): GameState {
  const b = s.borrowedCards?.find((x) => x.id === id)
  if (!b) return s
  const rest = s.borrowedCards!.filter((x) => x !== b)
  if (b.played) {
    // Assets keep their owner in play; an own card needs no tracking.
    const settled =
      playerCardDef(b.code)?.type === 'asset' || b.owner === b.holder ? record(s, rest) : s
    return b.then ? push(settled, ...b.then) : settled
  }
  const at = getInvestigator(s, b.holder).hand.indexOf(b.code)
  const returned =
    at < 0 ? s : updateInvestigator(s, b.holder, (i) => ({ ...i, hand: without(i.hand, at) }))
  return record(
    at < 0 || b.zone === 'collection'
      ? returned
      : b.zone === 'market'
        ? { ...returned, market: [...marketCards(returned), { code: b.code, owner: b.owner }] }
        : updateInvestigator(returned, b.owner, (i) =>
            b.zone === 'deck'
              ? { ...i, deck: [...i.deck, b.code] }
              : b.zone === 'discard'
                ? { ...i, discard: [...i.discard, b.code] }
                : { ...i, hand: [...i.hand, b.code] },
          ),
    rest,
  )
}

const ZONES = ['hand', 'discard', 'deck'] as const
/** RR Ownership: whichever zone a borrowed event ends in, it is its owner's. */
export function settleBorrowedCards(
  before: GameState,
  after: GameState,
  message: Message,
): GameState {
  if (!after.borrowedCards?.length || message.type === 'SettleBorrowedPlay') return after
  let next = after
  for (const b of after.borrowedCards) {
    if (!b.played || playerCardDef(b.code)?.type === 'asset') continue
    const resolving = (s: GameState) =>
      (s.resolvingPlayerEvents ?? []).filter(
        (f) => f.provisional && f.investigator === b.holder && f.code === b.code,
      ).length
    const count = (s: GameState, zone: (typeof ZONES)[number]) =>
      s.investigators.find((i) => i.id === b.holder)?.[zone].filter((c) => c === b.code).length ?? 0
    const total = (s: GameState) => ZONES.reduce((n, z) => n + count(s, z), 0) - resolving(s)
    if (total(after) <= total(before)) continue
    const zone = ZONES.find((z) => count(after, z) > count(before, z)) ?? 'discard'
    next = updateInvestigator(next, b.holder, (i) => ({
      ...i,
      [zone]: without(i[zone], i[zone].lastIndexOf(b.code)),
    }))
    if (!getInvestigator(next, b.owner).eliminated)
      next = updateInvestigator(next, b.owner, (i) => ({ ...i, [zone]: [...i[zone], b.code] }))
    next = record(
      next,
      (next.borrowedCards ?? []).filter((x) => x.id !== b.id),
    )
  }
  const exiled = after.exiled ?? []
  if (exiled.length > (before.exiled ?? []).length) {
    const last = exiled.at(-1)!
    const b = next.borrowedCards?.find(
      (x) => x.holder === last.investigator && x.code === last.code,
    )
    if (b)
      next = record(
        { ...next, exiled: [...exiled.slice(0, -1), { ...last, investigator: b.owner }] },
        next.borrowedCards!.filter((x) => x !== b),
      )
  }
  return next
}

/** "At the start of the next investigation phase": the rest go back to their owners' decks. */
export function returnMarketCards(s: GameState): GameState {
  if (!s.market) return s
  const { market, ...rest } = s
  let next: GameState = rest
  const owners = [...new Set(market.map((c) => c.owner))].filter(
    (id) => !getInvestigator(s, id).eliminated,
  )
  for (const owner of owners)
    next = updateInvestigator(next, owner, (i) => ({
      ...i,
      deck: [...i.deck, ...market.filter((c) => c.owner === owner).map((c) => c.code)],
    }))
  return owners.length
    ? push(next, ...owners.map((investigator): Message => ({ type: 'ShuffleDeck', investigator })))
    : next
}
