// RR After, Attacks, Max. One reaction key for every copy in this attack window.
import { registerPlayerCard } from '@lcg/engine'
import { cardName } from '../dunwich-pilot/effects'
const code = '08079'
registerPlayerCard({
  code,
  canPlay: () => false,
  handReactions: (_s, t, by) =>
    t.type === 'afterEnemyAttack' && t.investigator === by && t.takenWithoutAlly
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
                effect: [{ type: 'DrawCards', investigator: by, amount: t.takenWithoutAlly }],
              },
            ],
          },
        ]
      : [],
})
