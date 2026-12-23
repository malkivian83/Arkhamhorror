// RR: Bonded, Additional Costs, Attach To, Facedown, Prey, Hunter, Set Aside.
import { registerEnemy, setAsideCards } from '@lcg/engine'
import { cardName, option, registerAdvancedCard } from '../advanced-tests/common'
import { take } from './common'
const CRYSTALLIZER = '06024'
const GUARDIAN = '06025'
registerAdvancedCard({
  code: CRYSTALLIZER,
  observesEventPlay: true,
  replaysEvents: true,
  commitsStoredCards: true,
  storedLimit: 5,
  canPlay: (s, by) => setAsideCards(s, by, GUARDIAN, true).length > 0,
  additionalPlayCosts: (_s, by) => [take(by, GUARDIAN, 1, 'deck')],
  reactions: (_s, t, a) =>
    t.type === 'afterEventPlayed' &&
    t.investigator === a.owner &&
    t.resting === 'discard' &&
    (a.storedCards?.length ?? 0) < 5
      ? [
          {
            ...option(a, [
              {
                type: 'StorePlayerCard',
                asset: a.id,
                investigator: a.owner,
                code: t.code,
                from: 'discard',
              },
            ]),
            label: 'ability.attachPlayedEvent',
            params: { card: cardName(a.code), event: cardName(t.code) },
          },
        ]
      : [],
})
registerAdvancedCard({
  code: GUARDIAN,
  enemy: {
    kind: 'enemy',
    code: GUARDIAN,
    name: 'Guardian of the Crystallizer',
    traits: ['Monster'],
    prey: { type: 'onlyWithAsset', code: CRYSTALLIZER },
    fight: 3,
    health: 3,
    evade: 3,
    damage: 1,
    horror: 1,
    keywords: ['hunter'],
  },
})
registerEnemy({ code: GUARDIAN, entersExhausted: true, setAsideWithoutAsset: CRYSTALLIZER })
