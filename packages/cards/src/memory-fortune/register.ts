// RR Copy, costs, max per game, cancellation and exile.
import { actualDiscard, discardLocked, playerCardDef, type GameState } from '@lcg/engine'
import { registerAdvancedCard, cardName, mayParticipate } from '../advanced-tests/common'
const eligible = (s: GameState) =>
  s.phase !== 'setup' &&
  !s.scenarioDoomCancellations?.includes('05237') &&
  s.queue.some(
    (m) =>
      (m.type === 'PlaceDoom' ||
        m.type === 'PlaceDoomOnEnemy' ||
        m.type === 'PlaceLocationTokens') &&
      m.doomWindowResolved &&
      (m.type === 'PlaceLocationTokens' ? (m.doom ?? 0) : m.amount) > 0,
  )
export function registerMemoryFortune(code: string) {
  if (code === '03306') {
    registerAdvancedCard({
      code,
      copyFromDiscard: true,
      copyEvents: (s, by) =>
        mayParticipate(s, by)
          ? s.investigators.flatMap((i) =>
              i.eliminated || discardLocked(s, i.id)
                ? []
                : actualDiscard(s, i.id).filter((c) => {
                    const d = playerCardDef(c)
                    return d?.type === 'event' && d.traits.includes('Insight')
                  }),
            )
          : [],
    })
    return
  }
  if (code !== '05237') throw Error(code)
  registerAdvancedCard({
    code,
    observesScenarioDoom: true,
    canPlay: eligible,
    handReactions: (s, t, by) =>
      t.type === 'whenScenarioDoom' && eligible(s)
        ? [
            {
              key: code,
              investigator: by,
              label: 'ability.playCard',
              params: { card: cardName(code) },
              target: { type: 'hand', code },
              then: [
                {
                  type: 'PlayCard',
                  investigator: by,
                  code,
                  effect: [
                    { type: 'CancelScenarioDoom', code },
                    { type: 'ExileCard', investigator: by, code, playedEvent: true },
                  ],
                },
              ],
            },
          ]
        : [],
  })
}
