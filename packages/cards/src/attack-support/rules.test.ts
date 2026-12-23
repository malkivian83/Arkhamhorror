import { describe, expect, it } from 'vitest'
import {
  availableAbilities,
  emptySlots,
  getInvestigator,
  playerCardBehavior,
  skillTestValue,
  type EnemyCard,
  type GameState,
  type Message,
} from '@lcg/engine'
import { choose, ghoul, labels, spawnAt } from '@lcg/engine/testing'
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

const PISTOL = '01016' // .45 Automatic: 1 hand, cost 4, 4 ammo, +1 combat, +1 damage
const RIFLE = '06195' // .35 Winchester: 2 hands
const KNIFE = '01086'
const CACHE = '01088'
const START = { willpower: 4, intellect: 4, combat: 4, agility: 3 }
const start = (changes = {}, players = ['a']): GameState => ({
  ...patch({ skills: START, ...changes })(table(changes, players)),
  activeTurn: 'a',
  chaosBag: [0],
})
const who = (s: GameState, id: string) => getInvestigator(s, id)
const owned = (s: GameState, code: string) => Object.values(s.assets).find((a) => a.code === code)
const hurt = (s: GameState) => foe(s).damageTaken
const other = (s: GameState) => Object.values(s.locations).find((l) => l.id !== me(s).location)!
const near = (s: GameState, card: Partial<EnemyCard> = {}, by?: string) =>
  withEnemy(s, { fight: 2, evade: 2, ...card }, by)
const far = (s: GameState, card: Partial<EnemyCard> = {}) =>
  run(s, spawnAt(other(s).id, { ...ghoul, health: 12, fight: 2, ...card }))
const pick = (s: GameState, ...wanted: string[]) => {
  for (let n = 0; s.pending && n < 12; n++) {
    const label = labels(s).find((l) => wanted.includes(l))
    if (!label) break
    s = choose(s, label)
  }
  return s
}
const resolve = (s: GameState) =>
  pick(s, 'choice.revealToken', 'choice.applyResults', 'choice.continue')
const keys = (s: GameState, part: string, by = 'a') =>
  availableAbilities(s, by).filter((o) => o.key.includes(part))
const placed = (s: GameState) => Object.values(s.placedAssets ?? {})

describe('Marksmanship', () => {
  const ready = (resources = 2) => withAsset(start({ hand: ['04104'], resources }), PISTOL)
  it('attacks an aloof enemy at a connecting location for +1 damage, without retaliation', () => {
    let s = far(ready(), { keywords: ['aloof', 'retaliate'] })
    expect(keys(s, PISTOL)).toHaveLength(1)
    s = { ...use(s, ':with:04104') }
    expect(me(s)).toMatchObject({ resources: 0, hand: [] })
    expect(s.skillTest!.kind).toMatchObject({ ignoreRetaliate: true, damageUnlessEngaged: 1 })
    s = finish(s)
    expect(hurt(s)).toBe(3)
    expect(s.assets[PISTOL]!.uses).toBe(3)
    expect(me(s).discard).toEqual(['04104'])
    expect(s.attackSupport).toBeUndefined()
  })
  it('deals no extra damage to an engaged enemy, which does not retaliate', () => {
    const s = near(ready(), { keywords: ['retaliate'] }, 'a')
    expect(hurt(finish(use(s, ':with:04104')))).toBe(2)
    const missed = finish(use({ ...s, chaosBag: [-8] }, ':with:04104'))
    expect(me(missed).damage).toBe(0)
    // Without it, the same failure makes the enemy attack.
    const plain = keys({ ...s, chaosBag: [-8] }, PISTOL).find((o) => !o.key.includes('with'))!
    const hit = finish(
      run({ ...s, chaosBag: [-8] }, { ...plain, type: 'UseAbility', investigator: 'a' }),
    )
    expect(me(hit).damage).toBeGreaterThan(0)
  })
  it('needs a Firearm or Ranged asset and its cost, and is not playable on its own', () => {
    expect(keys(far(ready(1)), PISTOL)).toEqual([])
    const bat = withAsset(start({ hand: ['04104'] }), '01074')
    expect(keys(far(bat), '01074')).toEqual([])
    expect(playerCardBehavior('04104')!.canPlay!(far(ready()), 'a')).toBe(false)
  })
})

describe('Telescopic Sight', () => {
  const sighted = (changes = {}, exhausted = false) =>
    withAsset(start(changes), RIFLE, {
      upgrades: [{ code: '05230', owner: 'a', ...(exhausted ? { exhausted } : {}) }],
    })
  it('attaches only to Firearms that take up two hand slots', () => {
    const can = playerCardBehavior('05230')!.canPlay!
    expect(can(withAsset(start(), PISTOL), 'a')).toBe(false)
    let s = withAsset(start({ hand: ['05230'] }), RIFLE)
    expect(can(s, 'a')).toBe(true)
    s = pick(playCard(s, '05230'), 'choice.attachUpgrade')
    expect(s.assets[RIFLE]!.upgrades).toMatchObject([{ code: '05230' }])
  })
  it('exhausts to attack a non-Elite enemy at a connecting location', () => {
    let s = far(sighted())
    s = use(s, ':with:05230')
    expect(s.assets[RIFLE]!.upgrades![0]!.exhausted).toBe(true)
    s = finish(s)
    expect(hurt(s)).toBeGreaterThan(0)
    expect(keys(far(sighted(), { traits: ['Elite'] }), RIFLE)).toEqual([])
    expect(keys(far(sighted({}, true)), RIFLE)).toEqual([])
  })
  it('cannot attack engaged enemies nor be used while engaged', () => {
    let s = near(sighted(), {}, 'a')
    expect(keys(s, RIFLE)).toEqual([])
    s = far(s)
    expect(keys(s, RIFLE)).toEqual([])
    // Another weapon is not affected.
    expect(keys(withAsset(s, PISTOL), PISTOL)).toHaveLength(1)
  })
})

describe('One in the Chamber', () => {
  const last = (uses = 1) => near(withAsset(start({ hand: ['09029'] }), PISTOL, { uses }), {}, 'a')
  it('reloads after the attack that spent the last ammo; the next one gets +3', () => {
    let s = use(last(), PISTOL)
    expect(s.skillTest).not.toBeNull()
    s = resolve(s)
    expect(s.skillTest).toBeNull()
    s = choose(s, 'ability.playCard')
    expect(s.assets[PISTOL]!.uses).toBe(1)
    expect(me(s).resources).toBe(9)
    s = use(s, PISTOL)
    expect(skillTestValue(s).total).toBe(8)
    s = finish(s)
    expect(s.assets[PISTOL]!.nextFightBonus).toBeUndefined()
  })
  it('is not offered while ammo remains', () => {
    expect(labels(resolve(use(last(2), PISTOL)))).not.toContain('ability.playCard')
  })
  it('loses the bonus at the end of the round', () => {
    let s = choose(resolve(use(last(), PISTOL)), 'ability.playCard')
    expect(s.assets[PISTOL]!.nextFightBonus).toBe(3)
    s = run(s, { type: 'EndOfRound' } as Message)
    expect(s.assets[PISTOL]!.nextFightBonus).toBeUndefined()
  })
})

describe('Primed for Action', () => {
  it('plays a Firearm for 2 less and an Upgrade attached to it', () => {
    let s = start({ hand: ['11023', RIFLE, '05230'], resources: 5 })
    s = patch({ actionsTaken: 0 })(s)
    s = pick(playCard(s, '11023'), 'choice.card')
    expect(me(s).resources).toBe(3)
    s = choose(s, 'choice.playUpgradeOn')
    const fresh = owned(s, RIFLE)!
    expect(fresh.upgrades).toMatchObject([{ code: '05230' }])
    expect(me(s)).toMatchObject({ resources: 0, hand: [] })
  })
  it('is only the first action of the turn', () => {
    const can = playerCardBehavior('11023')!.canPlay!
    const s = start({ hand: ['11023', PISTOL], resources: 2 })
    expect(can(patch({ actionsTaken: 0 })(s), 'a')).toBe(true)
    expect(can(patch({ actionsTaken: 1 })(s), 'a')).toBe(false)
    expect(can(patch({ actionsTaken: 0, resources: 1 })(s), 'a')).toBe(false)
  })
})

describe('Pitchfork', () => {
  const FORK = '10110'
  const farm = (bag = 0): GameState => ({
    ...near(withAsset(start({}, ['a', 'b']), FORK), {}, 'a'),
    chaosBag: [bag],
  })
  it('sticks to the location after a hit and another investigator takes it', () => {
    let s = finish(use(farm(), FORK))
    expect(hurt(s)).toBe(3)
    expect(owned(s, FORK)).toBeUndefined()
    expect(placed(s)).toMatchObject([{ code: FORK, originalOwner: 'a' }])
    s = saved(s)
    s = { ...patch({ actionsRemaining: 3 }, 'b')(s), activeTurn: 'b' }
    s = use(s, ':take', 'b')
    expect(owned(s, FORK)).toMatchObject({ owner: 'b', originalOwner: 'a' })
    expect(owned(s, FORK)!.noSlot).toBeUndefined()
    s = run(s, { type: 'DiscardAsset', asset: owned(s, FORK)!.id })
    expect(who(s, 'a').discard).toEqual([FORK])
  })
  it('stays under control after a miss', () => {
    const s = finish(use(farm(-8), FORK))
    expect(owned(s, FORK)).toBeDefined()
    expect(placed(s)).toEqual([])
  })
  it('returns to its owner if the location leaves play', () => {
    let s = finish(use(farm(), FORK))
    const at = me(s).location!
    s = patch({ location: other(s).id }, 'b')(patch({ location: other(s).id })(s))
    s = run({ ...s, enemies: {} }, { type: 'RemoveLocation', location: at } as Message)
    expect(placed(s)).toEqual([])
    expect(who(s, 'a').discard).toEqual([FORK])
  })
})

describe('Hatchet', () => {
  const AXE = '10117'
  const yard = (health = 12, bag = 0, players = ['a', 'b']): GameState => ({
    ...near(withAsset(start({}, players), AXE), { health }, 'a'),
    chaosBag: [bag],
  })
  it('adds agility and sticks to an enemy that survives, hit or missed', () => {
    let s = use(yard(), AXE)
    expect(skillTestValue(s).total).toBe(7)
    s = finish(s)
    expect(hurt(s)).toBe(2)
    expect(placed(s)[0]).toMatchObject({ placement: { type: 'enemy', enemy: foe(s).id } })
    const missed = finish(use(yard(12, -8), AXE))
    expect(placed(missed)).toHaveLength(1)
  })
  it('is discarded if the attack defeats the enemy', () => {
    const s = finish(use(yard(2), AXE))
    expect(Object.values(s.enemies)).toEqual([])
    expect(me(s).discard).toEqual([AXE])
    expect(placed(s)).toEqual([])
  })
  it('is taken by any investigator there when the enemy is defeated', () => {
    let s = finish(use(yard(), AXE))
    s = run(s, { type: 'DefeatEnemy', enemy: foe(s).id, by: 'b' })
    for (let n = 0; n < 4 && s.pending && s.pending.investigator === 'a'; n++)
      s = choose(s, 'choice.skip')
    if (!owned(s, AXE)) s = choose(s, 'ability.takeControl')
    expect(owned(s, AXE)).toMatchObject({ owner: 'b', originalOwner: 'a' })
    expect(placed(s)).toEqual([])
  })
  it('goes to its owner if nobody takes it or the enemy is discarded', () => {
    const stuck = finish(use(yard(12, 0, ['a']), AXE))
    let s = run(stuck, { type: 'DefeatEnemy', enemy: foe(stuck).id, by: 'a' })
    s = choose(s, 'choice.skip')
    expect(me(s).discard).toEqual([AXE])
    s = run(stuck, { type: 'DiscardEnemy', enemy: foe(stuck).id })
    expect(me(s).discard).toEqual([AXE])
    expect(placed(s)).toEqual([])
  })
})

describe('Remington Model 1858', () => {
  it.each([
    ['11022', 5],
    ['11032', 6],
  ])('%s attacks for free when it leaves play, wherever it goes', (code, total) => {
    const base = near(withAsset(start(), code, { uses: 0 }), {}, 'a')
    for (const type of ['DiscardAsset', 'ReturnAssetToHand', 'ShuffleAssetIntoDeck'] as const) {
      let s = run(base, { type, asset: code })
      s = choose(s, 'ability.fightWith')
      expect(skillTestValue(s).total).toBe(total)
      s = finish(s)
      expect(hurt(s)).toBe(2)
      expect(owned(s, code)).toBeUndefined()
      expect([...me(s).discard, ...me(s).hand, ...me(s).deck]).toContain(code)
    }
  })
  it('may decline, and leaves without a question when nothing can be attacked', () => {
    const s = near(withAsset(start(), '11022'), {}, 'a')
    const left = choose(run(s, { type: 'DiscardAsset', asset: '11022' }), 'choice.skip')
    expect(me(left).discard).toEqual(['11022'])
    const alone = run(withAsset(start(), '11022'), { type: 'DiscardAsset', asset: '11022' })
    expect(alone.pending).toBeNull()
    expect(me(alone).discard).toEqual(['11022'])
  })
  it('waits for the current test before attacking and leaving', () => {
    let s = near(withAsset(start(), '11022'), {}, 'a')
    s = use(s, '11022')
    s = run(
      { ...s, pending: null },
      { type: 'DiscardAsset', asset: '11022' },
      ...(s.pending ? [{ type: 'Ask', ...s.pending } as Message] : []),
    )
    expect(owned(s, '11022')).toBeDefined()
  })
  it('level 4 also attacks when it enters play', () => {
    let s = near(start({ hand: ['11032'] }), {}, 'a')
    s = choose(playCard(s, '11032'), 'ability.fightWith')
    s = finish(s)
    expect(hurt(s)).toBe(2)
    expect(owned(s, '11032')!.uses).toBe(3)
    const zero = playCard(near(start({ hand: ['11022'] }), {}, 'a'), '11022')
    expect(labels(zero)).not.toContain('ability.fightWith')
  })
})

describe('Gatling Gun', () => {
  const GUN = '11064'
  const horde = () =>
    near(near(withAsset(start(), GUN), { fight: 3, health: 3 }, 'a'), { fight: 2 })
  it('adds the fight values and divides the damage', () => {
    let s = use(horde(), GUN)
    expect(labels(s)).toHaveLength(6)
    s = choose(s, 'choice.spendAmmo', { n: 4 })
    expect(s.assets[GUN]!.uses).toBe(8)
    expect(s.skillTest!.difficulty).toBe(5)
    expect(skillTestValue(s).total).toBe(8)
    s = resolve(s)
    const [first, second] = Object.keys(s.enemies)
    for (const target of [first, first, first, second]) {
      const at = s.pending!.question.choices.findIndex(
        (c) => c.target?.type === 'enemy' && c.target.id === target,
      )
      s = choose(s, 'choice.divideDamage', s.pending!.question.choices[at]!.params)
    }
    s = finish(s)
    expect(s.enemies[first!]).toBeUndefined()
    expect(s.enemies[second!]!.damageTaken).toBe(1)
  })
  it('deals nothing after a failure and offers only the ammo left', () => {
    let s: GameState = { ...horde(), chaosBag: [-8] }
    s = { ...s, assets: { ...s.assets, [GUN]: { ...s.assets[GUN]!, uses: 2 } } }
    s = use(s, GUN)
    expect(labels(s)).toHaveLength(2)
    s = finish(choose(s, 'choice.spendAmmo', { n: 2 }))
    expect(Object.values(s.enemies).map((e) => e.damageTaken)).toEqual([0, 0])
  })
})

describe('Robert Castaigne', () => {
  it('level 0 discards a small Firearm and uses it for free', () => {
    let s = near(withAsset(start({ hand: [PISTOL, RIFLE] }), '11051'), {}, 'a')
    expect(keys(s, '11051')).toHaveLength(1)
    s = use(s, '11051')
    s = pick(s, 'ability.fightWith')
    expect(me(s).hand).toEqual([RIFLE])
    // +1 combat from him and +1 from the gun.
    expect(skillTestValue(s).total).toBe(6)
    s = finish(s)
    expect(hurt(s)).toBe(2)
    expect(s.assets['11051']!.exhausted).toBe(true)
    expect(me(s).discard).toEqual([PISTOL])
    expect(keys(s, '11051')).toEqual([])
  })
  const veteran = (changes = {}) => {
    let s = near(withAsset(start({ hand: [PISTOL], ...changes }), '11062'), {}, 'a')
    const [o] = playerCardBehavior('11062')!.fastOptions!(s, s.assets['11062']!)
    s = run(s, ...o!.then)
    return resolve(pick(s, 'choice.revealCard', 'ability.fightWith'))
  }
  it('level 4 then plays the revealed Firearm or discards it to draw', () => {
    let s = veteran()
    expect(hurt(s)).toBe(2)
    s = choose(s, 'choice.playTheirCard')
    expect(owned(s, PISTOL)!.uses).toBe(4)
    expect(me(s).resources).toBe(6)
    s = choose(veteran(), 'choice.discardToDraw')
    expect(me(s)).toMatchObject({ hand: [CACHE], discard: [PISTOL] })
  })
  it('level 4 cannot play it without resources', () => {
    expect(labels(veteran({ resources: 0 }))).toEqual(['choice.discardToDraw', 'choice.skip'])
  })
})

describe("Blood of K'n-yan", () => {
  const BLOOD = '11114'
  const ritual = (health = 12, card: Partial<EnemyCard> = {}) =>
    near(start({ hand: [BLOOD] }), { health, ...card }, 'a')
  it('gets +2 skill and +1 damage for each empty hand slot', () => {
    let s = ritual()
    expect(emptySlots(s, 'a', 'hand')).toBe(2)
    s = choose(playCard(s, BLOOD), 'choice.fightUsing_willpower')
    expect(s.skillTest!.skill).toBe('willpower')
    expect(skillTestValue(s).total).toBe(8)
    expect(hurt(finish(s))).toBe(3)
    s = choose(playCard(withAsset(ritual(), PISTOL), BLOOD), 'choice.fightUsing_combat')
    expect(skillTestValue(s).total).toBe(6)
    expect(hurt(finish(s))).toBe(2)
    expect(me(finish(s)).discard).toEqual([BLOOD])
  })
  it('adds a defeated non-Elite enemy to the victory display, with the event', () => {
    let s = finish(choose(playCard(ritual(3), BLOOD), 'choice.fightUsing_combat'))
    expect(s.victoryDisplay).toEqual([ghoul.code, BLOOD])
    expect(s.encounterDiscard.some((c) => c.code === ghoul.code)).toBe(false)
    expect(me(s).discard).toEqual([])
    s = finish(
      choose(playCard(ritual(3, { traits: ['Elite'] }), BLOOD), 'choice.fightUsing_combat'),
    )
    expect(s.victoryDisplay).toEqual([])
    expect(me(s).discard).toEqual([BLOOD])
  })
})

it('keeps the abilities of other assets unchanged', () => {
  const s = near(withAsset(start({ hand: [KNIFE] }), PISTOL), {}, 'a')
  expect(keys(s, PISTOL).map((o) => o.label)).toEqual(['ability.fightWith'])
  expect(ability(s, PISTOL)!.then.length).toBeGreaterThan(0)
})
