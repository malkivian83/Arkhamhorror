import { describe, expect, it } from 'vitest'
import {
  dispatch,
  effectiveVitals,
  playerCardBehavior,
  playerCardDef,
  skillTestValue,
  slotCapacity,
  type ChaosToken,
  type GameState,
  type Message,
  type SkillType,
} from '@lcg/engine'
import { choose, labels } from '@lcg/engine/testing'
import {
  cardPool,
  deckIssues,
  isStandard,
  newCampaign,
  startScenario,
  type Campaign,
} from '@lcg/cards'
import { finish, me, patch, run, saved, table, withAsset } from '../dunwich-pilot/testing'
import { TAROT, type Tarot } from './tarot'

const OBSERVED = '54013'
const ROLAND = '01001'
const def = playerCardDef(ROLAND)!
/** A legal Roland Banks deck with simple level 0 cards. */
const DECK = [
  ...def.signatures!,
  ...cardPool(ROLAND)
    .filter(
      (c) =>
        c.xp === 0 &&
        isStandard(c.code) &&
        !c.customizable &&
        !c.bonded &&
        !playerCardBehavior(c.code)?.permanent &&
        c.class === 'guardian' &&
        (c.deckLimit ?? 2) === 2,
    )
    .slice(0, 30)
    .map((c) => c.code),
]
const mine = (s: GameState) => Object.values(s.assets).find((a) => a.code === OBSERVED)!
/** A game in progress with that tarot card already in front of its owner. */
const reading = (tarot: Tarot, s = table({}, ['a', 'b'])) =>
  withAsset(s, OBSERVED, { abilityState: { tarot } })
const forced = (s: GameState, trigger: Extract<Message, { type: 'Forced' }>['trigger']) =>
  run(s, { type: 'Forced', trigger })
const begin = (s: GameState) => forced(s, { type: 'gameBegins', openingHands: {} })

const campaign = (extra: string[] = []): Campaign => {
  const c = newCampaign('brethren-of-ash', [{ investigator: ROLAND, cards: DECK }], 'standard')
  c.investigators[0]!.deck.push(OBSERVED, ...extra)
  return c
}
/** Starts real games until the tarot card is offered, and chooses it. */
const setup = (tarot: Tarot, c = campaign(), interactive = false): GameState => {
  for (let seed = 1; seed < 200; seed++) {
    const s = startScenario(c, seed, interactive)
    let t = s
    for (let n = 0; n < 30 && t.pending?.question.prompt !== 'prompt.tarot'; n++)
      t = dispatch({ ...t, pending: null }, ...t.pending!.question.choices[0]!.then)
    if (labels(t).includes('tarot.' + tarot)) return choose(saved(t), 'tarot.' + tarot)
  }
  throw new Error('Never offered: ' + tarot)
}

describe('the reading', () => {
  it('offers three different cards before resources and the opening hand', () => {
    const seen = new Set<string>()
    for (let seed = 1; seed <= 60; seed++) {
      const s = startScenario(campaign(), seed, false)
      expect(s.pending?.question.prompt).toBe('prompt.tarot')
      expect(new Set(labels(s)).size).toBe(3)
      expect(me(s).resources).toBe(0)
      expect(me(s).hand).toEqual([])
      labels(s).forEach((l) => seen.add(l))
    }
    expect(seen.size).toBe(22)
  })
  it.each(TAROT)('%s can be chosen in a real game, which then begins', (tarot) => {
    let s = setup(tarot)
    expect(mine(s).abilityState?.tarot).toBe(tarot)
    for (let n = 0; s.pending && s.round < 1 && n < 30; n++)
      s = dispatch({ ...saved(s), pending: null }, ...s.pending!.question.choices[0]!.then)
    expect(s.round).toBe(1)
    expect(me(s).hand.length).toBeGreaterThanOrEqual(4)
  })
  it('is one permanent card per investigator that is never in the deck', () => {
    const s = startScenario(campaign(), 1, false)
    expect(me(s).deck).not.toContain(OBSERVED)
    expect(playerCardDef(OBSERVED)?.deckLimit).toBe(1)
    expect(deckIssues(campaign([OBSERVED])).length).toBeGreaterThan(deckIssues(campaign()).length)
  })
})

describe('setup', () => {
  it('The Magician gives 3 additional resources and The Chariot 2 cards', () => {
    const plain = setup('death')
    expect(me(setup('magician')).resources).toBe(me(plain).resources + 3)
    expect(me(setup('chariot')).hand).toHaveLength(me(plain).hand.length + 2)
  })
  it('The Hanged Man allows up to two additional mulligans', () => {
    let s = setup('hangedMan', campaign(), true)
    for (let n = 0; n < 9 && !s.pending?.question.mulligan; n++)
      s = dispatch({ ...s, pending: null }, ...s.pending!.question.choices[0]!.then)
    const swap = () => {
      const size = me(s).hand.length
      s = choose(s, 'choice.mulliganCard')
      expect(me(s).hand).toHaveLength(size - 1)
      s = choose(saved(s), 'choice.mulliganDone')
      expect(me(s).hand).toHaveLength(size)
    }
    swap()
    expect(s.pending?.question.prompt).toBe('prompt.extraMulligan')
    swap()
    expect(s.pending?.question.prompt).toBe('prompt.extraMulligan')
    const total = me(s).deck.length + (me(s).setAsideOpening?.length ?? 0)
    swap()
    expect(s.pending?.question.mulligan).toBeFalsy()
    expect(me(s).setAsideOpening).toBeUndefined()
    expect(me(s).deck).toHaveLength(total)
  })
  it('an additional mulligan can be declined, and others get only one', () => {
    for (const tarot of ['hangedMan', 'death'] as const) {
      let s = setup(tarot, campaign(), true)
      for (let n = 0; n < 9 && !s.pending?.question.mulligan; n++)
        s = dispatch({ ...s, pending: null }, ...s.pending!.question.choices[0]!.then)
      s = choose(choose(s, 'choice.mulliganCard'), 'choice.mulliganDone')
      if (tarot === 'hangedMan') s = choose(s, 'choice.keepHand')
      expect(s.pending?.question.mulligan).toBeFalsy()
      expect(me(s).setAsideOpening).toBeUndefined()
    }
  })
  it('The Tower removes a chosen basic weakness only for this game', () => {
    const c = campaign()
    const weakness = c.investigators[0]!.deck.find(
      (code) => playerCardDef(code)?.weakness === 'basicweakness',
    )!
    expect(weakness).toBeDefined()
    let s = setup('tower', c)
    expect(s.pending?.question.prompt).toBe('prompt.tarotTower')
    const copies = (g: GameState) =>
      [...me(g).deck, ...me(g).hand, ...me(g).discard].filter((x) => x === weakness).length
    const before = copies(s)
    s = choose(s, 'choice.card')
    expect(copies(s)).toBe(before - 1)
    expect(c.investigators[0]!.deck).toContain(weakness)
  })
})

describe('when the game begins', () => {
  it('The Lovers search for an Ally', () => {
    const s = begin(
      reading('lovers', patch({ deck: ['01088', '01018', '01016'], hand: [] })(table())),
    )
    const t = s.pending
      ? choose(
          s,
          labels(s).find((l) => l !== 'choice.skip')!,
        )
      : s
    expect(me(t).hand).toEqual(['01018'])
    expect([...me(t).deck].sort()).toEqual(['01016', '01088'])
  })
  it('Strength plays an asset at -2 cost, or nothing', () => {
    // Machete costs 3; an event is never offered.
    const s = begin(reading('strength', patch({ hand: ['01020', '01088'], resources: 1 })(table())))
    expect(labels(s)).toEqual(['choice.card', 'choice.skip'])
    const t = finish(choose(s, 'choice.card'))
    expect(Object.values(t.assets).map((a) => a.code)).toContain('01020')
    expect(me(t).resources).toBe(0)
    expect(me(choose(s, 'choice.skip')).hand).toHaveLength(2)
    const poor = begin(reading('strength', patch({ hand: ['01020'], resources: 0 })(table())))
    expect(poor.pending).toBeNull()
  })
  it.each(['hand', 'arcane', 'accessory', 'body', 'ally', 'tarot'] as const)(
    'The Devil gives an additional %s slot',
    (slot) => {
      const s = begin(reading('devil'))
      const before = slotCapacity(s, 'a', slot)
      const t = choose(s, 'slot.' + slot)
      expect(slotCapacity(t, 'a', slot)).toBe(before + 1)
      expect(slotCapacity(t, 'b', slot)).toBe(before)
    },
  )
  it('Judgement swaps one skull for a 0, outside the campaign bag', () => {
    const bag: ChaosToken[] = ['skull', 'skull', -1]
    const s = begin(reading('judgement', { ...table(), chaosBag: bag }))
    expect([...s.chaosBag].map(String).sort()).toEqual(['-1', '0', 'skull'])
    expect(s.campaignLog?.chaosTokens ?? []).toEqual([])
    expect(begin(reading('judgement', { ...table(), chaosBag: [1] })).chaosBag).toEqual([1])
  })
})

describe('during the game', () => {
  const test = (s: GameState, skill: SkillType, investigator = 'a') =>
    run(
      { ...s, interactive: true },
      {
        type: 'BeginSkillTest',
        investigator,
        skill,
        difficulty: 1,
        kind: { type: 'effect', source: 'x', onSuccess: [], onFail: [], onFailEach: [] },
      },
    )
  it.each([
    ['highPriestess', 'intellect', 'combat'],
    ['empress', 'agility', 'combat'],
    ['emperor', 'combat', 'agility'],
    ['hierophant', 'willpower', 'combat'],
  ] as const)('%s adds 1 to the first %s test each round', (tarot, skill, other) => {
    const base = { ...table({}, ['a', 'b']), chaosBag: [0] as ChaosToken[] }
    const bonus = (s: GameState, k: SkillType, by = 'a') => {
      const t = test(s, k, by)
      return skillTestValue(t).total - t.investigators.find((i) => i.id === by)!.skills[k]
    }
    const s = reading(tarot, base)
    expect(bonus(s, skill)).toBe(1)
    expect(bonus(s, other)).toBe(0)
    expect(bonus(s, skill, 'b')).toBe(0)
    // Another skill does not use it up; the first test of its own does, until next round.
    expect(bonus(finish(test(s, other)), skill)).toBe(1)
    const after = finish(test(s, skill))
    expect(bonus(after, skill)).toBe(0)
    expect(bonus({ ...after, round: after.round + 1 }, skill)).toBe(1)
  })
  it('The Hermit raises the hand size by 3', () => {
    const cards = Array.from({ length: 12 }, () => '01088')
    const check = (tarot: Tarot) =>
      me(
        finish(
          run(reading(tarot, patch({ hand: cards })(table())), {
            type: 'CheckHandSize',
            investigator: 'a',
          }),
        ),
      ).hand.length
    expect(check('hermit')).toBe(11)
    expect(check('death')).toBe(8)
  })
  it('Death and Temperance raise health and sanity', () => {
    const plain = effectiveVitals(table(), me(table()))
    const of = (tarot: Tarot) => {
      const s = reading(tarot)
      return effectiveVitals(s, me(s))
    }
    expect(of('death')).toEqual({ ...plain, health: plain.health + 1 })
    expect(of('temperance')).toEqual({ ...plain, sanity: plain.sanity + 1 })
  })
  it('Wheel of Fortune turns an automatic failure into a 0 once each act', () => {
    const reveal = (s: GameState) => {
      const t = test({ ...s, chaosBag: ['autoFail'] }, 'combat')
      return dispatch({ ...t, pending: null }, { type: 'RevealChaosToken' })
    }
    const s = reveal(reading('wheelOfFortune'))
    expect(labels(s)).toContain('ability.tarotWheel')
    const t = choose(s, 'ability.tarotWheel')
    expect(t.skillTest?.autoFail).toBeFalsy()
    expect(t.skillTest?.tokens).toEqual([0])
    const later = finish(t)
    expect(labels(reveal(later))).not.toContain('ability.tarotWheel')
    const act = later.acts[later.actIndex]!
    const next = { ...later, acts: [...later.acts, act], actIndex: later.actIndex + 1 }
    expect(labels(reveal(next))).toContain('ability.tarotWheel')
  })
  it('The Star heals after an elder sign', () => {
    const reveal = (changes: object, bag: ChaosToken[] = ['elderSign']) => {
      const t = test(reading('star', { ...patch(changes)(table()), chaosBag: bag }), 'combat')
      return dispatch({ ...t, pending: null }, { type: 'RevealChaosToken' })
    }
    const s = choose(reveal({ damage: 2, horror: 2 }), 'ability.tarotStar')
    expect(labels(s)).toEqual(['choice.healDamage', 'choice.healHorror'])
    const healed = choose(s, 'choice.healDamage')
    expect(me(healed)).toMatchObject({ damage: 1, horror: 2 })
    expect(labels(healed)).not.toContain('ability.tarotStar')
    expect(me(choose(s, 'choice.healHorror'))).toMatchObject({ damage: 2, horror: 1 })
    expect(labels(reveal({ damage: 0, horror: 0 }))).not.toContain('ability.tarotStar')
    expect(labels(reveal({ damage: 2 }, [0]))).not.toContain('ability.tarotStar')
  })
  it('The Moon refills an empty deck with the bottom 10 cards, once', () => {
    const discard = [...Array.from({ length: 10 }, () => '01088'), '01018', '01016']
    const draw = (s: GameState) => run(s, { type: 'DrawCards', investigator: 'a', amount: 2 })
    const s = draw(reading('moon', patch({ deck: ['01020'], discard, hand: [] })(table())))
    expect(s.pending?.question.prompt).toBe('prompt.tarotMoon')
    const yes = choose(saved(s), 'choice.tarotMoon')
    expect(me(yes)).toMatchObject({ hand: ['01020', '01088'], horror: me(s).horror })
    expect(me(yes).discard).toEqual(['01018', '01016'])
    expect(me(yes).deck).toHaveLength(9)
    const no = choose(s, 'choice.skip')
    expect(me(no).hand).toHaveLength(2)
    expect(me(no).horror).toBe(me(s).horror + 1)
    expect(draw(patch({ deck: [], discard })(yes)).pending).toBeNull()
  })
  it('The Sun gives 2 actions only in the first turn', () => {
    const turn = (s: GameState) => run(s, { type: 'BeginTurn', investigator: 'a' } as Message)
    const first = turn(reading('sun'))
    expect(me(first).actionsRemaining).toBe(5)
    expect(me(turn(first)).actionsRemaining).toBe(3)
  })
  it('Justice cancels only the first doom on the final agenda', () => {
    const s = reading('justice')
    const final = { ...s, agendaIndex: s.agendas.length - 1, doom: 0 }
    const place = (g: GameState, amount: number) => run(g, { type: 'PlaceDoom', amount })
    const once = place(final, 2)
    expect(once.doom).toBe(1)
    expect(place(once, 1).doom).toBe(2)
    expect(place(final, 1).doom).toBe(0)
    const early = { ...final, agendas: [...final.agendas, final.agendas[0]!] }
    expect(place(early, 1).doom).toBe(1)
  })
})

describe('when the game ends', () => {
  const log = (physicalTrauma: number, mentalTrauma: number) => {
    const s = table({}, ['a', 'b'])
    const record = { xp: 0, physicalTrauma, mentalTrauma, storyAssets: [] }
    return {
      ...s,
      campaignLog: {
        notes: [],
        values: {},
        chaosTokens: [],
        ...s.campaignLog,
        investigators: { a: record, b: { ...record } },
      },
    } as unknown as GameState
  }
  const end: Message = { type: 'EndScenario', outcome: { type: 'resolution', resolution: 1 } }
  const defeat: Message = { type: 'DefeatInvestigator', investigator: 'a' }
  const resign: Message = { type: 'Resign', investigator: 'a' }
  const records = (s: GameState) => s.campaignLog!.investigators
  it('The Fool gives 2 experience unless defeated', () => {
    const s = reading('fool', log(0, 0))
    expect(records(run(s, end))).toMatchObject({ a: { xp: 2 }, b: { xp: 0 } })
    const left = run(s, resign)
    expect(records(run(left, end)).a!.xp).toBe(2)
    expect(records(run(finish(run(s, defeat)), end)).a!.xp).toBe(0)
  })
  it('The World removes one chosen trauma unless defeated', () => {
    const s = run(reading('world', log(1, 2)), end)
    expect(labels(s)).toEqual(['choice.tarotPhysical', 'choice.tarotMental', 'choice.skip'])
    expect(records(choose(s, 'choice.tarotPhysical')).a).toMatchObject({ physicalTrauma: 0 })
    expect(records(choose(s, 'choice.tarotMental')).a).toMatchObject({ mentalTrauma: 1 })
    expect(run(reading('world', log(0, 0)), end).pending).toBeNull()
    expect(labels(run(reading('world', log(1, 0)), resign))).toContain('choice.tarotPhysical')
    expect(labels(run(reading('world', log(1, 0)), defeat))).not.toContain('choice.tarotPhysical')
  })
})
