import { describe, expect, it } from 'vitest'
import {
  applyInput,
  emptyArcaneSlots,
  engagedEnemies,
  getInvestigator,
  isMassive,
  registerEnemy,
  shroudOf,
  skillTestValue,
  slotCapacity,
  type EnemyCard,
  type GameState,
  type Message,
} from '@lcg/engine'
import { choose, ghoul, labels, spawnAt } from '@lcg/engine/testing'
import {
  ability,
  clear,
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

registerEnemy({
  code: 'ec-mean',
  attackModifier: () => ({ damage: 2, horror: 0 }),
  skillModifier: () => -3,
})
const act = (s: GameState, skills = {}) =>
  patch({ skills: { willpower: 9, intellect: 9, combat: 9, agility: 9, ...skills } })({
    ...s,
    activeTurn: 'a',
    chaosBag: [0],
  })
const table201 = (changes = {}, players = ['a', 'b']) => act(table(changes, players))
const phase = (s: GameState, type: 'EnemyPhase' | 'UpkeepPhase' | 'InvestigationPhase') =>
  run(s, { type })
const fire = (s: GameState, trigger: Extract<Message, { type: 'Forced' }>['trigger']) =>
  run(s, { type: 'Forced', trigger })
const take = (s: GameState) => {
  let next = choose(s, 'ability.playCard')
  if (labels(next).includes('choice.payX')) next = choose(next, 'choice.payX')
  return next
}
const other = (s: GameState) => Object.values(s.locations).find((l) => l.id !== me(s).location)!
const attack = (s: GameState) =>
  run(s, { type: 'EnemyAttack', enemy: foe(s).id, investigator: 'a', exhaustAfter: false })
const attachment = (s: GameState) => Object.values(s.locationAttachments ?? {})[0]
const attached = (
  s: GameState,
  code: string,
  extra = {},
  location = me(s).location!,
): GameState => ({
  ...s,
  locationAttachments: {
    ...s.locationAttachments,
    'att-1': { id: 'att-1', code, owner: 'a', location, exhausted: false, ...extra },
  },
})
const spawnOther = (s: GameState, card: Partial<EnemyCard> = {}) =>
  run(s, spawnAt(other(s).id, { ...ghoul, health: 12, ...card }))

describe('Mind Wipe', () => {
  const mean = {
    code: 'ec-mean',
    keywords: ['hunter' as const, 'massive' as const],
    damage: 1,
    horror: 1,
  }
  it('blanks the text box until the phase ends and gives it back', () => {
    let s = withEnemy(table201({ hand: ['01068'] }, ['a']), mean)
    expect(foe(s).engagedWith).toBeNull()
    s = saved(fire({ ...s, phase: 'enemy' }, { type: 'enemyPhaseBegins' }))
    s = take(s)
    expect(foe(s).keywords).toEqual([])
    // Without massive it engages one investigator, and its modifier is gone.
    expect(foe(s).engagedWith).not.toBeNull()
    const hit = attack(finish(s))
    expect(me(finish(hit)).damage).toBe(1)
    s = phase(finish(s), 'UpkeepPhase')
    expect(foe(s).keywords).toEqual(['hunter', 'massive'])
    expect(foe(s).engagedWith).toBeNull()
    expect(foe(s).blankedText).toBeUndefined()
  })
  it('at level 3 also lowers its damage and horror, until the end of the phase', () => {
    let s = withEnemy(table201({ hand: ['50008'] }), { damage: 2, horror: 0 }, 'a')
    s = take(fire({ ...s, phase: 'enemy' }, { type: 'enemyPhaseBegins' }))
    expect([foe(s).damage, foe(s).horror]).toEqual([1, 0])
    s = phase(s, 'UpkeepPhase')
    expect([foe(s).damage, foe(s).horror]).toEqual([2, 0])
  })
  it('can be played as the upkeep phase begins, but never on an Elite enemy', () => {
    const s = withEnemy(table201({ hand: ['01568'] }), {}, 'a')
    expect(labels(phase(s, 'UpkeepPhase'))).toContain('ability.playCard')
    const elite = withEnemy(table201({ hand: ['01568'] }), { traits: ['Elite'] }, 'a')
    expect(labels(phase(elite, 'UpkeepPhase'))).not.toContain('ability.playCard')
  })
})

describe('Bind Monster', () => {
  const bound = (skills = {}) => {
    const s = finish(playCard(withEnemy(act(table({ hand: ['02031'] }), skills), {}, 'a'), '02031'))
    return s
  }
  it('evades with willpower and keeps the enemy exhausted with a successful test', () => {
    let s = bound({ agility: 0 })
    expect(foe(s).exhausted).toBe(true)
    expect(Object.values(s.treacheries).map((t) => t.code)).toEqual(['02031'])
    s = saved(run(s, { type: 'ReadyAll' }))
    s = finish(choose(s, 'ability.keepBound'))
    expect(foe(s).exhausted).toBe(true)
    expect(Object.values(s.treacheries)).toHaveLength(1)
    // The next time it would ready the test is needed again.
    s = finish(choose(run(s, { type: 'ReadyEnemy', enemy: foe(s).id }), 'choice.skip'))
    expect(foe(s).exhausted).toBe(false)
    expect(Object.values(s.treacheries)).toHaveLength(1)
  })
  it('is discarded if the test fails, and the enemy readies', () => {
    let s = act(bound(), { willpower: 0 })
    s = finish(choose(run(s, { type: 'ReadyAll' }), 'ability.keepBound'))
    expect(foe(s).exhausted).toBe(false)
    expect(Object.values(s.treacheries)).toHaveLength(0)
    expect(me(s).discard).toContain('02031')
  })
  it('evades an Elite enemy without attaching', () => {
    const s = finish(
      playCard(withEnemy(table201({ hand: ['02031'] }), { traits: ['Elite'] }, 'a'), '02031'),
    )
    expect(foe(s).exhausted).toBe(true)
    expect(Object.values(s.treacheries)).toHaveLength(0)
    expect(me(s).discard).toContain('02031')
  })
})

describe('Transmogrify', () => {
  it('makes the enemy massive and still, with a clue once per round for evading it', () => {
    let s = withEnemy(table201({ hand: ['10050'], clues: 0 }), {}, 'a')
    const at = me(s).location!
    s = { ...s, locations: { ...s.locations, [at]: { ...s.locations[at]!, clues: 2 } } }
    s = playCard(s, '10050')
    s = choose(s, 'choice.evadeWith_intellect')
    for (let n = 0; n < 6 && !labels(s).includes('ability.transmogrifiedClue'); n++)
      s = choose(
        s,
        labels(s).find((l) => l.startsWith('choice.'))!,
      )
    s = finish(choose(s, 'ability.transmogrifiedClue'))
    expect(me(s).clues).toBe(1)
    expect(isMassive(s, foe(s))).toBe(true)
    s = finish(run(s, { type: 'ReadyAll' }))
    expect(engagedEnemies(s, 'a')).toHaveLength(1)
    expect(engagedEnemies(s, 'b')).toHaveLength(1)
    s = run(s, { type: 'MoveEnemy', enemy: foe(s).id, location: other(s).id })
    expect(foe(s).location).toBe(at)
    s = run(s, { type: 'EvadeEnemy', enemy: foe(s).id, by: 'a' })
    expect(labels(s)).not.toContain('ability.transmogrifiedClue')
  })
})

describe('Dirty Fighting', () => {
  const ready = () => withAsset(withEnemy(table201(), { keywords: ['aloof'], fight: 3 }), '09073')
  it('gives +2 against exhausted enemies', () => {
    const s = ready()
    const test = (exhausted: boolean) => {
      const enemies = { [foe(s).id]: { ...foe(s), exhausted } }
      const t = run({ ...s, enemies }, {
        type: 'BeginSkillTest',
        investigator: 'a',
        skill: 'combat',
        difficulty: 3,
        kind: { type: 'fight', enemy: foe(s).id },
      } as Message)
      return skillTestValue(t).total
    }
    expect(test(true) - test(false)).toBe(2)
  })
  it('takes a fight action against the evaded enemy, ignoring aloof', () => {
    let s = run(ready(), { type: 'EvadeEnemy', enemy: Object.keys(ready().enemies)[0]!, by: 'a' })
    s = saved(choose(s, 'ability.dirtyFight'))
    expect(s.assets['09073']!.exhausted).toBe(true)
    const all = labels(s)
    expect(all.some((l) => /fight/i.test(l))).toBe(true)
    expect(all.some((l) => /evade|draw|resource|investigate/i.test(l))).toBe(false)
  })
})

describe('The Skeleton Key', () => {
  it('sets the shroud of its location to 1 and can be taken back from afar', () => {
    let s = withAsset(table201(), '04270')
    const at = me(s).location!
    s = { ...s, locations: { ...s.locations, [at]: { ...s.locations[at]!, shroud: 4 } } }
    s = finish(use(s, ':key'))
    expect(s.assets['04270']!.atLocation).toBe(at)
    expect(shroudOf(s, at)).toBe(1)
    s = patch({ location: other(s).id, actionsRemaining: 3 })(clear(saved(s)))
    // «If it is already attached to your location»: desde otro Lugar no se puede retirar.
    expect(ability(s, ':key')).toBeUndefined()
    s = patch({ location: at })(s)
    expect(ability(s, ':key')!.label).toBe('ability.detachKey')
    s = finish(use(s, ':key'))
    expect(shroudOf(s, at)).toBe(4)
    expect(s.assets['04270']!.atLocation).toBeUndefined()
  })
  it('is discarded with its location', () => {
    let s = withAsset(table201(), '04270')
    s = { ...s, assets: { '04270': { ...s.assets['04270']!, atLocation: other(s).id } } }
    s = run(s, { type: 'RemoveLocation', location: other(s).id } as Message)
    expect(s.assets['04270']).toBeUndefined()
    expect(me(s).discard).toContain('04270')
  })
})

describe("Binder's Jar", () => {
  const defeat = (s: GameState) => run(s, { type: 'DefeatEnemy', enemy: foe(s).id, by: 'b' })
  it('keeps defeated enemies, gives arcane slots and cancels an attack by trait', () => {
    let s = withAsset(withEnemy(table201(), { traits: ['Humanoid', 'Ghoul'] }), '09089')
    s = choose(defeat(s), 'ability.jarEnemy')
    expect(s.encounterDiscard).toHaveLength(0)
    expect(slotCapacity(s, 'a', 'arcane')).toBe(3)
    s = saved(withEnemy(finish(s), { traits: ['Ghoul'] }, 'a'))
    s = choose(attack(s), 'ability.jarCancel')
    expect(me(finish(s)).damage).toBe(0)
    expect(s.encounterDiscard).toHaveLength(1)
    expect(slotCapacity(s, 'a', 'arcane')).toBe(2)
  })
  it('holds two enemies, never Elite ones, and discards them when it leaves play', () => {
    let s = withAsset(table201(), '09089')
    for (let n = 0; n < 2; n++) s = choose(defeat(withEnemy(finish(s))), 'ability.jarEnemy')
    expect(labels(defeat(withEnemy(finish(s))))).not.toContain('ability.jarEnemy')
    s = run(finish(s), { type: 'DiscardAsset', asset: '09089' })
    expect(s.encounterDiscard).toHaveLength(2)
    const elite = withAsset(withEnemy(table201(), { traits: ['Elite'] }), '09089')
    expect(labels(defeat(elite))).not.toContain('ability.jarEnemy')
  })
  it('does not cancel attacks of enemies without a shared trait', () => {
    let s = withAsset(withEnemy(table201(), { traits: ['Ghoul'] }), '09089')
    s = finish(choose(defeat(s), 'ability.jarEnemy'))
    s = attack(withEnemy(s, { traits: ['Creature'] }, 'a'))
    expect(labels(s)).not.toContain('ability.jarCancel')
  })
})

describe('Dimensional Vortex', () => {
  it('sets enemies aside with everything on them and returns them exhausted', () => {
    let s = withEnemy(table201({ hand: ['11124'] }), {}, 'a')
    const id = foe(s).id
    s = {
      ...s,
      enemies: { [id]: { ...foe(s), damageTaken: 2, doom: 1 } },
      treacheries: {
        t1: {
          kind: 'treachery',
          id: 't1',
          code: '10050',
          name: 'Transmogrify',
          keywords: [],
          owner: 'a',
          placement: { type: 'enemy', enemy: id },
        },
      },
    }
    s = take(fire(s, { type: 'investigationPhaseBegins' }))
    expect(Object.keys(s.enemies)).toHaveLength(0)
    expect(Object.keys(s.treacheries)).toHaveLength(0)
    s = finish(run(saved(s), { type: 'EndOfRound' }))
    expect(foe(s)).toMatchObject({
      id,
      damageTaken: 2,
      doom: 1,
      exhausted: true,
      engagedWith: null,
    })
    expect(s.treacheries.t1).toBeDefined()
    expect(s.setAsideEnemies).toBeUndefined()
    // Max once per game.
    s = patch({ hand: ['11124'] })(clear(s))
    expect(labels(fire(s, { type: 'investigationPhaseBegins' }))).not.toContain('ability.playCard')
  })
  it('leaves Elite enemies where they are', () => {
    const s = withEnemy(table201({ hand: ['11124'] }), { traits: ['Elite'] }, 'a')
    expect(labels(fire(s, { type: 'investigationPhaseBegins' }))).not.toContain('ability.playCard')
  })
})

describe('Shrine of the Moirai', () => {
  it('draws an encounter card and returns up to 2 cards with a combined level of 5', () => {
    let s = table201({ hand: ['07310'] })
    s = {
      ...s,
      encounterDeck: [{ kind: 'treachery', code: 'ec-none', name: 'Nothing', keywords: [] }],
    }
    s = finish(playCard(s, '07310'))
    expect(attachment(s)).toMatchObject({ code: '07310', resources: 3 })
    // Any investigator there may use it, with their own discard pile.
    s = patch({ discard: ['50008', '02031', '04270'] }, 'b')(s)
    s = saved(use(s, ':shrine', 'b'))
    expect(attachment(s)).toMatchObject({ exhausted: true, resources: 2 })
    s = choose(s, 'choice.returnLevel', { level: '3' })
    s = choose(s, 'choice.returnLevel', { level: '2' })
    expect(getInvestigator(s, 'b').hand).toEqual(expect.arrayContaining(['50008', '02031']))
    expect(labels(s)).not.toContain('choice.returnLevel')
    expect(ability(clear(s), ':shrine', 'b')).toBeUndefined()
  })
})

/** Resolve tests choosing the only enemy offered, up to a reaction or the end. */
function resolve(s: GameState, stop = ''): GameState {
  for (let n = 0; s.pending && n < 20 && !labels(s).includes(stop); n++) {
    const all = labels(s)
    const steps = ['choice.revealToken', 'choice.applyResults', 'choice.enemy', 'choice.skip']
    const label = steps.find((l) => all.includes(l))
    if (!label) throw new Error(all.join())
    s = choose(s, label)
  }
  return s
}
describe('Spiritual Echo', () => {
  it('performs a fight ability again at its location without its action cost', () => {
    let s = spawnOther(withEnemy(withAsset(table201(), '01060', { uses: 4 }), {}, 'a'))
    s = attached(s, '11075', {}, other(s).id)
    const [near, far] = Object.values(s.enemies)
    s = resolve(use(s, '01060:'), 'ability.echo')
    const actions = me(s).actionsRemaining
    expect(s.enemies[near!.id]!.damageTaken).toBeGreaterThan(0)
    s = choose(saved(s), 'ability.echo')
    s = applyInput(s, {
      investigator: 'a',
      choice: s.pending!.question.choices.findIndex(
        (c) => c.target?.type === 'enemy' && c.target.id === far!.id,
      ),
    })
    s = resolve(s)
    expect(s.enemies[far!.id]!.damageTaken).toBeGreaterThan(0)
    expect(s.assets['01060']!.uses).toBe(2)
    expect(me(s).actionsRemaining).toBe(actions)
    expect(me(s).hand).toContain('11075')
    expect(me(s).location).toBe(s.enemies[near!.id]!.location)
  })
  it('ignores assets without the right traits', () => {
    const s = attached(withAsset(table201(), '04270'), '11075')
    expect(labels(use(s, ':key'))).not.toContain('ability.echo')
  })
})

describe('Explosive Ward', () => {
  it('deals as much damage as empty arcane slots, discarding cards to make room', () => {
    let s = withAsset(withEnemy(table201({ hand: ['09087'] }), {}, 'a'), '01060')
    expect(emptyArcaneSlots(s, 'a')).toBe(1)
    s = playCard(s, '09087')
    expect(labels(s).filter((l) => l === 'choice.payX')).toHaveLength(2)
    const one = finish(choose(s, 'choice.payX', { n: 1 }))
    expect(foe(one).damageTaken).toBe(1)
    expect(one.assets['01060']).toBeDefined()
    let two = saved(choose(s, 'choice.payX', { n: 2 }))
    if (labels(two).includes('choice.discardCard')) two = choose(two, 'choice.discardCard')
    two = finish(two)
    expect(foe(two).damageTaken).toBe(2)
    expect(two.assets['01060']).toBeUndefined()
    expect(me(two).resources).toBe(8)
    expect(me(two).damage).toBe(0)
  })
})

describe('Doppelgänger', () => {
  it('reacts to an enemy leaving: evade it, or move there', () => {
    let s = spawnOther(table201({}, ['a']))
    s = attached(s, '11058', {}, other(s).id)
    s = run(s, { type: 'MoveEnemy', enemy: foe(s).id, location: me(s).location! })
    s = saved(choose(s, 'ability.doppelganger'))
    expect(me(s).hand).toEqual(['11058'])
    expect(labels(s)).toEqual(expect.arrayContaining(['choice.doubleEvade', 'choice.moveTo']))
    expect(foe(finish(choose(s, 'choice.doubleEvade'))).exhausted).toBe(true)
    const to = other(s).id
    expect(me(finish(choose(s, 'choice.moveTo'))).location).toBe(to)
  })
  it('reacts to an enemy entering or being defeated there', () => {
    let s = attached(table201(), '11058')
    s = { ...s, locationAttachments: { 'att-1': { ...attachment(s)!, location: other(s).id } } }
    s = spawnOther(s)
    expect(labels(s)).toContain('ability.doppelganger')
    s = choose(run(s, { type: 'DefeatEnemy', enemy: foe(s).id }), 'ability.doppelganger')
    expect(labels(s)).toContain('choice.moveTo')
    expect(labels(s)).not.toContain('choice.doubleEvade')
  })
})
