// RR: Bonded, Additional Costs, Fast abilities, Base Value, Prey (Bearer), Retaliate, Set Aside.
import { getInvestigator, setAsideCards, type EnemyCard } from '@lcg/engine'
import { ask, cardName, registerAdvancedCard } from '../advanced-tests/common'
import { basicAbilityOptions } from '../basic-abilities/register'
import { take } from './common'
const HOUND = '06282'
const BEAST = '06283'
registerAdvancedCard({
  code: HOUND,
  canPlay: (s, by) => setAsideCards(s, by, BEAST, true).length > 0,
  additionalPlayCosts: (_s, by) => [take(by, BEAST, 1, 'deck')],
  abilities: (state, self, investigator) =>
    state.activeTurn !== investigator || state.skillTest
      ? []
      : (['fight', 'investigate'] as const).flatMap((action) =>
          basicAbilityOptions(
            HOUND,
            { action, actions: 0, cost: ['exhaust'] },
            { state, self, investigator },
          ).map((o) => ({
            ...o,
            provokes: false,
            then: o.then.map((m) => (m.type === 'BeginSkillTest' ? { ...m, baseSkill: 5 } : m)),
          })),
        ),
})
const beast: EnemyCard = {
  kind: 'enemy',
  code: BEAST,
  name: 'Unbound Beast',
  traits: ['Monster', 'Extradimensional', 'Tindalos'],
  prey: { type: 'bearer' },
  fight: 3,
  health: 3,
  evade: 3,
  damage: 1,
  horror: 1,
  keywords: ['hunter', 'retaliate'],
}
registerAdvancedCard({
  code: BEAST,
  enemy: beast,
  revelation: (s, by) => {
    const hounds = Object.values(s.assets).filter(
      (a) => a.code === HOUND && getInvestigator(s, a.owner).location !== null,
    )
    if (!hounds.length) return [{ type: 'SetAsideWeakness', investigator: by, code: BEAST }]
    return ask(
      by,
      hounds.map((a) => ({
        label: 'choice.setAsideHound',
        params: { card: cardName(HOUND), name: getInvestigator(s, a.owner).name },
        target: { type: 'asset', id: a.id },
        then: [
          {
            type: 'SetAsidePlayerCards',
            investigator: a.originalOwner ?? a.owner,
            codes: [],
            assets: [a.id],
          },
          {
            type: 'SpawnEnemy',
            card: beast,
            location: getInvestigator(s, a.owner).location!,
            engageWith: a.owner,
            owner: by,
          },
        ],
      })),
    )
  },
})
