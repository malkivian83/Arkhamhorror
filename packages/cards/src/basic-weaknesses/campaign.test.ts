// RR: Weaknesses, Permanent, Setup, Mulligan, Slots, Elimination, Campaign Play.
import { describe, expect, it } from 'vitest'
import {
  dispatch,
  effectiveVitals,
  handSize,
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
  basicWeaknessPool,
  cardPool,
  finishScenario,
  isStandard,
  newCampaign,
  startScenario,
  weaknessFits,
  withRandomBasicWeakness,
  type Campaign,
} from '@lcg/cards'
import { finish, me, patch, run, saved, table, withAsset } from '../dunwich-pilot/testing'
import { TAROT, type Tarot } from '../tarot-reading/tarot'
import weaknesses from '../data/basic-weaknesses.json'

const ROLAND = '01001'
const DAMNED = '54014'
const DECK = [
  ...playerCardDef(ROLAND)!.signatures!,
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
const campaign = (...extra: string[]): Campaign => {
  const c = newCampaign('brethren-of-ash', [{ investigator: ROLAND, cards: DECK }], 'standard', 5)
  const i = c.investigators[0]!
  i.deck = [...i.deck.filter((x) => playerCardDef(x)?.weakness !== 'basicweakness'), ...extra]
  return c
}
/** A real game at its first round. */
function started(c: Campaign): GameState {
  let s = startScenario(c, 3, false)
  for (let n = 0; s.pending && s.round < 1 && n < 40; n++) s = choose(s, labels(s)[0]!)
  return s
}
const forced = (s: GameState, trigger: Extract<Message, { type: 'Forced' }>['trigger']) =>
  run(s, { type: 'Forced', trigger })
const begin = (s: GameState) => forced(s, { type: 'gameBegins', openingHands: {} })
const cursed = (tarot: Tarot, s = table({}, ['a', 'b'])) =>
  withAsset({ ...s, activeTurn: 'a' }, DAMNED, { abilityState: { tarot, reversed: true } })
const mine = (s: GameState) => Object.values(s.assets).find((a) => a.code === DAMNED)!
const test = (skill: SkillType): Message => ({
  type: 'BeginSkillTest',
  investigator: 'a',
  skill,
  difficulty: 1,
  kind: { type: 'effect', source: 'test', onSuccess: [], onFail: [], onFailEach: [] },
})
const bag = (s: GameState, ...chaosBag: ChaosToken[]): GameState => ({ ...s, chaosBag })

describe('the pool', () => {
  it('holds every basic weakness of this batch and none of the linked ones', () => {
    const pool = basicWeaknessPool()
    for (const c of weaknesses)
      expect(pool.includes(c.code), c.code).toBe(c.weakness === 'basicweakness')
  })
  it('honours the printed restrictions', () => {
    const solo = basicWeaknessPool({ investigator: ROLAND, players: 1, campaign: false })
    for (const code of ['04038', '04040', '52011', '53013', '06035', '06036', '06037', '06038'])
      expect(solo, code).not.toContain(code)
    expect(solo).toContain('09124')
    for (const code of ['09125', '09126', '09127', '09128']) expect(solo).not.toContain(code)
    const group = basicWeaknessPool({ investigator: ROLAND, players: 2, campaign: true })
    for (const code of ['04038', '53013', '06035', '09124']) expect(group).toContain(code)
  })
  it('replaces a weakness that the bearer cannot have', () => {
    const bearer = { investigator: ROLAND, players: 1, campaign: true }
    for (let seed = 1; seed < 30; seed++) {
      const deck = withRandomBasicWeakness(['01088', '09125'], seed, [], bearer)
      expect(deck).toHaveLength(2)
      expect(deck[1]).not.toBe('09125')
      expect(weaknessFits(deck[1]!, bearer)).toBe(true)
    }
    expect(withRandomBasicWeakness(['01088', '09124'], 1, [], bearer)).toEqual(['01088', '09124'])
  })
  it('gives 2 experience to the bearer of Offer You Cannot Refuse', () => {
    const c = newCampaign(
      'brethren-of-ash',
      [{ investigator: ROLAND, cards: [...DECK, '53013'] }],
      'standard',
      5,
    )
    expect(c.log.investigators[ROLAND]!.xp).toBe(2)
  })
})

describe('campaign deck', () => {
  const ended = (c: Campaign, ...messages: Message[]) => {
    let s = started(c)
    s = run({ ...s, interactive: false }, ...messages)
    if (!s.outcome) s = run(s, { type: 'EndScenario', outcome: { type: 'noResolution' } })
    for (let n = 0; s.pending && n < 40; n++) s = choose(s, labels(s)[0]!)
    return finishScenario(c, saved(s))
  }
  it('Offer You Cannot Refuse becomes Fine Print for the rest of the campaign', () => {
    const next = ended(campaign('53013'), {
      type: 'ReplaceWeakness',
      investigator: ROLAND,
      from: '53013',
      to: '53014',
      zone: 'discard',
    })
    expect(next.investigators[0]!.deck).toContain('53014')
    expect(next.investigators[0]!.deck).not.toContain('53013')
  })
  it('replaces a weakness earned in the campaign', () => {
    const c = campaign()
    c.log.investigators[ROLAND]!.storyAssets.push('04040')
    const next = ended(c, {
      type: 'ReplaceWeakness',
      investigator: ROLAND,
      from: '04040',
      to: '04041',
    })
    expect(next.log.investigators[ROLAND]!.storyAssets).toEqual(['04041'])
  })
  it('Doomed is recorded the first time and replaced the second', () => {
    const drawn = (s: GameState) =>
      run(
        {
          ...s,
          investigators: s.investigators.map((i) => ({
            ...i,
            deck: ['04040', ...i.deck],
            horror: 0,
          })),
        },
        { type: 'DrawCards', investigator: ROLAND, amount: 1 },
      )
    const s = started(campaign('04040'))
    const first = drawn(s)
    expect(first.campaignLog?.notes).toContain('doomApproaches')
    expect(first.replacedWeaknesses).toBeUndefined()
    const second = drawn(first)
    expect(second.replacedWeaknesses).toEqual([
      { investigator: ROLAND, from: '04040', to: '04041' },
    ])
    expect(me(second).deck.at(-1)).toBe('04041')
  })
  it('Dark Pact left in hand becomes The Price of Failure', () => {
    const c = campaign('04038')
    let s = started(c)
    s = patch({ hand: ['04038'] }, ROLAND)({ ...s, interactive: false })
    s = run(s, { type: 'EndScenario', outcome: { type: 'noResolution' } })
    for (let n = 0; s.pending && n < 40; n++) s = choose(s, labels(s)[0]!)
    expect(finishScenario(c, saved(s)).investigators[0]!.deck).toContain('04039')
  })
  it('Unspeakable Oath in hand costs 2 experience', () => {
    let s = started(campaign('52011'))
    s = {
      ...s,
      interactive: false,
      campaignLog: {
        ...s.campaignLog!,
        investigators: {
          [ROLAND]: { ...s.campaignLog!.investigators[ROLAND]!, xp: 5 },
        },
      },
    }
    const finishGame = (g: GameState) =>
      run(g, { type: 'EndScenario', outcome: { type: 'noResolution' } }).campaignLog!.investigators[
        ROLAND
      ]!.xp
    const oath = run(patch({ deck: ['52011', '01088'] }, ROLAND)(s), {
      type: 'DrawCards',
      investigator: ROLAND,
      amount: 1,
    })
    expect(finishGame(oath)).toBe(finishGame(s) - 2)
  })
  it('The Tower • XVI stays in the opening hand', () => {
    const rest = campaign('05042')
    for (let seed = 1; seed < 60; seed++) {
      let s = startScenario(rest, seed, false)
      for (let n = 0; s.pending && s.round < 1 && n < 40; n++) s = choose(s, labels(s)[0]!)
      if (me(s).hand.includes('05042')) return
    }
    throw new Error('Never kept')
  })
})

describe('Damned', () => {
  it('draws one of the 22 reversed cards by itself and the game begins', () => {
    const seen = new Set<string>()
    for (let seed = 1; seed <= 90; seed++) {
      let s = startScenario(campaign(DAMNED), seed, false)
      expect(mine(s).abilityState?.reversed).toBe(true)
      seen.add(String(mine(s).abilityState?.tarot))
      for (let n = 0; s.pending && s.round < 1 && n < 40; n++)
        s = dispatch({ ...saved(s), pending: null }, ...s.pending!.question.choices[0]!.then)
      expect(s.round, String(mine(s)?.abilityState?.tarot)).toBe(1)
    }
    expect(seen.size).toBeGreaterThan(18)
    expect([...seen].every((x) => TAROT.includes(x as Tarot))).toBe(true)
  })
  it('The Magician and The Sun weigh on the first turn', () => {
    const s = cursed('magician')
    expect(me(forced(s, { type: 'beforeOpeningHand', investigator: 'a' })).resources).toBe(7)
    const gain: Message = { type: 'GainResources', investigator: 'a', amount: 1 }
    expect(me(run(s, gain)).resources).toBe(10)
    const later = { ...forced(s, { type: 'turnEnds', investigator: 'a' }), activeTurn: 'a' }
    expect(me(run(later, gain)).resources).toBe(11)
    const sun = patch({ actionsRemaining: 3 })(cursed('sun'))
    const turn = forced(sun, { type: 'turnBegins', investigator: 'a' })
    expect(me(turn).actionsRemaining).toBe(1)
  })
  it('The Chariot stops drawing during the first turn', () => {
    const drawOne: Message = { type: 'DrawCards', investigator: 'a', amount: 1 }
    const s = cursed('chariot')
    expect(me(run(s, drawOne)).hand).toEqual([])
    expect(me(run({ ...s, activeTurn: null }, drawOne)).hand).toHaveLength(1)
  })
  it.each([
    ['highPriestess', 'intellect'],
    ['empress', 'agility'],
    ['emperor', 'combat'],
    ['hierophant', 'willpower'],
  ] as const)('%s lowers the first %s test each round', (tarot, skill) => {
    const base = skillTestValue(run(bag(table(), 0), test(skill))).total
    const first = run(bag(cursed(tarot), 0), test(skill))
    expect(skillTestValue(first).total).toBe(base - 1)
    const second = run(finish(first), test(skill))
    expect(skillTestValue(second).total).toBe(base)
    expect(skillTestValue(run({ ...second, round: second.round + 1 }, test(skill))).total).toBe(
      base - 1,
    )
  })
  it('Death, Temperance and The Hermit reduce the owner only', () => {
    const v = (s: GameState, n = 0) => effectiveVitals(s, s.investigators[n]!)
    const base = v(table())
    expect(v(cursed('death')).health).toBe(base.health - 1)
    expect(v(cursed('temperance')).sanity).toBe(base.sanity - 1)
    expect(v(cursed('death'), 1)).toEqual(v(table(), 1))
    expect(handSize(cursed('hermit'), 'a')).toBe(handSize(table(), 'a') - 3)
  })
  it('The Lovers lose an Ally and The Moon mills five', () => {
    let s = begin(patch({ deck: ['01088', '01018'], hand: [] })(cursed('lovers')))
    if (s.pending)
      s = choose(
        s,
        labels(s).find((l) => l !== 'choice.skip')!,
      )
    expect([...me(s).deck, ...me(s).discard, ...me(s).hand]).toEqual(['01088'])
    const m = begin(
      patch({ deck: ['01088', '01088', '02038', '01088', '01087', '01018'], hand: [] })(
        cursed('moon'),
      ),
    )
    expect(me(m).discard).toHaveLength(4)
    expect([...me(m).deck].sort()).toEqual(['01018', '02038'])
  })
  it('The Devil takes three different slots', () => {
    let s = begin(cursed('devil'))
    for (const slot of ['slot.hand', 'slot.body', 'slot.ally']) {
      expect(labels(s)).toContain(slot)
      s = choose(s, slot)
      if (s.pending) expect(labels(s)).not.toContain(slot)
    }
    expect(s.pending).toBeNull()
    const base = table()
    for (const slot of ['hand', 'body', 'ally'] as const)
      expect(slotCapacity(s, 'a', slot)).toBe(slotCapacity(base, 'a', slot) - 1)
    expect(slotCapacity(s, 'a', 'arcane')).toBe(slotCapacity(base, 'a', 'arcane'))
  })
  it('Judgement swaps the best number for a skull', () => {
    expect(begin(bag(cursed('judgement'), 1, 0, -1)).chaosBag.sort()).toEqual(
      [0, -1, 'skull'].sort(),
    )
    expect(begin(bag(cursed('judgement'), -1)).chaosBag).toEqual([-1])
  })
  it('Strength forbids assets in the first round', () => {
    const s = patch({ hand: ['01087', '01088'] })(cursed('strength'))
    expect(playerCardBehavior(DAMNED)?.bars?.({ ...s, round: 1 }, mine(s))).toEqual(['playAssets'])
    expect(playerCardBehavior(DAMNED)?.bars?.({ ...s, round: 2 }, mine(s))).toEqual([])
  })
  it('The Star hurts after an automatic failure', () => {
    let s = run(bag(cursed('star'), 'autoFail'), test('combat'))
    s = finish(s)
    expect(labels(s)).toEqual(['choice.takeOneDamage', 'choice.takeOneHorror'])
    expect(me(finish(choose(s, 'choice.takeOneHorror'))).horror).toBe(1)
  })
  it('Wheel of Fortune turns an elder sign into a -5 once each agenda', () => {
    const difficulty = { ...test('combat'), difficulty: 2 } as Message
    const s = patch({ skills: { willpower: 3, intellect: 3, combat: 4, agility: 3 } })(
      bag(cursed('wheelOfFortune'), 'elderSign'),
    )
    const first = finish(run(s, difficulty))
    expect(first.lastSkillTest?.succeeded ?? false).toBe(false)
    expect(mine(first).abilityState?.usedAgenda).toBe(s.agendaIndex)
  })
  it('Justice puts 1 doom on the final agenda', () => {
    const s = cursed('justice')
    const two = {
      ...s,
      agendas: [
        { ...s.agendas[0]!, code: 'x' },
        { ...s.agendas[0]!, doom: 9 },
      ],
    }
    expect(begin(two).doom).toBe(s.doom)
    expect(run(two, { type: 'AgendaAdvanced' }).doom).toBe(1)
  })
  it('The Hanged Man keeps the hand and resolves its weaknesses', () => {
    const s = begin(patch({ hand: ['02038', '01088'] })(cursed('hangedMan')))
    expect(me(s).hand).toEqual(['01088'])
    expect(Object.values(s.treacheries).map((t) => t.code)).toEqual(['02038'])
  })
  it('The Fool and The World punish defeat, not resigning', () => {
    const c = campaign(DAMNED)
    const game = (tarot: Tarot, message: Message) => {
      let s = started(c)
      const a = mine(s)
      s = {
        ...s,
        assets: { ...s.assets, [a.id]: { ...a, abilityState: { tarot, reversed: true } } },
        campaignLog: {
          ...s.campaignLog!,
          investigators: { [ROLAND]: { ...s.campaignLog!.investigators[ROLAND]!, xp: 9 } },
        },
      }
      s = run(s, message)
      for (let n = 0; s.pending && n < 40; n++) s = choose(s, labels(s)[0]!)
      return s.campaignLog!.investigators[ROLAND]!
    }
    const defeat: Message = { type: 'DefeatInvestigator', investigator: ROLAND }
    const resign = { type: 'Resign', investigator: ROLAND } as Message
    const plain = game('hermit', defeat)
    expect(game('fool', defeat).xp).toBe(plain.xp - 2)
    expect(game('fool', resign).xp).toBe(game('hermit', resign).xp)
    const trauma = (r: { physicalTrauma: number; mentalTrauma: number }) =>
      r.physicalTrauma + r.mentalTrauma
    expect(trauma(game('world', defeat))).toBe(trauma(plain) + 1)
  })
})
