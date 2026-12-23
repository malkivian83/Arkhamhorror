import { describe, expect, it } from 'vitest'
import {
  availableAbilities,
  cardCost,
  playerCardDef,
  type GameState,
  type Trigger,
} from '@lcg/engine'
import { labels, spawnAt } from '@lcg/engine/testing'
import {
  finish,
  foe,
  me,
  patch,
  playCard,
  run,
  use,
  withAsset,
  withEnemy,
} from '../dunwich-pilot/testing'
import { answer, fast, here, neighbour, owning, reactions, turn, sheet } from './testing'

describe('Damning Testimony (09059)', () => {
  const file = (options: string[], enemy = {}, bag = 9) => {
    const s = here(withAsset(turn([bag]), '09059', { customization: sheet('09059', options) }), {
      clues: 4,
      shroud: 3,
    })
    const [near, to] = neighbour(s, { clues: 3 })
    return run(
      near,
      spawnAt(to, {
        ...(foe(withEnemy(s)) as never as object),
        kind: 'enemy',
        health: 2,
        name: 'Far',
        ...enemy,
      } as never),
    )
  }
  it('discovers a clue here and another where the enemy is', () => {
    const s = use(file([]), ':investigate')
    const t = answer(s, 'choice.testimonyClue')
    expect(me(finish(t)).clues).toBe(2)
    expect(t.assets['09059']).toMatchObject({ uses: 2, exhausted: true })
    expect(labels(t)).not.toContain('choice.testimonyClue')
  })
  it('Extort evades and Expose discards for its remaining health', () => {
    let s = answer(use(file(['extort', 'expose']), ':investigate'), 'choice.testimonyEvade')
    expect(foe(s).exhausted).toBe(true)
    s = answer(s, 'choice.testimonyDiscard')
    expect(s.enemies).toEqual({})
    expect(s.assets['09059']!.uses).toBe(0)
    expect(
      labels(
        answer(
          use(file(['expose'], { traits: ['Elite'] }), ':investigate'),
          'choice.testimonyClue',
        ),
      ),
    ).not.toContain('choice.testimonyDiscard')
    expect(
      labels(answer(use(file(['expose'], { health: 4 }), ':investigate'), 'choice.testimonyClue')),
    ).not.toContain('choice.testimonyDiscard')
  })
  it('Blackmail adds 2 intellect; Surveil investigates over there', () => {
    const clues = (options: string[], bag: number) =>
      me(finish(use(file(options, {}, bag), ':investigate'))).clues
    expect(clues([], -2)).toBe(0)
    expect(clues(['blackmail'], -2)).toBe(1)
    const there = (options: string[]) =>
      availableAbilities(file(options), 'a').filter((o) => o.label === 'ability.testimonyThere')
    expect(there([])).toHaveLength(0)
    expect(there(['surveil'])).toHaveLength(1)
    const s = file(['surveil'])
    const t = finish(run(s, { ...there(['surveil'])[0]!, type: 'UseAbility', investigator: 'a' }))
    expect(me(t).clues).toBe(1)
    expect(t.locations[foe(s).location]!.clues).toBe(2)
  })
})

describe('Friends in Low Places (09060)', () => {
  // Tome: Medical Texts; Item too. Shrivelling: Spell.
  const deck = ['01035', '01060', '01060', '01060', '01060', '01088', '01016']
  const call = (options: string[], recorded = ['trait:Tome']) =>
    playCard(owning('09060', options, recorded)(patch({ hand: ['09060'], deck })(turn())), '09060')
  it('pays 1 for each matching card among the top 6 and shuffles the rest', () => {
    const s = call([])
    expect(labels(s)).toEqual(['choice.friendsPay', 'choice.friendsDone'])
    const t = answer(s, 'choice.friendsPay', 'choice.friendsDone')
    expect(me(t)).toMatchObject({ hand: ['01035'], resources: 9 })
    expect([...me(t).deck].sort()).toEqual(deck.slice(1).sort())
  })
  it('Experienced looks 3 deeper', () => {
    const labelsOf = (options: string[]) => call(options, ['trait:Firearm'])
    expect(labels(labelsOf([]))).not.toContain('choice.friendsPay')
    expect(labels(labelsOf(['experienced']))).toContain('choice.friendsPay')
  })
  it('Versatile takes one card with both traits at no cost', () => {
    const s = call(['versatile'], ['trait:Tome', 'trait:Item'])
    const t = answer(s, 'choice.friendsFree', 'choice.friendsDone')
    expect(me(t)).toMatchObject({ hand: ['01035'], resources: 10 })
    expect(labels(call(['versatile'], ['trait:Tome', 'trait:Spell']))).not.toContain(
      'choice.friendsFree',
    )
  })
  it('Clever stacks the rest in order; Swift plays a card paying its cost', () => {
    let s = answer(call(['clever', 'swift']), 'choice.friendsPay', 'choice.friendsDone')
    s = answer(s, 'choice.friendsOrder', ['choice.friendsNext', { card: 'Emergency Cache' }])
    while (labels(s).includes('choice.friendsNext')) s = answer(s, 'choice.friendsNext')
    expect(me(s).deck[0]).toBe('01088')
    expect(me(s).deck.at(-1)).toBe('01016')
    s = finish(answer(s, 'ability.playCard'))
    expect(Object.values(s.assets).map((a) => a.code)).toContain('01035')
    expect(me(s).resources).toBe(10 - 1 - playerCardDef('01035')!.cost!)
  })
  it('Bolstering lasts for the phase; Helpful lets another investigator resolve it', () => {
    const s = answer(call(['bolstering']), 'choice.friendsPay', 'choice.friendsDone')
    expect(me(s).phaseWildCards).toBeDefined()
    const helped = answer(call(['helpful']), ['choice.investigator', { name: 'B' }])
    expect(helped.pending!.investigator).toBe('b')
  })
  it('Prompt is played in any fast window', () => {
    const offered = (options: string[]) =>
      labels(
        fast(owning('09060', options, ['trait:Tome'])(patch({ hand: ['09060'], deck })(turn()))),
      ).filter((l) => l !== 'choice.skip')
    expect(offered([])).toEqual([])
    expect(offered(['prompt'])).toEqual(['ability.playFastFor'])
  })
})

describe('Honed Instinct (09061)', () => {
  const ready = (options: string[]) => owning('09061', options)(patch({ hand: ['09061'] })(turn()))
  const offered = (options: string[], t: Trigger) => labels(reactions(ready(options), t)).length > 0
  const succeed: Trigger = {
    type: 'afterSkillTest',
    investigator: 'a',
    kind: 'effect',
    succeeded: true,
    margin: 3,
  }
  it.each<[string, Trigger]>([
    ['killerInstinct', { type: 'afterEngage', investigator: 'a', enemy: 'x' } as Trigger],
    [
      'gutReaction',
      { type: 'treacheryEntersThreatArea', investigator: 'a', treachery: 'x' } as Trigger,
    ],
    [
      'muscleMemory',
      { type: 'afterPlayAsset', investigator: 'a', asset: 'x' } as unknown as Trigger,
    ],
    ['situationalAwareness', { type: 'afterRevealLocation', location: 'B' } as unknown as Trigger],
    [
      'reflexResponse',
      { type: 'afterTakeDamage', investigator: 'a', damage: 1, horror: 0 } as unknown as Trigger,
    ],
  ])('%s adds its play condition', (option, trigger) => {
    expect(offered([], trigger)).toBe(false)
    expect(offered([option], trigger)).toBe(true)
  })
  it('takes an action, once per round', () => {
    let s: GameState = answer(reactions(ready([]), succeed), 'ability.playCard')
    expect(me(s).discard).toEqual(['09061'])
    expect(me(s).resources).toBe(9)
    expect(s.pending).not.toBeNull()
    s = answer(s, 'action.resource')
    expect(me(s).resources).toBe(10)
    expect(labels(reactions(patch({ hand: ['09061'] })(s), succeed))).toEqual([])
  })
  it('Impulse Control is free; Force of Habit takes two and leaves the game', () => {
    expect(cardCost(ready(['impulseControl']), 'a', '09061')).toBe(0)
    let s = answer(
      reactions(ready(['forceOfHabit']), succeed),
      'ability.playCard',
      'choice.instinctTwo',
      'action.resource',
      'action.resource',
    )
    s = finish(s)
    expect(me(s)).toMatchObject({ discard: [], resources: 11 })
  })
})
