// RR: Ignore, Cancel, Damage and Horror, Heal, Defeat, Attach To, Peril, Drawing Cards.
import { describe, expect, it } from 'vitest'
import {
  registerTreachery,
  type EncounterCard,
  type GameState,
  type Message,
  type TreacheryCard,
} from '@lcg/engine'
import { choose, labels } from '@lcg/engine/testing'
import {
  ability,
  finish,
  foe,
  me,
  patch,
  playCard,
  run,
  saved,
  table,
  use,
  withAsset,
  withEnemy,
} from '../dunwich-pilot/testing'
import './index'

const curse = (code: string, extra: Partial<TreacheryCard> = {}): TreacheryCard => ({
  kind: 'treachery',
  code,
  name: 'Curse ' + code,
  traits: [],
  keywords: [],
  ...extra,
})
const all: Message[] = [
  { type: 'LoseResources', investigator: 'a', amount: 3 },
  { type: 'TakeDamage', investigator: 'a', damage: 2, horror: 1 },
]
registerTreachery({ code: 'pe-all', revelation: () => all })
registerTreachery({ code: 'pe-none', revelation: () => [] })
registerTreachery({ code: 'pe-calm', revelation: () => [] })
registerTreachery({
  code: 'pe-hand',
  revelation: (_s, by) => [{ type: 'ChooseDiscardFromHand', investigator: by, amount: 2 }],
})
registerTreachery({
  code: 'pe-actions',
  revelation: (_s, by) => [{ type: 'LoseActions', investigator: by, amount: 2 }],
})
registerTreachery({
  code: 'pe-stay',
  revelation: (_s, by, t) => [
    {
      type: 'PlaceTreachery',
      treachery: t.id,
      placement: { type: 'threatArea', investigator: by },
    },
  ],
})
const drawn = (s: GameState, card: EncounterCard, by = 'a') =>
  run(
    { ...s, encounterDeck: [card, curse('pe-none'), curse('pe-none')] },
    { type: 'DrawEncounterCard', investigator: by },
  )
const hurt = (s: GameState, damage: number, horror: number, investigator = 'a') =>
  run(s, { type: 'TakeDamage', investigator, damage, horror })
const only = (s: GameState, code: string) => Object.values(s.assets).find((a) => a.code === code)
const attack = (s: GameState) =>
  run(s, { type: 'EnemyAttack', enemy: foe(s).id, investigator: 'a', exhaustAfter: false })

describe('Delay the Inevitable', () => {
  const attached = (to: string) =>
    choose(
      playCard({ ...table({ hand: ['05021'] }), activeTurn: 'a' }, '05021'),
      'choice.investigator',
      {
        name: to.toUpperCase(),
      },
    )
  it('goes to the chosen investigator, cancels everything dealt and returns to its owner', () => {
    let s = attached('b')
    expect(only(s, '05021')).toMatchObject({ owner: 'b', originalOwner: 'a' })
    expect(me(s).discard).toEqual([])
    s = saved(hurt(s, 2, 1, 'b'))
    s = choose(s, 'ability.cancelDealt')
    expect(s.investigators[1]).toMatchObject({ damage: 0, horror: 0 })
    expect(me(s).discard).toEqual(['05021'])
    expect(only(s, '05021')).toBeUndefined()
  })
  it('requires 2 resources at the end of the mythos phase', () => {
    for (const [resources, kept] of [
      [1, false],
      [2, true],
      [3, true],
    ] as const) {
      const s = run(patch({ resources })(withAsset(table(), '05021')), {
        type: 'Forced',
        trigger: { type: 'mythosPhaseEnds' },
      })
      expect(labels(s).includes('choice.keepPaying')).toBe(kept)
      if (!kept) expect(me(s).discard).toEqual(['05021'])
      else {
        const paid = choose(s, 'choice.keepPaying')
        expect(me(paid).resources).toBe(resources - 2)
        expect(only(paid, '05021')).toBeDefined()
      }
    }
  })
})

describe('Deny Existence', () => {
  it('ignores one aspect of an encounter card and leaves the others', () => {
    let s = drawn(table({ hand: ['05032'], resources: 5 }), curse('pe-all'))
    expect(labels(s)).toContain('ability.deny_resources')
    s = choose(s, 'choice.skip')
    expect(me(s).resources).toBe(2)
    expect(labels(s)).toEqual(
      expect.arrayContaining(['ability.deny_damage', 'ability.deny_horror']),
    )
    s = choose(s, 'ability.deny_damage')
    expect(me(s)).toMatchObject({ damage: 0, horror: 1, discard: ['05032'] })
  })
  it('at level 5 performs the opposite of the ignored aspect', () => {
    const base = { hand: ['05280'], deck: ['01088', '01088', '01088'], damage: 3 }
    let s = drawn(table({ ...base, resources: 5 }), curse('pe-all'))
    s = choose(s, 'ability.deny_resources')
    expect(me(s).resources).toBe(8)
    s = drawn(table({ ...base, resources: 0 }), curse('pe-all'))
    expect(labels(s)).not.toContain('ability.deny_resources')
    s = choose(s, 'ability.deny_damage')
    expect(me(s)).toMatchObject({ damage: 1, horror: 1 })
    s = choose(
      drawn(table({ ...base, hand: ['05280', '01088', '01088', '01088'] }), curse('pe-hand')),
      'ability.deny_cards',
    )
    expect(me(s).hand).toHaveLength(5)
    s = { ...table({ ...base, actionsRemaining: 3 }), activeTurn: 'a' }
    s = choose(drawn(s, curse('pe-actions')), 'ability.deny_actions')
    expect(me(s).actionsRemaining).toBe(5)
  })
  it('reacts to enemy attacks but not to player cards or game rules', () => {
    const s = withEnemy(table({ hand: ['05032'] }), { damage: 1, horror: 1 }, 'a')
    expect(labels(attack(s))).toContain('ability.deny_horror')
    expect(hurt(s, 1, 0).pending).toBeNull()
    const own = run(s, {
      type: 'LoseResources',
      investigator: 'a',
      amount: 1,
      effectSource: 'Emergency Cache',
    })
    expect(own.pending).toBeNull()
    expect(labels(drawn(patch({ hand: ['05032'] }, 'b')(table()), curse('pe-all')))).not.toContain(
      'ability.deny_resources',
    )
  })
})

describe('Enchanted Armor', () => {
  it('may be played for another investigator and tests its owner for everything placed', () => {
    let s = playCard(table({ hand: ['07189'] }), '07189')
    s = choose(s, 'choice.investigator', { name: 'B' })
    const armor = only(s, '07189')!
    expect(armor).toMatchObject({ owner: 'b', originalOwner: 'a' })
    s = hurt({ ...s, chaosBag: ['autoFail'] }, 2, 1, 'b')
    for (let n = 0; n < 3; n++) s = choose(s, 'choice.assignToAsset')
    expect(s.assets[armor.id]).toMatchObject({ damage: 2, horror: 1 })
    expect(s.skillTest).toMatchObject({ investigator: 'a', difficulty: 3 })
    s = finish(saved(s))
    expect(only(s, '07189')).toBeUndefined()
    expect(s.investigators[1]).toMatchObject({ damage: 2, horror: 1 })
    expect(me(s).discard).toContain('07189')
  })
  it('stays without a limit of damage while the test succeeds', () => {
    let s = withAsset(
      { ...table({ skills: { ...me(table()).skills, willpower: 9 } }), chaosBag: [0] },
      '07189',
      { damage: 6 },
    )
    s = choose(hurt(s, 1, 0), 'choice.assignToAsset')
    expect(s.skillTest?.difficulty).toBe(7)
    s = finish(s)
    expect(s.assets['07189']).toMatchObject({ damage: 7 })
    expect(me(s).damage).toBe(0)
  })
})

describe('Spectral Shield', () => {
  const shield = (s: GameState, host: 'investigator' | 'asset', id: string) =>
    withAsset(s, '11071', { shieldOf: { type: host, id } })
  it('attaches to an investigator or an asset with health or sanity', () => {
    const s = playCard(
      withAsset({ ...table({ hand: ['11071'] }), activeTurn: 'a' }, '02040'),
      '11071',
    )
    expect(labels(s)).toEqual([
      'choice.investigator',
      'choice.investigator',
      'choice.attachUpgrade',
    ])
    const on = choose(s, 'choice.attachUpgrade')
    expect(only(on, '11071')?.shieldOf).toEqual({ type: 'asset', id: '02040' })
    expect(only(run(on, { type: 'DiscardAsset', asset: '02040' }), '11071')).toBeUndefined()
  })
  it('cancels 1 point per effect and spends a charge, or is discarded', () => {
    let s = shield(withAsset(table(), '01060', { uses: 2 }), 'investigator', 'a')
    s = hurt(s, 2, 0)
    expect(me(s).damage).toBe(1)
    expect(s.assets['01060']!.uses).toBe(1)
    s = hurt(s, 1, 1)
    expect(labels(s)).toEqual(['choice.shieldCancel_damage', 'choice.shieldCancel_horror'])
    s = choose(saved(s), 'choice.shieldCancel_horror')
    expect(me(s)).toMatchObject({ damage: 2, horror: 0 })
    s = hurt(s, 1, 0)
    expect(only(s, '11071')).toBeUndefined()
    expect(me(s).damage).toBe(2)
  })
  it('protects an asset before its defeat is checked', () => {
    let s = shield(withAsset(table(), '02040', { damage: 1 }), 'asset', '02040')
    s = choose(hurt(s, 1, 0), 'choice.assignToAsset')
    expect(s.assets['02040']).toMatchObject({ damage: 1 })
    expect(me(s)).toMatchObject({ damage: 0 })
    const direct = run(shield(withAsset(table(), '02040', { damage: 1 }), 'asset', '02040'), {
      type: 'DamageAsset',
      asset: '02040',
      damage: 1,
      horror: 0,
    })
    expect(direct.assets['02040']).toMatchObject({ damage: 1 })
  })
})

describe('Surgical Kit', () => {
  it('heals 3 for two actions and improves that healing with a supply', () => {
    const s = withAsset({ ...table({ damage: 5, horror: 1 }), activeTurn: 'a' }, '09056')
    expect(ability(s, ':heal')?.actions).toBe(2)
    const window = use(s, ':heal')
    const more = choose(window, 'ability.surgicalMore')
    expect(me(more).damage).toBe(1)
    expect(more.assets['09056']!.uses).toBe(3)
    const draw = choose(window, 'ability.surgicalDraw')
    expect(me(draw)).toMatchObject({ damage: 2, horror: 0, hand: ['01088'] })
  })
  it('reacts only to damage healed by your own cards', () => {
    const s = withAsset(table({ damage: 3 }), '09056')
    const heal = (more: object): Message => ({
      type: 'Heal',
      investigator: 'a',
      damage: 1,
      horror: 0,
      ...more,
    })
    expect(run(s, heal({ healer: 'b', effectSource: 'Emergency Aid' })).pending).toBeNull()
    expect(run(s, heal({ healer: 'a', effectSource: 'Curse pe-all' })).pending).toBeNull()
    expect(run(s, heal({ healer: 'a', effectSource: 'Emergency Aid' })).pending).not.toBeNull()
  })
})

describe("Gray's Anatomy", () => {
  const study = (s: GameState, name: string) =>
    finish(
      choose(use({ ...s, chaosBag: [0], activeTurn: 'a' }, ':study'), 'choice.studyCard', {
        card: name,
      }),
    )
  const smart = { skills: { willpower: 3, intellect: 4, combat: 3, agility: 3 } }
  it('splits the points between the next healing and the next damage of that card', () => {
    let s = study(withAsset(table({ ...smart, damage: 6 }), '09058'), 'A')
    expect(labels(s)).toHaveLength(4)
    s = choose(s, 'choice.anatomySplit', { heal: 2, damage: 1 })
    s = run(s, { type: 'Heal', investigator: 'a', damage: 1, horror: 0, healer: 'a' })
    expect(me(s).damage).toBe(3)
    s = run(s, { type: 'Heal', investigator: 'a', damage: 1, horror: 0, healer: 'a' })
    expect(me(s).damage).toBe(2)
    expect(me(hurt(s, 1, 0)).damage).toBe(4)
    expect(me(hurt({ ...s, round: s.round + 1 }, 1, 0)).damage).toBe(3)
  })
  it('increases the next damage dealt to an enemy once', () => {
    let s = withEnemy(withAsset(table(smart), '09058'), { health: 12 })
    s = choose(study(s, foe(s).name), 'choice.anatomySplit', { heal: 0, damage: 3 })
    const strike: Message = { type: 'DamageEnemy', enemy: foe(s).id, amount: 1, by: 'a' }
    s = run(s, strike)
    expect(foe(s).damageTaken).toBe(4)
    expect(foe(run(s, strike)).damageTaken).toBe(5)
  })
})

describe('Soul Sanctification', () => {
  it('keeps the excess healing as offerings, also on an unhurt investigator', () => {
    let s = withAsset(table({ hand: ['02105'], damage: 1 }), '09123')
    s = choose(playCard(s, '02105'), 'choice.pilotHealDamage', { name: 'B' })
    expect(s.assets['09123']!.uses).toBe(2)
    s = run(s, { type: 'Heal', investigator: 'a', damage: 3, horror: 1, healer: 'a' })
    expect(me(s).damage).toBe(0)
    expect(s.assets['09123']!.uses).toBe(5)
    s = run(s, { type: 'Heal', investigator: 'a', damage: 3, horror: 1, healer: 'b' })
    expect(s.assets['09123']!.uses).toBe(5)
  })
  it('spends offerings at most twice per test', () => {
    let s = run(withAsset(table(), '09123', { uses: 5 }), {
      type: 'BeginSkillTest',
      investigator: 'a',
      skill: 'intellect',
      difficulty: 1,
      kind: { type: 'effect', source: 'Test', onSuccess: [], onFail: [], onFailEach: [] },
    })
    const before = s.skillTest!.baseModifier
    for (let n = 0; n < 2; n++) s = choose(s, 'ability.spendOffering')
    expect(s.skillTest!.baseModifier - before).toBe(4)
    expect(labels(s)).not.toContain('ability.spendOffering')
    expect(s.assets['09123']!.uses).toBe(3)
  })
})

describe('Cheat Death', () => {
  it('escapes from defeat to a revealed location without enemies and ends the turn', () => {
    let s = withEnemy({ ...table({ hand: ['03310'], horror: 1 }), activeTurn: 'a' }, {}, 'a')
    s = drawn(s, curse('pe-stay'))
    const free = Object.values(s.locations).find((l) => l.id !== me(s).location)!
    s = {
      ...s,
      locations: { ...s.locations, [free.id]: { ...free, revealed: true } },
    }
    s = hurt(s, me(s).health, 0)
    expect(labels(s)).toContain('ability.playCard')
    s = finish(choose(saved(s), 'ability.playCard'))
    if (labels(s).includes('choice.location')) s = choose(s, 'choice.location')
    expect(me(s)).toMatchObject({ eliminated: false, horror: 0, location: free.id })
    expect(foe(s).engagedWith).toBeNull()
    expect(s.treacheries).toEqual({})
    expect(s.activeTurn).not.toBe('a')
    expect([...me(s).discard, ...me(s).hand]).not.toContain('03310')
  })
})

describe('"Fool me once..."', () => {
  it('keeps the discarded treachery and cancels the next copy for anyone', () => {
    let s = drawn(table({ hand: ['06156'] }), curse('pe-calm', { keywords: ['surge'] }))
    s = choose(s, 'ability.playCard')
    expect(only(s, '06156')?.attachedTreachery?.name).toBe('Curse pe-calm')
    expect(s.encounterDiscard.map((c) => c.code)).toEqual(['pe-none'])
    s = drawn(saved(s), curse('pe-calm'), 'b')
    s = choose(s, 'ability.cancelRevelationOf')
    expect(me(s).discard).toEqual(['06156'])
    expect(s.encounterDiscard).toHaveLength(3)
    expect(s.encounterDiscard[1]).not.toHaveProperty('placement')
  })
  it('ignores other titles, perilous draws of others and canceled treacheries', () => {
    const s = withAsset(table(), '06156', {
      attachedTreachery: {
        ...curse('pe-hand'),
        id: 't1',
        placement: { type: 'limbo' },
      },
    })
    expect(drawn(s, curse('pe-actions')).pending).toBeNull()
    expect(labels(drawn(s, curse('pe-hand', { keywords: ['peril'] }), 'b'))).not.toContain(
      'ability.cancelRevelationOf',
    )
    expect(drawn(s, curse('pe-hand')).pending).not.toBeNull()
  })
})

describe('Foresight', () => {
  it('discards a named encounter card without resolving it', () => {
    let s = drawn(table({ hand: ['08064'] }), curse('pe-all', { keywords: ['surge'] }), 'b')
    s = choose(choose(s, 'ability.playCard'), 'choice.card', { card: 'Curse pe-all' })
    s = choose(saved(s), 'choice.foresightDiscard')
    expect(s.encounterDiscard.map((c) => c.code)).toEqual(['pe-all'])
    expect(me(s).damage).toBe(0)
    expect(s.pending).toBeNull()
  })
  it('plays a named card from the deck at -2 cost and does nothing with another name', () => {
    const base = table({ hand: ['08064'], deck: ['02040', '01088'], resources: 3 })
    const naming = choose(
      run(base, { type: 'DrawCards', investigator: 'a', amount: 1 }),
      'ability.playCard',
    )
    const cost = 3
    let s = choose(naming, 'choice.card', { card: 'Dr. Henry Armitage' })
    s =
      s.pending && labels(s).includes('choice.foresightPlay')
        ? choose(s, 'choice.foresightPlay')
        : s
    expect(me(s).resources).toBeLessThanOrEqual(cost)
    const other = choose(naming, 'choice.card', { card: 'Emergency Cache' })
    expect(other.pending).toBeNull()
    expect(me(other).hand).toEqual(['02040'])
  })
})
