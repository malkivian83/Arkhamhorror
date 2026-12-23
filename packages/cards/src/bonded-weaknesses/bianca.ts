// RR: Bonded, Parley, Uses, Bearer, Victory Display, Leaves Play, Remember.
import { getInvestigator, registerEnemy } from '@lcg/engine'
import { ask, cardName, continuation, registerAdvancedCard } from '../advanced-tests/common'
const BIANCA = '10062'
const ENEMY = '10063'
const debt = (by: string) => 'owesBianca:' + by
registerAdvancedCard({
  code: BIANCA,
  abilities: (_s, a, by) =>
    a.exhausted || a.uses < 1
      ? []
      : [
          {
            key: a.id + ':parley',
            label: 'ability.biancaBorrow',
            params: { card: cardName(BIANCA) },
            target: { type: 'asset', id: a.id },
            actions: 1,
            provokes: false,
            parley: true,
            costs: [{ type: 'ExhaustAsset', asset: a.id }],
            then: ask(
              by,
              Array.from({ length: Math.min(5, a.uses) }, (_, n) => n + 1).map((n) => ({
                label: 'choice.biancaBorrow',
                params: { n },
                then: [
                  { type: 'SpendUses', asset: a.id, amount: n },
                  { type: 'GainResources', investigator: by, amount: n },
                  {
                    type: 'BeginSkillTest',
                    investigator: by,
                    source: a.id,
                    skill: 'agility',
                    difficulty: n,
                    kind: {
                      type: 'effect',
                      source: cardName(BIANCA),
                      onSuccess: [],
                      onFail: [continuation(BIANCA, by, 'betrayed', { asset: a.id, n })],
                      onFailEach: [],
                    },
                  },
                ],
              })),
              true,
            ),
          },
        ],
  effect: (s, by, step, d) => {
    const a = s.assets[String(d.asset)]
    const here = getInvestigator(s, by).location
    if (step !== 'betrayed') return []
    return [
      { type: 'Remember', key: debt(by), value: Number(d.n) },
      ...(here !== null
        ? [
            {
              type: 'SpawnBondedEnemy' as const,
              investigator: a?.originalOwner ?? by,
              code: ENEMY,
              location: here,
            },
          ]
        : []),
      ...(a ? [{ type: 'RemoveAssetFromGame' as const, asset: a.id }] : []),
    ]
  },
})
registerAdvancedCard({
  code: ENEMY,
  enemy: {
    kind: 'enemy',
    code: ENEMY,
    name: 'Bianca "Die Katz"',
    traits: ['Humanoid', 'Criminal', 'Socialite'],
    prey: { type: 'bearer', only: true },
    fight: 3,
    health: 3,
    evade: 3,
    damage: 2,
    horror: 0,
    keywords: ['hunter'],
  },
})
registerEnemy({
  code: ENEMY,
  shufflesWhenLeaving: true,
  abilities: (s, e, by) => {
    const owed = s.remembered?.[debt(by)]
    return owed === undefined || getInvestigator(s, by).resources < owed
      ? []
      : [
          {
            key: e.id + ':repay',
            label: 'ability.biancaRepay',
            params: { card: e.name, n: owed },
            target: { type: 'enemy', id: e.id },
            actions: 1,
            provokes: false,
            parley: true,
            costs: [{ type: 'SpendResources', investigator: by, amount: owed }],
            then: [{ type: 'EnemyToVictory', enemy: e.id, byOwnAbility: true }],
          },
        ]
  },
})
