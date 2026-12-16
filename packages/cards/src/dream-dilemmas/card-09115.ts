// RR Dilemma, Revelation. The same row is chosen for every investigator.
import { activeInvestigators, registerPlayerCard } from '@lcg/engine'
import { ask, cardName } from '../dunwich-pilot/effects'
registerPlayerCard({
  code: '09115',
  dilemma: true,
  canPlay: () => false,
  revelation: (s, by) => {
    const players = activeInvestigators(s)
    const count = Math.min(3, Math.max(0, ...players.map((i) => i.deck.length)))
    return ask(
      by,
      Array.from({ length: count }, (_, index) => ({
        label: 'choice.dreamPile',
        params: {
          n: index + 1,
          cards: players
            .flatMap((i) => (i.deck[index] ? [i.name + ' · ' + cardName(i.deck[index]!)] : []))
            .join(' / '),
        },
        then: [{ type: 'ChooseRevealedPile' as const, index, count: 3 }],
      })),
      true,
    )
  },
})
