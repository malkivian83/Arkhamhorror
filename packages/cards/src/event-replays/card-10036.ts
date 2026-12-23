import { registerBasicAsset } from '../basic-abilities/register'
import { BLADE, fastSwap, swap } from './valusia'
// Each charge spent gives +2 skill value and +1 damage (official Spanish wording).
registerBasicAsset(
  BLADE,
  [1, 2, 3].map((n) => ({
    action: 'fight' as const,
    skills: ['combat' as const, 'willpower' as const],
    key: ':' + n,
    label: 'ability.valusiaFight',
    params: { n },
    modifier: 2 * n,
    extraDamage: n,
    available: ({ self }) => self.uses >= n,
    extraCosts: ({ self }) => [{ type: 'SpendUses' as const, asset: self.id, amount: n }],
  })),
  () => ({ fastOptions: swap }),
  (_code, { state, self }) => fastSwap(state, self),
)
