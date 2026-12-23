import {
  enemiesAt,
  getInvestigator,
  immuneToPlayerCards,
  type AbilityOption,
  type Asset,
  type GameState,
  type InvestigatorId,
} from '@lcg/engine'
import { cardName, registerAdvancedCard } from '../advanced-tests/common'
import { EYES, fastSwap, swap } from './valusia'
const parley = (s: GameState, a: Asset, by: InvestigatorId): AbilityOption[] => {
  const here = getInvestigator(s, by).location
  return here === null
    ? []
    : enemiesAt(s, here)
        .filter((e) => !immuneToPlayerCards(e))
        .map((e) => ({
          key: a.id + ':parley:' + e.id,
          label: 'ability.valusiaParley',
          params: { card: cardName(EYES), enemy: e.name },
          target: { type: 'enemy' as const, id: e.id },
          actions: 1,
          provokes: false,
          parley: true,
          then: [
            {
              type: 'AddEnemyModifier' as const,
              enemy: e.id,
              modifier: { source: EYES, until: 'round' as const, skillBonus: 1 },
            },
            { type: 'AddUses' as const, asset: a.id, amount: 1 },
          ],
        }))
}
registerAdvancedCard({
  code: EYES,
  fastOptions: swap,
  abilities: (s, a, by) => [...parley(s, a, by), ...fastSwap(s, a)],
})
