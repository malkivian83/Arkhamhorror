import { describe, expect, it } from 'vitest'
import {
  allPlayerCardDefs,
  availableActions,
  cardCost,
  getInvestigator,
  playableHand,
  playerCardBehavior,
  skillTestValue,
  type GameState,
  type Message,
} from '@lcg/engine'
import { choose, ghoul, labels, spawnAt } from '@lcg/engine/testing'
import {
  finish,
  foe,
  me,
  patch,
  playCard,
  run,
  saved,
  table,
  withAsset,
  withEnemy,
} from '../dunwich-pilot/testing'

const BAT = '01074' // Weapon, cost 2, +2 combat
const TOME = '01531' // Old Book of Lore, cost 3
const KNIFE = '01086'
const ALLY = '01018' // Beat Cop, cost 4
const EVENT = '01088' // Emergency Cache, cost 0
const START = { willpower: 4, intellect: 4, combat: 4, agility: 4 }
const start = (changes = {}, players = ['a', 'b']): GameState => ({
  ...patch({ skills: START, ...changes })(table(changes, players)),
  activeTurn: 'a',
  chaosBag: [0],
})
const hurt = (s: GameState) => foe(s).damageTaken
const who = (s: GameState, id: string) => getInvestigator(s, id)
const owned = (s: GameState, code: string) => Object.values(s.assets).find((a) => a.code === code)
const names = (s: GameState, label: string) =>
  s.pending!.question.choices.filter((c) => c.label === label).map((c) => c.params?.card)
const attackable = (changes = {}, players = ['a', 'b']) =>
  withEnemy(start(changes, players), { fight: 2, evade: 2 }, 'a')

describe('Flare', () => {
  it('fights with +3 combat and +2 damage and is exiled, without opportunity attacks', () => {
    let s = attackable({ hand: ['02115'] }, ['a'])
    s = run(s, { type: 'TakeAction', investigator: 'a', action: { kind: 'play', card: '02115' } })
    s = choose(s, 'choice.flareFight')
    expect(me(s).damage).toBe(0)
    s = labels(s).includes('choice.enemy') ? choose(s, 'choice.enemy') : s
    expect(skillTestValue(s).total).toBe(7)
    s = finish(s)
    expect(hurt(s)).toBe(3)
    expect(s.exiled).toEqual([{ investigator: 'a', code: '02115' }])
    expect(me(s).discard).toEqual([])
  })
  it('searches the deck of another investigator, whose Ally returns to its owner', () => {
    let s = attackable({ hand: ['02115'] })
    s = patch({ deck: [EVENT, ALLY, EVENT] }, 'b')(s)
    s = run(s, { type: 'TakeAction', investigator: 'a', action: { kind: 'play', card: '02115' } })
    s = choose(s, 'choice.flareSearch')
    s = choose(s, 'choice.investigator', { name: who(s, 'b').name })
    expect(s.pending!.investigator).toBe('a')
    // Unlike the Fight option, it provokes.
    expect(me(s).damage + me(s).horror).toBeGreaterThan(0)
    s = choose(s, 'choice.takeCard')
    expect(owned(s, ALLY)).toMatchObject({ owner: 'a', originalOwner: 'b' })
    expect(who(s, 'b').deck).toEqual([EVENT, EVENT])
    expect(s.exiled).toHaveLength(1)
    s = run(s, { type: 'DiscardAsset', asset: owned(s, ALLY)!.id })
    expect(who(s, 'b').discard).toEqual([ALLY])
  })
  it('is not exiled when the search finds nothing', () => {
    let s = start({ hand: ['02115'] }, ['a'])
    s = playCard(s, '02115')
    while (s.pending) s = choose(s, labels(s)[0]!)
    expect(s.exiled ?? []).toEqual([])
    expect(me(s).discard).toEqual(['02115'])
  })
})

describe('Charles Ross, Esq.', () => {
  const office = () =>
    patch({ hand: [BAT], resources: 1 }, 'b')(withAsset(start({ resources: 4 }), '03149'))
  it('pays for the Item of another investigator at the location, as much as chosen', () => {
    let s = playCard(office(), BAT, 'b')
    expect(s.pending!.investigator).toBe('a')
    s = choose(s, 'choice.payWithUses', { n: 1 })
    expect(owned(s, BAT)!.owner).toBe('b')
    expect([who(s, 'a').resources, who(s, 'b').resources]).toEqual([3, 0])
  })
  it('returns the card when the contribution is refused and the rest is not enough', () => {
    const s = choose(playCard(office(), BAT, 'b'), 'choice.payWithUses', { n: 0 })
    expect(owned(s, BAT)).toBeUndefined()
    expect(who(s, 'b').hand).toEqual([BAT])
    expect([who(s, 'a').resources, who(s, 'b').resources]).toEqual([4, 1])
  })
  it('only pays for Items, for others and at the same location', () => {
    const b = playerCardBehavior('03149')!
    const s = office(),
      a = s.assets['03149']!
    expect(b.paysForOthers!(s, a, 'b', BAT)).toBe(true)
    expect(b.paysForOthers!(s, a, 'b', ALLY)).toBe(false)
    expect(b.paysForOthers!(patch({ location: 'elsewhere' }, 'b')(s), a, 'b', BAT)).toBe(false)
  })
  it('reduces the cost of only the next Item played at the location', () => {
    let s = run(office(), {
      type: 'DiscountNextAsset',
      investigator: 'a',
      trait: 'Item',
      amount: 1,
    })
    expect([cardCost(s, 'b', BAT), cardCost(s, 'b', ALLY)]).toEqual([1, 4])
    expect(cardCost(patch({ location: 'elsewhere' }, 'b')(s), 'b', BAT)).toBe(2)
    s = saved(s)
    s = playCard(s, BAT, 'b')
    if (s.pending) s = choose(s, 'choice.payWithUses', { n: 0 })
    expect(owned(s, BAT)).toBeDefined()
    expect(who(s, 'b').resources).toBe(0)
    expect(s.nextAssetDiscounts).toBeUndefined()
  })
  it('exhausts for the reduction', () => {
    const s = office()
    const [o] = playerCardBehavior('03149')!.fastOptions!(s, s.assets['03149']!)
    const used = run(s, ...o!.then)
    expect(used.assets['03149']!.exhausted).toBe(true)
    expect(used.nextAssetDiscounts).toHaveLength(1)
    expect(playerCardBehavior('03149')!.fastOptions!(used, used.assets['03149']!)).toEqual([])
  })
})

describe('"You owe me one!"', () => {
  const debt = (cards: string[], changes = {}) =>
    patch({ hand: cards, deck: [KNIFE, KNIFE] }, 'b')(start({ hand: ['05319'], ...changes }))
  const look = (s: GameState) => {
    const next = playCard(s, '05319')
    return labels(next).includes('choice.lookAtHand') ? choose(next, 'choice.lookAtHand') : next
  }
  it('plays an asset from their hand under your control and both draw', () => {
    const s = choose(look(debt([BAT, '01097'])), 'choice.playTheirCard')
    expect(owned(s, BAT)).toMatchObject({ owner: 'a', originalOwner: 'b' })
    expect(me(s).resources).toBe(8)
    expect(me(s).hand).toHaveLength(1)
    expect(who(s, 'b').hand).toEqual(['01097', KNIFE])
    expect(s.borrowedCards).toBeUndefined()
  })
  it('shows the cards that cannot be played', () => {
    let s = look(debt([BAT, '01097'], { resources: 0 }))
    expect(names(s, 'choice.seenCard')).toHaveLength(2)
    s = choose(s, 'choice.seenCard')
    s = choose(s, 'choice.skip')
    expect(who(s, 'b').hand).toEqual([BAT, '01097'])
    expect(me(s).hand).toEqual([])
  })
  it('sends an event to the discard pile of its owner', () => {
    const s = choose(look(debt([EVENT])), 'choice.playTheirCard')
    expect(me(s).resources).toBe(13)
    expect(me(s).discard).toEqual(['05319'])
    expect(who(s, 'b').discard).toEqual([EVENT])
    expect(s.borrowedCards).toBeUndefined()
  })
  it('keeps your own copy of the event apart', () => {
    const s = choose(look(debt([EVENT], { discard: [EVENT] })), 'choice.playTheirCard')
    expect(me(s).discard).toEqual([EVENT, '05319'])
    expect(who(s, 'b').discard).toEqual([EVENT])
  })
})

describe('Untimely Transaction', () => {
  const deal = (resources = 5) =>
    patch({ resources }, 'b')(start({ hand: ['08051', BAT], deck: [KNIFE] }))
  const offer = (s: GameState) => {
    let next = playCard(s, '08051')
    while (next.pending?.investigator === 'a') next = choose(next, labels(next)[0]!)
    return next
  }
  it('lets them pay for and play the revealed Item; you draw and gain its cost', () => {
    const s = choose(offer(deal()), 'choice.playTheirCard')
    expect(owned(s, BAT)).toMatchObject({ owner: 'b', originalOwner: 'a' })
    expect([who(s, 'a').resources, who(s, 'b').resources]).toEqual([12, 3])
    expect(me(s).hand).toEqual([KNIFE])
  })
  it('gives nothing if they decline', () => {
    const s = choose(offer(deal()), 'choice.skip')
    expect(me(s).hand).toEqual([BAT])
    expect(me(s).resources).toBe(10)
  })
  it('cannot be played when nobody could play the Item', () => {
    expect(playerCardBehavior('08051')!.canPlay!(deal(0), 'a')).toBe(false)
  })
})

describe('Black Market', () => {
  const stall = () => {
    let s = patch(
      { deck: [BAT, EVENT, KNIFE], resources: 5 },
      'b',
    )(start({ hand: ['08055'], deck: [EVENT, TOME, KNIFE] }))
    s = run(s, { type: 'Forced', trigger: { type: 'investigationPhaseBegins' } })
    s = choose(s, 'ability.playCard')
    for (const [name, times] of [
      [who(s, 'b').name, 3],
      [who(s, 'a').name, 2],
    ] as const)
      for (let n = 0; n < times; n++)
        if (labels(s).includes('choice.revealFromDeck'))
          s = choose(s, 'choice.revealFromDeck', { name })
    return s
  }
  it('sets aside exactly 5 cards that anyone may play', () => {
    const s = stall()
    expect(s.market).toHaveLength(5)
    expect([who(s, 'a').deck.length, who(s, 'b').deck.length]).toEqual([1, 0])
    expect(playableHand(s, 'a')).toContain(BAT)
    expect(playableHand(s, 'b')).toContain(TOME)
  })
  it('plays an asset and an event that remain of their owners', () => {
    let s = playCard(saved(stall()), BAT)
    expect(owned(s, BAT)).toMatchObject({ owner: 'a', originalOwner: 'b' })
    expect(s.market).toHaveLength(4)
    s = run(s, {
      type: 'PlayCard',
      investigator: 'a',
      code: EVENT,
      borrowed: { owner: 'b', zone: 'market' },
    })
    expect(who(s, 'b').discard).toEqual([EVENT])
    expect(me(s).discard).toEqual(['08055'])
    expect(s.market).toHaveLength(3)
  })
  it('offers the set-aside cards as play actions', () => {
    const s = run(stall(), { type: 'TakeImmediateAction', investigator: 'a' })
    expect(names(s, 'action.play')).toContain('Baseball Bat')
  })
  it('leaves the card set aside if it cannot be paid for', () => {
    const s = playCard(patch({ resources: 0 })(stall()), BAT)
    expect(s.market).toHaveLength(5)
    expect(me(s).hand).toEqual([])
  })
  it('shuffles the rest into their decks when the next investigation phase starts', () => {
    const s = run(stall(), { type: 'InvestigationPhase' })
    expect(s.market).toBeUndefined()
    expect([who(s, 'a').deck.length, who(s, 'b').deck.length]).toEqual([3, 3])
  })
  it('needs 5 cards in the decks', () => {
    const s = patch({ deck: [EVENT] }, 'b')(start({ deck: [EVENT] }))
    expect(playerCardBehavior('08055')!.canPlay!(s, 'a')).toBe(false)
  })
})

/** Take the first option of every mandatory choice until the test asks something else. */
const pick = (s: GameState, ...wanted: string[]) => {
  for (let n = 0; s.pending && n < 12; n++) {
    const label = labels(s).find((l) => wanted.includes(l))
    if (!label) break
    s = choose(s, label)
  }
  return s
}

describe('Hold Up', () => {
  it('is offered as an action without asking about itself endlessly', () => {
    const plays = (s: GameState) =>
      availableActions(s, 'a').filter((x) => x.kind === 'play' && x.card === '10026')
    const s = attackable({ hand: ['10026', '10026', BAT], resources: 1 }, ['a'])
    expect(plays(s)).toHaveLength(1)
    expect(plays(start({ hand: ['10026', BAT], resources: 1 }, ['a']))).toEqual([])
  })
  it('plays the Item for less instead of dealing damage', () => {
    let s = attackable({ hand: ['10026', BAT], resources: 1 }, ['a'])
    s = playCard(s, '10026')
    s = pick(s, 'choice.enemy', 'choice.card', 'action.fight')
    expect(s.skillTest!.kind).toMatchObject({ type: 'fight', noDamage: true })
    s = finish(s)
    expect(hurt(s)).toBe(0)
    expect(owned(s, BAT)).toBeDefined()
    expect(me(s).resources).toBe(0)
    expect(me(s).hand).toEqual([])
  })
  it('keeps the Item after a failure or when it is still too expensive', () => {
    for (const [bag, fight] of [
      [-8, 2],
      [0, 4],
    ] as const) {
      let s = withEnemy(start({ hand: ['10026', BAT], resources: 1 }, ['a']), { fight }, 'a')
      s = { ...s, chaosBag: [bag] }
      s = finish(pick(playCard(s, '10026'), 'choice.enemy', 'choice.card', 'action.fight'))
      expect(owned(s, BAT)).toBeUndefined()
      expect(me(s).hand).toEqual([BAT])
      expect(hurt(s)).toBe(0)
    }
  })
})

describe('"Throw the Book at Them!"', () => {
  const thrown = () => {
    let s = withAsset(
      attackable({ hand: ['10049'], deck: [KNIFE, KNIFE, KNIFE, KNIFE] }, ['a']),
      TOME,
    )
    s = pick(playCard(s, '10049'), 'choice.card', 'choice.enemy')
    expect(skillTestValue(s).total).toBe(7)
    return pick(s, 'choice.revealToken', 'choice.applyResults', 'choice.continue')
  }
  it('evades the enemy automatically', () => {
    const s = finish(choose(thrown(), 'choice.autoEvade'))
    expect(foe(s)).toMatchObject({ exhausted: true, engagedWith: null })
    expect(hurt(s)).toBe(1)
  })
  it('uses the Tome after the attack, still paying its other costs', () => {
    let s = choose(thrown(), 'choice.useAfterAttack')
    s = pick(s, 'choice.continue', 'choice.applyResults')
    expect(s.skillTest).toBeNull()
    s = choose(
      s,
      labels(s).find((l) => l !== 'choice.skip')!,
    )
    expect(s.assets[TOME]!.exhausted).toBe(true)
    expect(me(s).actionsRemaining).toBe(start().investigators[0]!.actionsRemaining)
  })
})

describe('False Surrender', () => {
  it('plays a Weapon for 1 less and fights with agility, without its combat bonus', () => {
    let s = attackable({ hand: ['10070', BAT], resources: 2, skills: { ...START, agility: 6 } }, [
      'a',
    ])
    s = pick(playCard(s, '10070'), 'choice.enemy', 'choice.card')
    expect(me(s).resources).toBe(0)
    s = choose(s, 'choice.fightWithAgility')
    s = pick(s, 'ability.fightWith')
    expect(s.skillTest).toMatchObject({ skill: 'agility' })
    expect(skillTestValue(s).total).toBe(6)
    s = finish(s)
    expect(hurt(s)).toBe(2)
  })
  it('may decline the attack', () => {
    let s = attackable({ hand: ['10070', BAT] }, ['a'])
    s = choose(pick(playCard(s, '10070'), 'choice.enemy', 'choice.card'), 'choice.skip')
    expect(owned(s, BAT)).toBeDefined()
    expect(s.skillTest).toBeNull()
  })
})

const noVirtual = (s: GameState) => Object.values(s.assets).every((a) => !a.virtual)

describe('Knowledge is Power', () => {
  it('uses a controlled exhausted Tome without paying anything', () => {
    let s = withAsset(start({ hand: ['05231'], deck: [KNIFE, KNIFE, KNIFE] }, ['a']), TOME, {
      exhausted: true,
    })
    const actions = me(s).actionsRemaining
    s = pick(playCard(s, '05231'), 'choice.card')
    s = pick(s, 'choice.investigator', 'choice.takeCard')
    expect(me(s).hand.length).toBeGreaterThan(0)
    expect(me(s).actionsRemaining).toBe(actions)
  })
  it('uses a Spell from hand that never enters play, then may discard it to draw', () => {
    const SHRIVEL = '01060'
    let s = attackable({ hand: ['05231', SHRIVEL], deck: [KNIFE] }, ['a'])
    s = pick(playCard(s, '05231'), 'choice.revealCard')
    s = pick(s, 'ability.fightWith', 'ability.castFight', ...(s.skillTest ? [] : labels(s)))
    expect(s.skillTest!.kind.type).toBe('fight')
    expect(s.skillTest!.skill).toBe('willpower')
    s = pick(s, 'choice.revealToken', 'choice.applyResults', 'choice.continue')
    expect(hurt(s)).toBe(2)
    expect(noVirtual(s)).toBe(true)
    s = choose(s, 'choice.discardToDraw')
    expect(me(s).hand).toEqual([KNIFE])
    expect(me(s).discard).toContain(SHRIVEL)
  })
  it('is only for your turn and needs a usable ability', () => {
    const can = playerCardBehavior('05231')!.canPlay!
    const s = withAsset(start({}, ['a']), TOME)
    expect(can(s, 'a')).toBe(true)
    expect(can({ ...s, activeTurn: 'b' }, 'a')).toBe(false)
    expect(can(start({ hand: [BAT] }, ['a']), 'a')).toBe(false)
  })
})

describe('Dirty Deeds', () => {
  const LUGER = '11050'
  it('plays an Illicit asset from the deck and uses it for free', () => {
    let s = attackable({ hand: ['10080'], deck: [KNIFE, LUGER, KNIFE] }, ['a'])
    s = pick(playCard(s, '10080'), 'choice.takeCard')
    const gun = owned(s, LUGER)!
    const uses = gun.uses
    expect(me(s).deck).toEqual([KNIFE, KNIFE])
    s = pick(s, ...labels(s).filter((l) => l !== 'choice.skip'))
    expect(s.skillTest!.kind.type).toBe('fight')
    expect(s.assets[gun.id]!.uses).toBe(uses)
  })
  it('leaves unaffordable cards in the deck and spends an additional action', () => {
    let s = start({ hand: ['10080'], deck: [KNIFE, LUGER], resources: 1 }, ['a'])
    s = playCard(s, '10080')
    if (s.pending) s = choose(s, 'choice.skip')
    expect([...me(s).deck].sort()).toEqual([KNIFE, LUGER].sort())
    expect(playerCardBehavior('10080')!.additionalPlayActions).toBe(1)
  })
})

describe('Pushed to the Limit', () => {
  it('uses a discarded Weapon and shuffles it into the deck', () => {
    let s = attackable({ hand: ['10113'], discard: [BAT], deck: [EVENT] }, ['a'])
    s = pick(playCard(s, '10113'), 'choice.card', 'ability.fightWith')
    expect(skillTestValue(s).total).toBe(6)
    expect(me(s).discard).toContain(BAT)
    s = finish(s)
    expect(hurt(s)).toBe(2)
    expect(noVirtual(s)).toBe(true)
    expect(me(s).discard).toEqual(['10113'])
    expect([...me(s).deck].sort()).toEqual([BAT, EVENT].sort())
  })
  it('needs an [action] ability that can be resolved', () => {
    const can = playerCardBehavior('10113')!.canPlay!
    expect(can(start({ discard: [BAT] }, ['a']), 'a')).toBe(false)
    expect(can(attackable({ discard: [TOME] }, ['a']), 'a')).toBe(false)
  })
})

describe('Motivational Speech', () => {
  it('lets another investigator play an Ally for free and use it ignoring its costs', () => {
    const COP = '01018'
    let s = withEnemy(
      patch({ hand: [COP], resources: 0 }, 'b')(start({ hand: ['11116'] })),
      { health: 12 },
      'b',
    )
    s = playCard(s, '11116')
    s = pick(s, 'choice.investigator')
    expect(s.pending!.investigator).toBe('b')
    s = choose(s, 'choice.playFree')
    expect(owned(s, COP)).toMatchObject({ owner: 'b' })
    const option = labels(s).find((l) => l !== 'choice.skip')
    expect(option).toBeDefined()
    s = choose(s, option!)
    s = pick(s, 'choice.enemy')
    expect(hurt(s)).toBe(1)
    // Discarding it was the cost.
    expect(owned(s, COP)).toBeDefined()
  })
  it('belongs only in Civic, Performer or Socialite decks', () => {
    expect(playerCardBehavior('11116')!.requiredInvestigatorTraits).toEqual([
      'Civic',
      'Performer',
      'Socialite',
    ])
  })
})

describe('Memories of Another Life', () => {
  const recall = (bag: number) => {
    let s = attackable({ hand: ['11125'], resources: 0, deck: [EVENT] }, ['a'])
    s = { ...s, chaosBag: [bag] }
    s = run(s, {
      type: 'TakeAction',
      investigator: 'a',
      action: { kind: 'fight', enemy: foe(s).id },
    })
    s = choose(s, 'choice.commit')
    return pick(s, 'choice.revealToken', 'choice.applyResults', 'choice.continue')
  }
  it('is removed from the game to play any level 0 card at no cost', () => {
    let s = recall(0)
    s = choose(s, 'choice.searchCollection')
    s = choose(s, 'choice.collection_guardian_asset')
    expect(names(s, 'choice.playFree')).toContain('Beat Cop')
    s = choose(s, 'choice.back')
    s = choose(s, 'choice.collection_survivor_asset')
    s = finish(choose(s, 'choice.playFree', { card: 'Baseball Bat' }))
    expect(owned(s, '01074') ?? owned(s, '01574')).toMatchObject({ owner: 'a' })
    expect(me(s).discard).toEqual([])
    expect(me(s).resources).toBe(0)
  })
  it('offers no signature, weakness, permanent or higher-level cards', () => {
    let s = choose(recall(0), 'choice.searchCollection')
    const signatures = new Set(allPlayerCardDefs().flatMap((d) => d.signatures ?? []))
    const offered: string[] = []
    for (const label of labels(s)) {
      s = choose(s, label)
      for (const c of s.pending!.question.choices) {
        const play = c.then[0] as Extract<Message, { type: 'PlayCard' }> | undefined
        if (play?.type === 'PlayCard') offered.push(play.code)
      }
      s = choose(s, 'choice.back')
    }
    expect(offered.length).toBeGreaterThan(100)
    expect(offered.filter((c) => signatures.has(c))).toEqual([])
    const defs = new Map(allPlayerCardDefs().map((d) => [d.code, d]))
    expect(offered.filter((c) => defs.get(c)!.xp !== 0 || defs.get(c)!.weakness)).toEqual([])
  })
  it('does nothing after a failure and stays in the discard pile if declined', () => {
    expect(labels(recall(-8))).not.toContain('choice.searchCollection')
    expect(me(finish(recall(0))).discard).toEqual(['11125'])
  })
})

it('keeps a borrowed play through a save', () => {
  const s = patch({ hand: [BAT] }, 'b')(start({ hand: ['05319'] }))
  const asked = saved(playCard(s, '05319'))
  expect(labels(asked).length).toBeGreaterThan(0)
  expect(spawnAt(me(s).location!, ghoul)).toBeDefined()
})
