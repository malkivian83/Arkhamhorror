// RR 1.4 and FAQ 2.0, First Watch.
import { registerPlayerCard } from '@lcg/engine'
import { cardName } from '../dunwich-pilot/effects'
const code = '06110'
registerPlayerCard({
  code,
  canPlay: () => false,
  handReactions: (s, t, by) =>
    t.type === 'whenMythosEncounterStepBegins' &&
    !s.noEncounterDeck &&
    s.encounterDeck.length > 0 &&
    s.queue.some((m) => m.type === 'MythosEncounterStep')
      ? [
          {
            key: 'hand:' + code,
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
                  { type: 'SkipMythosEncounterStep' },
                  { type: 'DealEncounterCards', investigator: by },
                ],
              },
            ],
          },
        ]
      : [],
})
