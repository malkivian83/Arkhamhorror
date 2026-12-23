// RR: Fight, Ownership and Control, Attach To, Leaves Play, Uses, Instead, Costs, X.
import {
  attackDamage,
  attackBlocked,
  enemiesAt,
  enemyFight,
  getInvestigator,
  investigatorsAt,
  placedLocation,
  type AbilityOption,
  type Asset,
  type GameState,
  type Message,
  type PlacedAsset,
} from '@lcg/engine'
import { ask, cardName, continuation, registerAdvancedCard } from '../advanced-tests/common'
import { skillValue } from '../basic-events/register'
import { registerBasicAsset } from '../basic-abilities/register'
import { attackable } from '../dunwich-pilot/effects'
import { costlessAbilities } from '../extra-actions/register'
import { isFight } from './common'

const takeControl = (p: PlacedAsset, by: string): Message => ({
  type: 'TakeControlOfPlaced',
  placed: p.id,
  investigator: by,
  noSlot: false,
})
const fightWith = (
  s: GameState,
  a: Asset,
  by: string,
  modifier: (enemy: string) => number,
  extraDamage: number,
  onSuccess: (enemy: string) => Message[],
  onFail: (enemy: string) => Message[] = () => [],
): AbilityOption[] =>
  attackable(s, by).map((e) => ({
    key: a.id + ':fight',
    label: 'ability.fightWith',
    params: { card: cardName(a.code), enemy: e.name },
    target: { type: 'enemy', id: e.id },
    actions: 1,
    provokes: false,
    then: [
      {
        type: 'BeginSkillTest',
        investigator: by,
        source: a.id,
        skill: 'combat',
        modifier: modifier(e.id),
        difficulty: e.fight,
        kind: {
          type: 'fight',
          enemy: e.id,
          extraDamage,
          onSuccess: onSuccess(e.id),
          onFail: onFail(e.id),
        },
      },
    ],
  }))

const PITCHFORK = '10110'
registerAdvancedCard({
  code: PITCHFORK,
  abilities: (s, a, by) =>
    fightWith(
      s,
      a,
      by,
      () => 1,
      2,
      () => [continuation(PITCHFORK, by, 'stick', { asset: a.id })],
    ),
  effect: (s, by, step, d) => {
    const location = getInvestigator(s, by).location
    return step === 'stick' && location !== null && s.assets[String(d.asset)]
      ? [
          {
            type: 'ReleaseAsset',
            asset: String(d.asset),
            placement: { type: 'location', location },
            owned: true,
          },
        ]
      : []
  },
  placedAbilities: (_s, p, by) =>
    p.originalOwner
      ? [
          {
            key: p.id + ':take',
            label: 'ability.takeControl',
            params: { card: cardName(PITCHFORK) },
            actions: 1,
            provokes: true,
            then: [takeControl(p, by)],
          },
        ]
      : [],
})

const HATCHET = '10117'
registerAdvancedCard({
  code: HATCHET,
  abilities: (s, a, by) => {
    const land = (enemy: string) => continuation(HATCHET, by, 'land', { asset: a.id, enemy })
    return fightWith(
      s,
      a,
      by,
      (enemy) => skillValue(s, by, 'agility', { type: 'fight', enemy }),
      1,
      (enemy) => [
        { type: 'IfEnemyDefeated', enemy, then: [{ type: 'DiscardAsset', asset: a.id }] },
        land(enemy),
      ],
      (enemy) => [land(enemy)],
    )
  },
  effect: (s, _by, step, d) =>
    step === 'land' && s.assets[String(d.asset)] && s.enemies[String(d.enemy)]
      ? [
          {
            type: 'ReleaseAsset',
            asset: String(d.asset),
            placement: { type: 'enemy', enemy: String(d.enemy) },
            owned: true,
          },
        ]
      : [],
  placedReactions: (s, t, p) => {
    // The defeated enemy has left its location, where the card waits for this reaction.
    const at = placedLocation(s, p)
    if (t.type !== 'enemyDefeated' || !p.originalOwner || at === null) return []
    if (at !== t.enemy.location || p.placement.type !== 'location') return []
    return investigatorsAt(s, at)
      .filter((i) => !i.eliminated)
      .map((i) => ({
        key: p.id + ':take:' + i.id,
        investigator: i.id,
        label: 'ability.takeControl',
        params: { card: cardName(HATCHET) },
        then: [takeControl(p, i.id)],
      }))
  },
})

const lastShot = (s: GameState, a: Asset): Message[] => {
  const attacks = costlessAbilities(s, a.owner, a, false).filter(isFight)
  return attacks.length ? ask(a.owner, [...attacks, { label: 'choice.skip', then: [] }], true) : []
}
for (const [code, modifier, entry] of [
  ['11022', 1, false],
  ['11032', 2, true],
] as const)
  registerBasicAsset(code, [{ action: 'fight', cost: ['use'], modifier, extraDamage: 1 }], () => ({
    whenLeavesPlay: lastShot,
    ...(entry
      ? {
          reactions: (s, t, a) => {
            if (t.type !== 'afterAssetEntersPlay' || t.asset !== a.id) return []
            return costlessAbilities(s, a.owner, a, false)
              .filter(isFight)
              .map((o, n) => ({
                key: a.id + ':entry:' + n,
                investigator: a.owner,
                label: o.label,
                ...(o.params ? { params: o.params } : {}),
                ...(o.target ? { target: o.target } : {}),
                then: o.then,
              }))
          },
        }
      : {}),
  }))

const GATLING = '11064'
const MOST = 6
registerAdvancedCard({
  code: GATLING,
  abilities: (s, a, by) =>
    a.uses < 1
      ? []
      : attackable(s, by)
          .filter((e) => !attackBlocked(s, by, e, GATLING))
          .map((e) => ({
            key: a.id + ':fight',
            label: 'ability.fightWith',
            params: { card: cardName(GATLING), enemy: e.name },
            target: { type: 'enemy', id: e.id },
            actions: 1,
            actionKind: 'fight',
            provokes: false,
            then: [continuation(GATLING, by, 'aim', { asset: a.id, enemy: e.id })],
          })),
  effect: (s, by, step, d) => {
    const here = getInvestigator(s, by).location
    if (here === null) return []
    const targets = enemiesAt(s, here)
    if (step === 'aim') {
      const a = s.assets[String(d.asset)]
      const enemy = String(d.enemy)
      if (!a) return []
      const difficulty = targets.reduce((n, e) => n + enemyFight(s, e), 0)
      const own = targets.find((e) => e.id === enemy)
      return ask(
        by,
        Array.from({ length: Math.min(MOST, a.uses) }, (_, n) => n + 1).map((x) => ({
          label: 'choice.spendAmmo',
          params: { n: x },
          then: [
            { type: 'SpendUses', asset: a.id, amount: x },
            {
              type: 'BeginSkillTest',
              investigator: by,
              source: a.id,
              skill: 'combat',
              modifier: x,
              // The modifiers of the attacked enemy are added when the test begins.
              difficulty: difficulty - (own ? enemyFight(s, own) - own.fight : 0),
              kind: {
                type: 'fight',
                enemy,
                noDamage: true,
                extraDamage: x - 1,
                onSuccess: [continuation(GATLING, by, 'total')],
              },
            },
          ],
        })),
        true,
      )
    }
    if (step === 'total')
      return s.skillTest
        ? [continuation(GATLING, by, 'divide', { left: attackDamage(s, s.skillTest), dealt: '{}' })]
        : []
    if (step !== 'divide') return []
    const left = Number(d.left)
    const dealt = JSON.parse(String(d.dealt)) as Record<string, number>
    if (left > 0 && targets.length > 0)
      return ask(
        by,
        targets.map((e) => ({
          label: 'choice.divideDamage',
          params: { enemy: e.name, n: dealt[e.id] ?? 0, left },
          target: { type: 'enemy', id: e.id },
          then: [
            continuation(GATLING, by, 'divide', {
              left: left - 1,
              dealt: JSON.stringify({ ...dealt, [e.id]: (dealt[e.id] ?? 0) + 1 }),
            }),
          ],
        })),
      )
    return Object.entries(dealt).map(([enemy, amount]) => ({
      type: 'DamageEnemy',
      enemy,
      amount,
      by,
      source: { attack: true, traits: ['Item', 'Weapon', 'Firearm', 'Illicit'], code: GATLING },
    }))
  },
})
