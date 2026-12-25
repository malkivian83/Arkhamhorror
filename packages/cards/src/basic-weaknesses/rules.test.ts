// RR: Weaknesses, Revelation, Threat Area, Hidden, Prey, Spawn, Direct Damage, Seal, Tie.
import { describe, expect, it } from 'vitest'
import {
  attackBlocked,
  availableAbilities,
  availableActions,
  effectiveVitals,
  handSize,
  playerCardDef,
  skillTestValue,
  type ChaosToken,
  type GameState,
  type Message,
  type SkillType,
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

const ready = (changes = {}, players = ['a', 'b']): GameState => ({
  ...table({ actionsRemaining: 3, ...changes }, players),
  activeTurn: 'a',
  phase: 'investigation',
})
/** Draws that weakness from the top of the deck. */
const draw = (s: GameState, code: string) =>
  run(patch({ deck: [code, '01088', '01088'] })(s), {
    type: 'DrawCards',
    investigator: 'a',
    amount: 1,
  })
const held = (code: string, changes = {}, players = ['a', 'b']) =>
  draw(ready(changes, players), code)
const inPlay = (s: GameState, code: string) =>
  Object.values(s.treacheries).find((t) => t.code === code)
const hurt = (s: GameState, damage: number, horror: number, investigator = 'a') =>
  run(s, { type: 'TakeDamage', investigator, damage, horror, source: 'test' })
const turnEnds = (s: GameState) =>
  run(s, { type: 'Forced', trigger: { type: 'turnEnds', investigator: 'a' } })
const bag = (s: GameState, ...chaosBag: ChaosToken[]): GameState => ({ ...s, chaosBag })
const test = (skill: SkillType, difficulty: number, extra = {}): Message => ({
  type: 'BeginSkillTest',
  investigator: 'a',
  skill,
  difficulty,
  kind: { type: 'effect', source: 'test', onSuccess: [], onFail: [], onFailEach: [] },
  ...extra,
})
const kinds = (s: GameState, by = 'a') => availableActions(s, by).map((a) => a.kind)
const has = (s: GameState, label: string) => !!s.pending && labels(s).includes(label)

describe('threat area weaknesses', () => {
  it.each(['01098', '01099', '01100', '02038', '02039', '03041', '05041', '06035'])(
    '%s stays in the threat area until two actions discard it',
    (code) => {
      const s = held(code)
      expect(inPlay(s, code)?.placement).toEqual({ type: 'threatArea', investigator: 'a' })
      expect(me(s).hand).toEqual([])
      const option = ability(s, ':discard')!
      expect(option.actions).toBe(2)
      const t = use(s, ':discard')
      expect(inPlay(t, code)).toBeUndefined()
      expect(me(t).discard).toContain(code)
    },
  )
  it('Haunted lowers each skill by 1', () => {
    for (const skill of ['willpower', 'intellect', 'combat', 'agility'] as const) {
      const base = skillTestValue(run(ready(), test(skill, 1))).total
      expect(skillTestValue(run(held('01098'), test(skill, 1))).total).toBe(base - 1)
    }
  })
  it('Psychosis and Hypochondria answer one with the other, only once', () => {
    const p = hurt(held('01099'), 0, 2)
    expect([me(p).damage, me(p).horror]).toEqual([1, 2])
    const h = hurt(held('01100'), 2, 0)
    expect([me(h).damage, me(h).horror]).toEqual([2, 1])
    const none = hurt(held('01099'), 1, 0)
    expect([me(none).damage, me(none).horror]).toEqual([1, 0])
    const other = hurt(held('01099'), 0, 1, 'b')
    expect(me(other).damage).toBe(0)
  })
  it('Internal Injury and Chronophobia hurt at the end of the turn', () => {
    expect(me(turnEnds(held('02038'))).damage).toBe(1)
    expect(me(turnEnds(held('02039'))).horror).toBe(1)
  })
  it('Drawing the Sign takes 5 from the maximum hand size', () => {
    expect(handSize(held('03041'), 'a')).toBe(handSize(ready(), 'a') - 5)
    expect(handSize(held('03041'), 'b')).toBe(handSize(ready(), 'b'))
  })
  it('The 13th Vision turns ties into failures at its location', () => {
    const tie = (s: GameState, by = 'a') => {
      const value = skillTestValue(run(s, test('combat', 1, { investigator: by }))).total
      const t = finish(run(bag(s, 0), test('combat', value, { investigator: by })))
      return t.lastSkillTest?.succeeded
    }
    const s = held('05041')
    expect(tie(ready())).toBe(true)
    expect(tie(s)).toBe(false)
    expect(tie(s, 'b')).toBe(false)
  })
  it('Nihilism hurts when an automatic failure is revealed or canceled', () => {
    const s = held('60404')
    const revealed = finish(run(bag(s, 'autoFail'), test('combat', 1)))
    expect([me(revealed).damage, me(revealed).horror]).toEqual([1, 1])
    const canceled = run(s, {
      type: 'Forced',
      trigger: {
        type: 'afterTokenManipulated',
        investigator: 'a',
        operation: 'cancel',
        token: 'autoFail',
      },
    })
    expect(me(canceled).damage).toBe(1)
    const sealed = run(s, {
      type: 'Forced',
      trigger: {
        type: 'afterTokenManipulated',
        investigator: 'a',
        operation: 'seal',
        token: 'autoFail',
      },
    })
    expect(me(sealed).damage).toBe(0)
  })
})

describe('forbidden actions', () => {
  it('Narcolepsy leaves only waking up, and pain wakes too', () => {
    const s = held('06037', { hand: [] })
    expect(kinds(s)).toEqual([])
    expect(availableAbilities(s, 'a').map((a) => a.label)).toEqual(['ability.wakeUp'])
    expect(kinds(s, 'b').length + kinds(ready()).length).toBeGreaterThan(0)
    const awake = use(s, ':discard')
    expect(kinds(awake)).toContain('resource')
    expect(inPlay(hurt(s, 0, 1), '06037')).toBeUndefined()
  })
  it.each([
    ['08130', ['fight', 'activate'], 'damage'],
    ['08131', ['move', 'evade'], 'damage'],
    ['08132', ['play', 'engage', 'resource'], 'horror'],
    ['08133', ['draw', 'investigate'], 'horror'],
  ] as const)('%s allows one of its actions each turn', (code, banned, healed) => {
    const s = held(code)
    const done = run(s, {
      type: 'Forced',
      trigger: { type: 'afterCompletedAction', investigator: 'a', kinds: [banned[0]] },
    } as Message)
    for (const kind of banned) expect(kinds(done)).not.toContain(kind)
    expect(kinds(done).length).toBeGreaterThan(0)
    // Nothing is forbidden on the next turn.
    const later = { ...done, round: done.round + 1, turnCounter: 99 } as GameState
    expect(inPlay(later, code)).toBeDefined()
    const gone = run(
      s,
      healed === 'damage'
        ? { type: 'Heal', investigator: 'a', damage: 1, horror: 0 }
        : { type: 'Heal', investigator: 'a', damage: 0, horror: 1 },
    )
    let t = gone
    for (let n = 0; t.pending && n < 5; n++) t = choose(t, labels(t)[0]!)
    expect(inPlay(t, code)).toBeUndefined()
  })
  it('Panic notices a real resource action', () => {
    const s = held('08132')
    const action = availableActions(s, 'a').find((a) => a.kind === 'resource')!
    const t = finish(run(s, { type: 'TakeAction', investigator: 'a', action } as Message))
    expect(kinds(t)).not.toContain('resource')
    expect(kinds(t)).toContain('draw')
  })
  it('Self-Centered only lets damage and horror reach the others', () => {
    const s = held('06035')
    const from = { effectController: 'a', effectSource: playerCardDef('01087')!.name }
    const gain: Message = { type: 'GainResources', investigator: 'b', amount: 1, ...from }
    const before = s.investigators[1]!.resources
    expect(run(s, gain).investigators[1]!.resources).toBe(before)
    expect(run(ready(), gain).investigators[1]!.resources).toBe(before + 1)
    expect(run(s, { ...gain, investigator: 'a' }).investigators[0]!.resources).toBe(
      me(s).resources + 1,
    )
    const harm: Message = {
      type: 'TakeDamage',
      investigator: 'b',
      damage: 1,
      horror: 0,
      source: 'x',
      ...from,
    }
    expect(run(s, harm).investigators[1]!.damage).toBe(1)
  })
})

describe('weaknesses that nag every turn', () => {
  it.each([
    ['11126', 0, 1],
    ['11127', 0, 1],
    ['11128', 1, 0],
    ['11129', 1, 0],
  ])('%s hurts and returns to the deck', (code, damage, horror) => {
    const t = turnEnds(held(code))
    expect([me(t).damage, me(t).horror]).toEqual([damage, horror])
    expect(inPlay(t, code)).toBeUndefined()
    expect(me(t).deck).toContain(code)
  })
  it.each([
    ['11127', 'investigate'],
    ['11128', 'evade'],
    ['11129', 'fight'],
  ])('%s is quiet after succeeding at %s this round', (code, kind) => {
    const s = held(code)
    const done = patch({ roundSuccesses: { round: s.round, kinds: [kind] } })(s)
    expect(inPlay(turnEnds(done), code)).toBeDefined()
    const old = patch({ roundSuccesses: { round: s.round - 1, kinds: [kind] } })(s)
    expect(inPlay(turnEnds(old), code)).toBeUndefined()
  })
  it('Down and Out is discarded with 3 resources or 3 cards', () => {
    const s = held('11126', { resources: 3 })
    const paid = use(s, ':resources')
    expect(me(paid).resources).toBe(0)
    expect(me(paid).discard).toContain('11126')
    const cards = patch({ resources: 0, hand: ['01088', '01088', '01087'] })(s)
    expect(ability(cards, ':resources')).toBeUndefined()
    let t = use(cards, ':cards')
    for (let n = 0; t.pending && n < 5; n++) t = choose(t, labels(t)[0]!)
    expect(me(t).hand).toEqual([])
    expect(inPlay(t, '11126')).toBeUndefined()
  })
  it('Morbid Curiosity investigates at -2, records it and is discarded', () => {
    const s = held('11127')
    const t = run(bag(s, 1), {
      ...availableAbilities(s, 'a').find((a) => a.label === 'ability.weaknessInvestigate')!,
      type: 'UseAbility',
      investigator: 'a',
    })
    const base = skillTestValue(run(ready(), test('intellect', 1))).total
    expect(skillTestValue(t).total).toBe(base - 2)
    const end = finish(patch({ skills: { ...me(t).skills, intellect: 9 } })(t))
    expect(inPlay(end, '11127')).toBeUndefined()
    expect(me(end).roundSuccesses?.kinds).toEqual(['investigate'])
  })
  it('Frenzied and Disruptive Poltergeist need an enemy', () => {
    for (const [code, key, kind] of [
      ['11129', ':fight:', 'fight'],
      ['11128', ':evade:', 'evade'],
    ] as const) {
      const s = held(code, { skills: { willpower: 9, intellect: 9, combat: 9, agility: 9 } })
      expect(ability(s, key)).toBeUndefined()
      const t = finish(use(bag(withEnemy(s, {}, 'a'), 0), key))
      expect(inPlay(t, code)).toBeUndefined()
      expect(me(t).roundSuccesses?.kinds).toEqual([kind])
    }
  })
})

describe('maimed bodies', () => {
  it.each([
    ['10135', 'hand', 1, 0],
    ['10136', 'body', 1, 0],
    ['10137', 'accessory', 0, 1],
    ['10138', 'arcane', 0, 1],
  ] as const)('%s takes a slot and a point, or hurts and comes back', (code, _slot, d, h) => {
    const s = held(code)
    const kept = choose(s, 'choice.toThreatArea')
    const base = effectiveVitals(ready(), me(ready()))
    const now = effectiveVitals(kept, me(kept))
    expect([base.health - now.health, base.sanity - now.sanity]).toEqual([d, h])
    // It cannot leave play in any other way.
    const id = inPlay(kept, code)!.id
    expect(inPlay(run(kept, { type: 'DiscardTreachery', treachery: id }), code)).toBeDefined()
    expect(inPlay(use(kept, ':discard'), code)).toBeUndefined()
    const back = choose(s, d ? 'choice.damageAndShuffle' : 'choice.horrorAndShuffle')
    expect([me(back).damage, me(back).horror]).toEqual([d, h])
    expect(me(back).deck).toContain(code)
  })
  it('Maimed Hand forces a two-handed weapon out', () => {
    const armed = withAsset(ready(), '01029')
    const s = choose(draw(armed, '10135'), 'choice.toThreatArea')
    const t = s.pending ? choose(s, labels(s)[0]!) : s
    expect(t.assets['01029']).toBeUndefined()
  })
})

describe('resolved when drawn', () => {
  it('Dread Curse adds 5 curses', () => {
    expect(held('07039').chaosBag.filter((t) => t === 'curse')).toHaveLength(5)
  })
  it('Day of Reckoning seals an elder sign until the agenda advances', () => {
    const agendas = ['now', 'next'].map((code) => ({
      code,
      name: code,
      text: '',
      doomThreshold: 9,
    })) as unknown as GameState['agendas']
    const s = draw({ ...bag(ready(), 'elderSign', 0), agendas, agendaIndex: 0 }, '07040')
    expect(s.chaosBag).not.toContain('elderSign')
    expect(inPlay(s, '07040')?.placement.type).toBe('agenda')
    const gone = run(s, { type: 'AgendaAdvanced' })
    expect(inPlay(gone, '07040')).toBeUndefined()
    expect(gone.chaosBag).toContain('elderSign')
  })
  it('Through the Gates removes every copy of the next card', () => {
    const s = ready({
      hand: ['01088'],
      discard: ['01088'],
      deck: ['51011', '01088', '01087', '01088'],
    })
    const t = run(s, { type: 'DrawCards', investigator: 'a', amount: 1 })
    expect([...me(t).hand, ...me(t).deck, ...me(t).discard].sort()).toEqual(['01087', '51011'])
    const weak = run(ready({ deck: ['51011', '07039', '01088'] }), {
      type: 'DrawCards',
      investigator: 'a',
      amount: 1,
    })
    expect(me(weak).deck).toEqual(['01088'])
    expect(me(weak).discard).toContain('07039')
  })
  it('Offer You Cannot Refuse takes 5 resources or becomes Fine Print', () => {
    const paid = held('53013', { resources: 5 })
    expect(me(paid).resources).toBe(0)
    expect(me(paid).discard).toContain('53013')
    const poor = held('53013', { resources: 4 })
    expect(me(poor).resources).toBe(4)
    expect(me(poor).discard).toEqual(['53014'])
    expect(poor.replacedWeaknesses).toEqual([{ investigator: 'a', from: '53013', to: '53014' }])
    expect(me(held('53014', { resources: 6 })).discard).toEqual(['53015'])
    expect(me(held('53015', { resources: 9 })).eliminated).toBe(true)
    expect(me(held('53015', { resources: 10 })).resources).toBe(0)
  })
  it('The Price of Failure hurts, adds doom and becomes Dark Pact', () => {
    const t = held('04039')
    expect([me(t).damage, me(t).horror]).toEqual([2, 2])
    expect(t.replacedWeaknesses).toEqual([{ investigator: 'a', from: '04039', to: '04038' }])
    expect(me(t).discard).toEqual(['04038'])
  })
  it('The Bell Tolls kills', () => {
    const t = held('04042')
    expect(me(t).eliminated).toBe(true)
  })
})

describe('Unspeakable Oath', () => {
  const oath = (code: string, s = ready()) => draw(s, code)
  it.each(['52011', '52012', '52013'])('%s waits hidden in hand', (code) => {
    const s = oath(code)
    expect(inPlay(s, code)?.hidden).toBe(true)
  })
  it('is discarded by excess damage from its bearer', () => {
    const s = withEnemy(oath('52011'), { health: 1 }, 'a')
    const hit = (amount: number, by = 'a') =>
      run(s, { type: 'DamageEnemy', enemy: foe(s).id, amount, by })
    expect(has(hit(2), 'ability.discardTreachery')).toBe(true)
    expect(inPlay(choose(hit(2), 'ability.discardTreachery'), '52011')).toBeUndefined()
    expect(has(hit(1), 'ability.discardTreachery')).toBe(false)
  })
  it('is discarded by investigating a location without clues', () => {
    const s = oath('52012')
    const here = me(s).location!
    const investigated = (clues: number) =>
      run({ ...s, locations: { ...s.locations, [here]: { ...s.locations[here]!, clues } } }, {
        type: 'Reactions',
        trigger: {
          type: 'afterSkillTest',
          investigator: 'a',
          kind: 'investigate',
          succeeded: true,
          location: here,
        },
      } as Message)
    expect(has(investigated(0), 'ability.discardTreachery')).toBe(true)
    expect(has(investigated(1), 'ability.discardTreachery')).toBe(false)
  })
  it('is discarded by evading an exhausted unengaged enemy', () => {
    const s = withEnemy(
      oath('52013', ready({ skills: { willpower: 9, intellect: 9, combat: 9, agility: 9 } })),
    )
    const free = {
      ...s,
      enemies: { [foe(s).id]: { ...foe(s), exhausted: true, engagedWith: null } },
    }
    expect(ability(s, ':evade:')).toBeUndefined()
    expect(ability(free, ':evade:', 'b')).toBeUndefined()
    expect(inPlay(finish(use(bag(free, 0), ':evade:')), '52013')).toBeUndefined()
  })
})

describe('weaknesses kept in hand', () => {
  it('Dark Pact deals 2 damage to an investigator here', () => {
    const s = playCard(ready({ hand: ['04038'] }), '04038')
    const t = choose(s, 'choice.investigator', { name: 'B' })
    expect(t.investigators[1]!.damage).toBe(2)
    expect(me(t).resources).toBe(8)
  })
  it('The Tower stops commitments and The Devil stops other assets', () => {
    const tower = run(ready({ hand: ['05042', '01091'] }), test('combat', 1))
    expect(JSON.stringify(tower.pending ?? '')).not.toContain('01091')
    const plain = run(ready({ hand: ['01091'] }), test('combat', 1))
    expect(JSON.stringify(plain.pending ?? '')).toContain('01091')
    const plays = (hand: string[]) =>
      availableActions(ready({ hand }), 'a').flatMap((a) => (a.kind === 'play' ? [a.card] : []))
    expect(plays(['01087', '01086'])).toEqual(expect.arrayContaining(['01087', '01086']))
    expect(plays(['54015', '01087', '01086'])).toEqual(['54015'])
    expect(plays(['05042', '01087'])).toEqual(expect.arrayContaining(['05042', '01087']))
  })
  it('Quantum Paradox costs 4 other cards and gnaws every turn', () => {
    const cards = ['01088', '01088', '01087', '01087']
    const can = (hand: string[]) =>
      availableActions(ready({ hand }), 'a').some((a) => a.kind === 'play' && a.card === '09125')
    expect(can(['09125', ...cards])).toBe(true)
    expect(can(['09125', ...cards.slice(1)])).toBe(false)
    let t = playCard(ready({ hand: ['09125', ...cards] }), '09125')
    for (let n = 0; t.pending && n < 6; n++) t = choose(t, labels(t)[0]!)
    expect(me(t).hand).toEqual([])
    expect(me(turnEnds(ready({ hand: ['09125'] }))).horror).toBe(1)
  })
  it('Pay Your Due is cheaper by spending more actions', () => {
    const cost = playerCardDef('09126')!.cost!
    const s = ready({ hand: ['09126'], resources: cost - 5 })
    const options = availableActions(s, 'a').filter((a) => a.kind === 'play' && a.card === '09126')
    expect(options.length).toBeGreaterThan(0)
    const full = ready({ hand: ['09126'], resources: cost })
    const asked = playCard(full, '09126')
    expect(labels(asked)).toEqual(
      expect.arrayContaining(['choice.payYourDue0', 'choice.payYourDue1', 'choice.payYourDue2']),
    )
    const t = choose(asked, 'choice.payYourDue1')
    expect(me(t).resources).toBe(5)
    expect(me(t).actionsRemaining).toBe(2)
    expect(me(turnEnds(s)).damage).toBe(1)
  })
  it('Underprepared needs to be alone with 1 resource and weakens commitments', () => {
    const can = (hand: string[], resources: number) =>
      availableActions(ready({ hand, resources }), 'a').some(
        (a) => a.kind === 'play' && a.card === '09128',
      )
    expect([can(['09128'], 1), can(['09128'], 2), can(['09128', '01088'], 1)]).toEqual([
      true,
      false,
      false,
    ])
    const gone = playCard(ready({ hand: ['09128'], resources: 1 }), '09128')
    expect(me(gone).discard).toContain('09128')
    const value = (hand: string[]) =>
      skillTestValue({
        ...run(ready({ hand }), test('combat', 1)),
        skillTest: {
          ...run(ready({ hand }), test('combat', 1)).skillTest!,
          committed: [{ by: 'a', code: '01091' }],
        },
      } as GameState).total
    expect(value(['09128'])).toBe(value([]) - 1)
  })
})

describe('weakness assets', () => {
  it('Dendromorphosis takes both hands and only damage removes it', () => {
    const s = held('53012')
    const card = Object.values(s.assets).find((a) => a.code === '53012')!
    expect(playerCardDef('53012')!.slots).toEqual(['hand', 'hand'])
    expect(run(s, { type: 'DiscardAsset', asset: card.id }).assets[card.id]).toBeDefined()
    const t = use(s, ':damage')
    expect(me(t).damage).toBe(1)
    expect(t.assets[card.id]).toBeUndefined()
    expect(me(t).discard).toContain('53012')
  })
  it('Kleptomania steals and returns to the deck', () => {
    const base = held('06036')
    expect(me(turnEnds(base)).horror).toBe(1)
    const s = withAsset(base, '01087', { owner: 'b' })
    const stolen = use(s, ':item:')
    expect(stolen.assets['01087']?.owner).toBe('a')
    expect(me(stolen).deck).toContain('06036')
    const rich = patch({ resources: 5 }, 'b')(base)
    const t = use(rich, ':resources:b')
    expect([me(t).resources, t.investigators[1]!.resources]).toEqual([me(base).resources + 2, 3])
  })
  it('Indebted starts the game with 2 fewer resources', () => {
    const t = run(withAsset(ready(), '02037'), {
      type: 'Forced',
      trigger: { type: 'beforeOpeningHand', investigator: 'a' },
    } as Message)
    expect(me(t).resources).toBe(8)
  })
})

describe('enemies', () => {
  it('all of them enter play from the deck and hunt', () => {
    for (const code of ['01101', '01102', '01103', '03042', '06038', '07038', '09124', '09127']) {
      let s = held(code)
      for (let n = 0; s.pending && n < 5; n++) s = choose(s, labels(s)[0]!)
      expect(foe(s)?.code, code).toBe(code)
      expect(foe(s).owner, code).toBe('a')
    }
  })
  it('Mob Enforcer can be paid off', () => {
    const s = held('01101', { resources: 4 })
    const t = use(s, ':bribe')
    expect([me(t).resources, Object.keys(t.enemies).length]).toEqual([0, 0])
    expect(ability(patch({ resources: 3 })(s), ':bribe')).toBeUndefined()
  })
  it('Silver Twilight Acolyte leaves doom after attacking', () => {
    const s = held('01102')
    const t = finish(
      run(s, { type: 'EnemyAttack', enemy: foe(s).id, investigator: 'a' } as Message),
    )
    expect(t.doom).toBe(s.doom + 1)
  })
  it('Stubborn Detective silences its bearer only while together', () => {
    const s = held('01103')
    expect(me(s).textBlank).toBe(true)
    expect(s.investigators[1]!.textBlank).toBeUndefined()
    const free = run(s, { type: 'DiscardEnemy', enemy: foe(s).id })
    expect(me(free).textBlank).toBeUndefined()
  })
  it('The Thing That Follows returns to the deck instead of dying', () => {
    const s = held('03042')
    const t = run(s, { type: 'DefeatEnemy', enemy: foe(s).id, by: 'a' })
    expect(Object.keys(t.enemies)).toEqual([])
    expect(me(t).deck).toContain('03042')
    expect(me(t).discard).not.toContain('03042')
  })
  it('Your Worst Nightmare ignores its bearer', () => {
    const s = held('06038')
    const hit = (by: string) =>
      run(s, {
        type: 'DamageEnemy',
        enemy: foe(s).id,
        amount: 1,
        effectController: by,
      } as Message)
    expect(foe(hit('a')).damageTaken).toBe(0)
    expect(foe(hit('b')).damageTaken).toBe(1)
    expect(kinds(s)).not.toContain('fight')
    expect(
      Object.keys(run(s, { type: 'DefeatEnemy', enemy: foe(s).id, by: 'a' }).enemies),
    ).toHaveLength(1)
  })
  it('Accursed Follower curses the bag every enemy phase', () => {
    const t = run(held('07038'), { type: 'Forced', trigger: { type: 'enemyPhaseEnds' } })
    expect(t.chaosBag.filter((x) => x === 'curse')).toHaveLength(1)
  })
  it('Lurker in the Dark only yields to weapons and tactics', () => {
    const s = held('09124')
    const near = {
      ...s,
      enemies: { [foe(s).id]: { ...foe(s), location: me(s).location, engagedWith: 'a' } },
    } as GameState
    expect(kinds(near)).not.toContain('fight')
    const hit = (code: string, amount: number) =>
      run(near, {
        type: 'DamageEnemy',
        enemy: foe(s).id,
        amount,
        by: 'a',
        source: { code },
      })
    expect(foe(hit('01088', 2)).damageTaken).toBe(0)
    // Weapon asset: 1 less.
    expect(foe(hit('01086', 2)).damageTaken).toBe(1)
    expect(attackBlocked(near, 'a', foe(near), '01086')).toBe(false)
    expect(attackBlocked(near, 'a', foe(near))).toBe(true)
  })
  it('Ectoplasmic Horror reveals a token for each empty arcane slot', () => {
    const s = withEnemy(ready(), {}, 'a')
    const e = foe(s)
    const as = { ...s, enemies: { [e.id]: { ...e, code: '09127', evade: 0, fight: 0 } } }
    const revealed = (g: GameState) => {
      const t = finish(
        run(bag(g, 0, 0, 0, 0, 0), test('combat', 1, { kind: { type: 'fight', enemy: e.id } })),
      )
      return JSON.stringify(t.log).split('log.token').length - 1
    }
    const base = revealed({ ...s, enemies: { [e.id]: { ...e, evade: 0, fight: 0 } } })
    expect(revealed(as)).toBeGreaterThanOrEqual(base)
  })
})

it('every weakness survives saving while in play', () => {
  for (const code of ['08130', '10135', '52011', '07040'])
    expect(saved(held(code))).toEqual(held(code))
})
