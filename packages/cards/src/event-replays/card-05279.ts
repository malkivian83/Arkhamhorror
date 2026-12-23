import { getInvestigator, playerCardDef } from '@lcg/engine'
import type { Asset, GameState, ReactionOption } from '@lcg/engine'
import {
  ask,
  cardName,
  continuation,
  mayParticipate,
  option,
  registerAdvancedCard,
} from '../advanced-tests/common'
const code = '05279'
const spells = (s: GameState, by: string) =>
  [...new Set(getInvestigator(s, by).hand)].filter((c) => {
    const def = playerCardDef(c)
    return def?.type === 'event' && !def.weakness && def.traits.includes('Spell')
  })
/** The attached event keeps its place while it is being played. */
const occupied = (s: GameState, a: Asset) =>
  !!a.storedCards?.length ||
  !!s.resolvingPlayerEvents?.some(
    (f) => f.afterPlay?.type === 'store' && f.afterPlay.asset === a.id,
  )
const options = (s: GameState, a: Asset): ReactionOption[] =>
  !occupied(s, a) && spells(s, a.owner).length && mayParticipate(s, a.owner)
    ? [option(a, [continuation(code, a.owner, 'attach', { asset: a.id })], ':attach')]
    : []
registerAdvancedCard({
  code,
  playsStoredCards: true,
  exhaustToPlayStored: true,
  storedUseCost: 1,
  keepsPlayedStored: true,
  storedLimit: 1,
  fastOptions: options,
  abilities: (s, a) => options(s, a).map((o) => ({ ...o, actions: 0, provokes: false })),
  effect: (s, by, step, d) => {
    const a = s.assets[String(d.asset)]
    return step !== 'attach' || !a || occupied(s, a)
      ? []
      : ask(
          by,
          spells(s, by).map((c) => ({
            label: 'choice.takeCard',
            params: { card: cardName(c) },
            then: [
              { type: 'StorePlayerCard', asset: a.id, investigator: by, code: c, from: 'hand' },
            ],
          })),
          true,
        )
  },
})
