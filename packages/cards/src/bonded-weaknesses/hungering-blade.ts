// RR: Bonded, Additional Costs, Weakness, Attach To, Modifiers (variable quantities), Limits.
import { registerTreachery, setAsideCards } from '@lcg/engine'
import { registerBasicAsset } from '../basic-abilities/register'
import { cardName, mayParticipate, option } from '../advanced-tests/common'
import { take } from './common'
const BLADE = '06018'
const BLOODLUST = '06019'
registerBasicAsset(
  BLADE,
  [
    {
      action: 'fight',
      extraDamage: 1,
      onSuccess: ({ self }, enemy) => [
        {
          type: 'AfterCurrentSkillTest',
          then: [
            {
              type: 'IfEnemyDefeated',
              enemy: enemy!.id,
              then: [{ type: 'AddUses', asset: self.id, amount: 1 }],
            },
          ],
        },
      ],
    },
  ],
  () => ({
    canPlay: (s, by) => setAsideCards(s, by, BLOODLUST, true).length >= 3,
    additionalPlayCosts: (_s, by) => [take(by, BLOODLUST, 3, 'deck')],
    // The number of attached copies is counted continuously, also after one leaves mid-attack.
    skillModifier: (_s, a, t) =>
      t.source === a.id && t.kind.type === 'fight'
        ? (a.storedCards ?? []).filter((c) => c.code === BLOODLUST).length
        : 0,
    testOptions: (s, t, a) => {
      const index = (a.storedCards ?? []).findIndex((c) => c.code === BLOODLUST)
      const key = a.id + ':bloodlust'
      return t.source !== a.id ||
        t.kind.type !== 'fight' ||
        index < 0 ||
        t.usedAbilities?.includes(key) ||
        !mayParticipate(s, a.owner, t)
        ? []
        : [
            {
              ...option(a, [
                { type: 'MarkTestAbility', key },
                { type: 'ShuffleStoredIntoDeck', asset: a.id, index },
                { type: 'AdjustAttackDamage', amount: 1 },
              ]),
              label: 'ability.bloodlust',
              params: { card: cardName(BLOODLUST) },
            },
          ]
    },
  }),
)
registerTreachery({
  code: BLOODLUST,
  revelation: (s, by, self) => {
    const blade = Object.values(s.assets).find((a) => a.code === BLADE)
    return blade && blade.uses >= 2
      ? [
          { type: 'SpendUses', asset: blade.id, amount: 2 },
          { type: 'StoreTreachery', treachery: self.id, asset: blade.id },
        ]
      : [
          { type: 'TakeDamage', investigator: by, damage: 0, horror: 1 },
          { type: 'ShuffleTreacheryIntoDeck', treachery: self.id },
        ]
  },
})
