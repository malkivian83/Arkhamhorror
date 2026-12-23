// RR: Play, Costs, As If, Ownership and Control, Activate, Out of Play.
import {
  canPlayByEffect,
  getInvestigator,
  investigatorsAt,
  playerCardDef,
  updateInvestigator,
  type Asset,
  type Choice,
  type GameState,
  type InvestigatorId,
  type Message,
} from '@lcg/engine'
import { cardName, continuation } from '../advanced-tests/common'
import { costlessAbilities } from '../extra-actions/register'

export const here = (s: GameState, by: InvestigatorId) => getInvestigator(s, by).location
/** Active investigators at the same location, the player included. */
export const together = (s: GameState, by: InvestigatorId) => {
  const at = here(s, by)
  return at === null ? [] : investigatorsAt(s, at).filter((i) => !i.eliminated)
}
export const isAsset = (code: string, ...traits: string[]) => {
  const def = playerCardDef(code)
  return def?.type === 'asset' && traits.some((t) => def.traits.includes(t))
}
export const unique = <T>(all: T[]) => [...new Set(all)]
type Price = { discount?: number; noCost?: boolean }
/** Whether the card could be played as if it were in that investigator's hand. */
export const playable = (s: GameState, by: InvestigatorId, code: string, price: Price = {}) =>
  canPlayByEffect(
    updateInvestigator(s, by, (i) => ({ ...i, hand: [code, ...i.hand] })),
    by,
    code,
    'hand',
    price.noCost,
    price.discount,
  )
type Zone = NonNullable<Extract<Message, { type: 'PlayCard' }>['borrowed']>['zone']
/** Play a card from the zone of its owner; `then` follows only if it was played. */
export const playFrom = (
  by: InvestigatorId,
  code: string,
  owner: InvestigatorId,
  zone: Zone,
  then: Message[] = [],
  price: Price = {},
): Message => ({
  type: 'PlayCard',
  investigator: by,
  code,
  borrowed: { owner, zone, then },
  ...(price.noCost ? { noCost: true } : {}),
  ...(price.discount ? { discount: price.discount } : {}),
})
/** A step that finds the asset just played by comparing with those already in play. */
export const afterEntry = (
  s: GameState,
  source: string,
  by: InvestigatorId,
  step: string,
  code: string,
  data: Record<string, string | number | boolean> = {},
) =>
  continuation(source, by, step, {
    ...data,
    played: code,
    previous: JSON.stringify(Object.keys(s.assets)),
  })
export const entered = (
  s: GameState,
  by: InvestigatorId,
  d: Record<string, string | number | boolean>,
): Asset | undefined => {
  const previous = JSON.parse(String(d.previous)) as string[]
  return Object.values(s.assets).find(
    (a) => a.owner === by && a.code === d.played && !previous.includes(a.id),
  )
}
export const skip: Choice = { label: 'choice.skip', then: [] }
export const card = (label: string, code: string, then: Message[]): Choice => ({
  label,
  params: { card: cardName(code) },
  then,
})

/** A card outside of play whose ability is resolved: it only exists for that ability. */
const lend = (s: GameState, by: string, code: string): Asset => ({
  id: 'virtual-' + s.nextId,
  code,
  owner: by,
  damage: 0,
  horror: 0,
  exhausted: false,
  uses: 0,
  virtual: true,
})
const withLent = (s: GameState, a: Asset): GameState => ({
  ...s,
  assets: { ...s.assets, [a.id]: a },
})
/** The abilities of a card in another zone, ignoring all costs. */
export const outside = (
  s: GameState,
  by: string,
  code: string,
  fast: boolean,
  after: Message[],
  only: (o: Choice) => boolean = () => true,
) => {
  const a = lend(s, by, code)
  return costlessAbilities(withLent(s, a), by, a, fast)
    .filter(only)
    .map((o): Choice => ({
      ...o,
      then: [
        { type: 'BeginVirtualAsset', asset: a },
        ...o.then,
        { type: 'EndVirtualAsset', asset: a.id },
        ...after,
      ],
    }))
}
