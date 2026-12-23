// RR: Heal, Uses, Reaction opportunities, Skill Tests, Delayed Effects, Permanent.
import {
  assetVitals,
  enemiesAt,
  getInvestigator,
  healableBy,
  investigatorsAt,
  playerCardDef,
  testMargin,
  type Asset,
  type Choice,
  type GameState,
  type HealTarget,
  type Message,
} from '@lcg/engine'
import { ask, cardName, continuation, option, registerAdvancedCard } from '../advanced-tests/common'

const KIT = '09056'
const ANATOMY = '09058'
const SANCTIFICATION = '09123'

const people = (s: GameState, by: string) => {
  const at = getInvestigator(s, by).location
  return at === null ? [] : investigatorsAt(s, at)
}
const assetsHere = (s: GameState, by: string) => {
  const near = people(s, by).map((i) => i.id)
  return Object.values(s.assets).filter((a) => near.includes(a.owner))
}
const kitTargets = (s: GameState, a: Asset): Choice[] => [
  ...people(s, a.owner)
    .filter((i) => healableBy(s, a.owner, i, 'damage'))
    .map((i): Choice => ({
      label: 'choice.investigator',
      params: { name: i.name },
      target: { type: 'investigator', id: i.id },
      then: [{ type: 'Heal', investigator: i.id, damage: 3, horror: 0, healer: a.owner }],
    })),
  ...assetsHere(s, a.owner)
    .filter((x) => x.damage > 0 && playerCardDef(x.code)?.traits.includes('Ally'))
    .map((x): Choice => ({
      label: 'choice.card',
      params: { card: cardName(x.code) },
      target: { type: 'asset', id: x.id },
      then: [{ type: 'HealAsset', asset: x.id, damage: 3, horror: 0, healer: a.owner }],
    })),
]
registerAdvancedCard({
  code: KIT,
  observesHealing: true,
  abilities: (s, a, by) => {
    const targets = by === a.owner ? kitTargets(s, a) : []
    return targets.length
      ? [
          {
            key: a.id + ':heal',
            label: 'ability.surgicalHeal',
            params: { card: cardName(KIT) },
            target: { type: 'asset', id: a.id },
            actions: 2,
            provokes: true,
            then: ask(by, targets),
          },
        ]
      : []
  },
  reactions: (_s, t, a) =>
    t.type !== 'whenHealsDamage' || t.healer !== a.owner || a.uses < 1
      ? []
      : [
          {
            ...option(
              a,
              [
                { type: 'SpendUses', asset: a.id, amount: 1 },
                { type: 'AdjustPendingHeal', damage: 1 },
              ],
              ':kit',
            ),
            label: 'ability.surgicalMore',
          },
          {
            ...option(
              a,
              [
                { type: 'SpendUses', asset: a.id, amount: 1 },
                { type: 'DrawCards', investigator: a.owner, amount: 1 },
                { type: 'Heal', investigator: a.owner, damage: 0, horror: 1, healer: a.owner },
              ],
              ':kit',
            ),
            label: 'ability.surgicalDraw',
          },
        ],
})

/** Cards at your location that can be healed or dealt damage. */
function subjects(s: GameState, by: string): { target: HealTarget; name: string }[] {
  const at = getInvestigator(s, by).location
  if (at === null) return []
  return [
    ...people(s, by).map((i) => ({
      target: { type: 'investigator' as const, id: i.id },
      name: i.name,
    })),
    ...assetsHere(s, by)
      .filter((a) => {
        const v = assetVitals(a, s)
        return v.health !== undefined || v.sanity !== undefined
      })
      .map((a) => ({ target: { type: 'asset' as const, id: a.id }, name: cardName(a.code) })),
    ...enemiesAt(s, at)
      .filter((e) => !e.hasNoStats)
      .map((e) => ({ target: { type: 'enemy' as const, id: e.id }, name: e.name })),
  ]
}
registerAdvancedCard({
  code: ANATOMY,
  abilities: (s, a, by) => {
    const options = by === a.owner ? subjects(s, by) : []
    return options.length
      ? [
          {
            key: a.id + ':study',
            label: 'ability.studyAnatomy',
            params: { card: cardName(ANATOMY) },
            target: { type: 'asset', id: a.id },
            actions: 1,
            provokes: true,
            then: ask(
              by,
              options.map(({ target, name }) => ({
                label: 'choice.studyCard',
                params: { card: name },
                target,
                then: [
                  {
                    type: 'BeginSkillTest',
                    investigator: by,
                    source: a.id,
                    skill: 'intellect',
                    difficulty: 1,
                    kind: {
                      type: 'effect',
                      source: cardName(ANATOMY),
                      onSuccess: [continuation(ANATOMY, by, 'studied', { ...target })],
                      onFail: [],
                      onFailEach: [],
                    },
                  },
                ],
              })),
            ),
          },
        ]
      : []
  },
  effect: (s, by, step, d) => {
    const points = s.skillTest ? Math.min(6, testMargin(s.skillTest)) : 0
    if (step !== 'studied' || points <= 0) return []
    const target = { type: d.type, id: String(d.id) } as HealTarget
    const split = (heal: number, damage: number): Message[] => [
      ...(heal || (damage && target.type !== 'enemy')
        ? [
            {
              type: 'StudyCard' as const,
              target,
              heal,
              damage: target.type === 'enemy' ? 0 : damage,
            },
          ]
        : []),
      ...(damage && target.type === 'enemy'
        ? [
            {
              type: 'AddEnemyModifier' as const,
              enemy: target.id,
              modifier: { source: ANATOMY, until: 'round' as const, nextDamage: damage },
            },
          ]
        : []),
    ]
    // Each point is one choice; neither bonus goes beyond +3.
    return ask(
      by,
      Array.from({ length: points + 1 }, (_, heal) => ({ heal, damage: points - heal }))
        .filter((x) => x.heal <= 3 && x.damage <= 3)
        .map((x) => ({ label: 'choice.anatomySplit', params: x, then: split(x.heal, x.damage) })),
    )
  },
})

registerAdvancedCard({
  code: SANCTIFICATION,
  permanent: {},
  storesExcessHealing: true,
  testOptions: (_s, t, a) => {
    const used = (t.usedAbilities ?? []).filter((k) => k.startsWith(a.id + ':offering')).length
    return t.investigator !== a.owner || a.uses < 1 || used >= 2
      ? []
      : [
          {
            ...option(a, [
              { type: 'MarkTestAbility', key: a.id + ':offering' + used },
              { type: 'SpendUses', asset: a.id, amount: 1 },
              { type: 'BoostSkillTest', amount: 2 },
            ]),
            label: 'ability.spendOffering',
          },
        ]
  },
})
