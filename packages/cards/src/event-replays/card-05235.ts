import { actualDiscard, canPlayByEffect, playerCardBehavior, playerCardDef } from '@lcg/engine'
import type { GameState } from '@lcg/engine'
import { ask, cardName, continuation, registerAdvancedCard } from '../advanced-tests/common'
const code = '05235'
const playable = (s: GameState, by: string) =>
  [...new Set(actualDiscard(s, by))].filter((c) => {
    const def = playerCardDef(c)
    return (
      def?.type === 'event' &&
      def.traits.some((t) => t === 'Spell' || t === 'Insight') &&
      !!playerCardBehavior(c)?.play &&
      canPlayByEffect(s, by, c, 'discard', false, 1)
    )
  })
registerAdvancedCard({
  code,
  abilities: (s, a, by) =>
    a.exhausted || !playable(s, by).length
      ? []
      : [
          {
            key: a.id + ':vermis',
            label: 'ability.advancedTest',
            params: { card: cardName(code) },
            target: { type: 'asset', id: a.id },
            actions: 1,
            provokes: true,
            costs: [
              { type: 'ExhaustAsset', asset: a.id },
              { type: 'PlaceDoomOnAsset', asset: a.id, amount: 1 },
            ],
            then: [continuation(code, by, 'play')],
          },
        ],
  effect: (s, by, step) =>
    step !== 'play'
      ? []
      : ask(
          by,
          playable(s, by).map((c) => ({
            label: 'choice.takeCard',
            params: { card: cardName(c) },
            then: [
              {
                type: 'PlayCard',
                investigator: by,
                code: c,
                from: 'discard',
                byEffect: true,
                noOpportunity: true,
                discount: 1,
                afterPlay: { type: 'remove' },
              },
            ],
          })),
          true,
        ),
})
