// RR: Bonded, Swap, Play, Uses, Attach To, Moving Damage/Horror; FAQ v2.5 (Double, Double; Eldritch Tongue).
import { describe, expect, it } from 'vitest'
import {
  allPlayerCardDefs,
  availableAbilities,
  dispatch,
  playableCards,
  playerCardBehavior,
  playerCardDef,
  registerPlayerCard,
  registerPlayerCards,
  skillTestValue,
  type GameState,
  type Message,
} from '@lcg/engine'
import { choose, ghoul, labels, spawnAt } from '@lcg/engine/testing'
import { game, me, patch, withAsset } from '../dunwich-pilot/testing'
import en from '../../../i18n/src/en.json'
import './index'

const VERMIS = '05235'
const DAYANA = '05279'
const DOUBLE = '05320'
const EYES = '10035'
const BLADE = '10036'
const MYCONID = '10061'
const TONGUE = '10128'

registerPlayerCards(
  ['spell', 'removed', 'parley', 'tactic', 'attach'].map((id) => ({
    code: 'replay-' + id,
    name: 'Replay ' + id,
    type: 'event' as const,
    class: 'neutral' as const,
    cost: 2,
    xp: 0,
    traits: id === 'tactic' ? ['Tactic'] : id === 'parley' ? ['Favor'] : ['Spell'],
  })),
)
const clue = (by: string): Message => ({ type: 'GainClues', investigator: by, amount: 1 })
for (const id of ['spell', 'tactic'])
  registerPlayerCard({ code: 'replay-' + id, play: (_s, by) => [clue(by)] })
registerPlayerCard({
  code: 'replay-removed',
  removeAfterPlay: true,
  play: (_s, by) => [clue(by)],
})
registerPlayerCard({ code: 'replay-parley', parley: true, play: (_s, by) => [clue(by)] })
registerPlayerCard({
  code: 'replay-attach',
  parley: true,
  play: (s, by) => [
    {
      type: 'AttachPlayerCardToEnemy',
      investigator: by,
      code: 'replay-attach',
      enemy: Object.keys(s.enemies)[0]!,
    },
    clue(by),
  ],
})

const clear = (s: GameState): GameState => ({ ...s, pending: null, queue: [] })
const base = (changes = {}, players = ['a', 'b']) => ({
  ...patch({ resources: 10, hand: [], discard: [], deck: ['01088', '01088'], ...changes })(
    clear(game(players)),
  ),
  interactive: true,
})
const run = (s: GameState, ...m: Message[]) => dispatch(clear(s), ...m)
const play = (s: GameState, code: string) => run(s, { type: 'PlayCard', investigator: 'a', code })
const ability = (s: GameState, suffix: string) =>
  availableAbilities(s, 'a').find((o) => o.key.includes(suffix))
const use = (s: GameState, suffix: string) =>
  run(s, { ...ability(s, suffix)!, type: 'UseAbility', investigator: 'a' })
const withEnemy = (s: GameState, overrides = {}) =>
  run(s, spawnAt(me(s).location!, { ...ghoul, health: 12, ...overrides }))
const foe = (s: GameState) => Object.values(s.enemies)[0]!

describe('Double, Double', () => {
  it('plays the resolved event again, paying its cost, and exhausts once', () => {
    let s = play(withAsset(base({ hand: ['replay-spell'] }), DOUBLE), 'replay-spell')
    expect(me(s)).toMatchObject({ resources: 8, clues: 1 })
    s = choose(s, 'ability.replayEvent')
    expect(me(s)).toMatchObject({ resources: 6, clues: 2, hand: [] })
    expect(me(s).discard).toEqual(['replay-spell'])
    expect(s.assets[DOUBLE]?.exhausted).toBe(true)
    expect(labels(s)).not.toContain('ability.replayEvent')
    expect(s.resolvingPlayerEvents).toBeUndefined()
  })
  it('is not offered for removed events, unaffordable ones or another player’s events', () => {
    const offered = (s: GameState) => labels(s).includes('ability.replayEvent')
    const removed = patch({ discard: ['replay-removed'] })(
      withAsset(base({ hand: ['replay-removed'] }), DOUBLE),
    )
    expect(offered(play(removed, 'replay-removed'))).toBe(false)
    const poor = withAsset(base({ hand: ['replay-spell'], resources: 3 }), DOUBLE)
    expect(offered(play(poor, 'replay-spell'))).toBe(false)
    const other = withAsset(base({ hand: ['replay-spell'] }), DOUBLE, { owner: 'b' })
    expect(offered(play(other, 'replay-spell'))).toBe(false)
  })
  it('replays the card that Wendy’s Amulet put at the bottom of the deck', () => {
    let s = withAsset(withAsset(base({ hand: ['replay-spell'] }), DOUBLE), '01014')
    s = choose(play(s, 'replay-spell'), 'ability.replayEvent')
    expect(me(s).clues).toBe(2)
    expect(me(s).deck).toEqual(['01088', '01088', 'replay-spell'])
  })
  it('gives the same result after saving during the reaction', () => {
    const s = play(withAsset(base({ hand: ['replay-spell'] }), DOUBLE), 'replay-spell')
    const saved = JSON.parse(JSON.stringify(s)) as GameState
    expect(choose(saved, 'ability.replayEvent')).toEqual(choose(s, 'ability.replayEvent'))
  })
})

describe('De Vermis Mysteriis', () => {
  it('plays a Spell or Insight from the discard pile for 1 less and removes that copy', () => {
    let s = withAsset(base({ discard: ['replay-spell', 'replay-tactic', 'replay-spell'] }), VERMIS)
    s = use(s, ':vermis')
    expect(s.pending?.question.choices.map((c) => c.params?.card) ?? []).not.toContain(
      'Replay tactic',
    )
    if (s.pending && labels(s).includes('choice.takeCard')) s = choose(s, 'choice.takeCard')
    expect(me(s)).toMatchObject({ clues: 1, resources: 9 })
    expect(me(s).discard).toEqual(['replay-spell', 'replay-tactic'])
    expect(s.assets[VERMIS]).toMatchObject({ exhausted: true, doom: 1 })
  })
  it('needs an affordable matching event', () => {
    const at = (changes: object) => ability(withAsset(base(changes), VERMIS), ':vermis')
    expect(at({ discard: ['replay-tactic'] })).toBeUndefined()
    expect(at({ discard: ['replay-spell'], resources: 0 })).toBeUndefined()
    expect(at({ discard: ['replay-spell'], resources: 1 })).toBeDefined()
  })
})

describe('Eldritch Tongue', () => {
  it('plays a parley event from the discard pile, spends 1 charge and removes it', () => {
    let s = withAsset(base({ discard: ['replay-parley', 'replay-spell'] }), TONGUE)
    expect(playableCards(s, 'a', false)).toContain('replay-parley')
    expect(playableCards(s, 'a', false)).not.toContain('replay-spell')
    s = play(s, 'replay-parley')
    expect(me(s)).toMatchObject({ clues: 1, resources: 8, discard: ['replay-spell'] })
    expect(s.assets[TONGUE]?.uses).toBe(3)
  })
  it('lets its controller play the copy in hand without spending a charge', () => {
    const s = play(
      withAsset(base({ hand: ['replay-parley'], discard: ['replay-parley'] }), TONGUE),
      'replay-parley',
    )
    const hand = choose(s, 'choice.playOtherCopy')
    expect(me(hand)).toMatchObject({ hand: [], discard: ['replay-parley', 'replay-parley'] })
    expect(hand.assets[TONGUE]?.uses).toBe(4)
    const discard = choose(s, 'choice.playDiscardWith')
    expect(me(discard)).toMatchObject({ hand: ['replay-parley'], discard: [] })
    expect(discard.assets[TONGUE]?.uses).toBe(3)
  })
  it('gives no permission without charges', () => {
    const s = withAsset(base({ discard: ['replay-parley'] }), TONGUE, { uses: 0 })
    expect(playableCards(s, 'a', false)).not.toContain('replay-parley')
    expect(me(play(s, 'replay-parley')).clues).toBe(0)
  })
  it('removes an event that attached to an enemy once it resolves', () => {
    const s = play(
      withAsset(withEnemy(base({ discard: ['replay-attach'] })), TONGUE),
      'replay-attach',
    )
    expect(me(s)).toMatchObject({ clues: 1, discard: [], hand: [] })
    expect(Object.values(s.treacheries)).toEqual([])
    expect(s.queue).toEqual([])
  })
  it('does not let Double, Double replay the removed event or spend a second charge', () => {
    const s = play(
      withAsset(withAsset(base({ discard: ['replay-parley'] }), TONGUE), DOUBLE),
      'replay-parley',
    )
    expect(labels(s)).not.toContain('ability.replayEvent')
    const hand = play(
      withAsset(withAsset(base({ hand: ['replay-parley'] }), TONGUE), DOUBLE),
      'replay-parley',
    )
    const twice = choose(hand, 'ability.replayEvent')
    expect(twice.assets[TONGUE]?.uses).toBe(4)
    expect(me(twice)).toMatchObject({ clues: 2, discard: ['replay-parley'] })
  })
  it('covers every implemented event whose text mentions parley', () => {
    const text = en.offlineCard.summary as Record<string, string>
    const events = allPlayerCardDefs().filter(
      (c) =>
        c.type === 'event' &&
        /parley/i.test(text[c.code] ?? '') &&
        playerCardBehavior(c.code)?.play !== undefined,
    )
    expect(events.length).toBeGreaterThan(15)
    const allowed = playerCardBehavior(TONGUE)!.playsDiscardEvents!
    expect(events.filter((c) => !allowed(c.code)).map((c) => c.code + ' ' + c.name)).toEqual([])
  })
})

describe('Dayana Esperence', () => {
  const attached = (changes = {}) =>
    withAsset(base(), DAYANA, {
      storedCards: [{ code: 'replay-spell', owner: 'a' }],
      ...changes,
    })
  it('attaches one Spell event from hand', () => {
    let s = withAsset(base({ hand: ['replay-tactic', 'replay-spell'] }), DAYANA)
    s = use(s, ':attach')
    if (labels(s).includes('choice.takeCard')) s = choose(s, 'choice.takeCard')
    expect(s.assets[DAYANA]?.storedCards).toEqual([{ code: 'replay-spell', owner: 'a' }])
    expect(me(s).hand).toEqual(['replay-tactic'])
    expect(ability(patch({ hand: ['replay-spell'] })(s), ':attach')).toBeUndefined()
    const none = withAsset(base({ hand: ['replay-tactic'] }), DAYANA)
    expect(ability(none, ':attach')).toBeUndefined()
  })
  it('plays the attached event for its cost, exhausts, spends 1 secret and keeps it', () => {
    const s = play(attached(), 'replay-spell')
    expect(me(s)).toMatchObject({ clues: 1, resources: 8, discard: [], hand: [] })
    expect(s.assets[DAYANA]).toMatchObject({
      exhausted: true,
      uses: 2,
      storedCards: [{ code: 'replay-spell', owner: 'a' }],
    })
    expect(playableCards(s, 'a', false)).not.toContain('replay-spell')
  })
  it('cannot play it while exhausted or without secrets', () => {
    for (const changes of [{ exhausted: true }, { uses: 0 }])
      expect(playableCards(attached(changes), 'a', false)).not.toContain('replay-spell')
  })
  it('discards the attached event when she leaves play', () => {
    const s = run(attached(), { type: 'DiscardAsset', asset: DAYANA })
    expect(me(s).discard).toEqual(expect.arrayContaining([DAYANA, 'replay-spell']))
  })
})

describe('Eyes of Valusia and Blade of Yoth', () => {
  it('gives every investigator +1 against the chosen enemy until the round ends', () => {
    let s = use(withAsset(withEnemy(base()), EYES), ':parley')
    expect(s.assets[EYES]?.uses).toBe(1)
    const value = (state: GameState, by: string, kind: 'fight' | 'evade' = 'fight') =>
      skillTestValue(
        run(state, {
          type: 'BeginSkillTest',
          investigator: by,
          skill: 'combat',
          difficulty: 3,
          kind: { type: kind, enemy: foe(state).id },
        }),
      ).passive
    expect(['a', 'b'].map((by) => value(s, by))).toEqual([1, 1])
    expect(value(s, 'a', 'evade')).toBe(1)
    const investigate = run(s, {
      type: 'BeginSkillTest',
      investigator: 'a',
      skill: 'intellect',
      difficulty: 1,
      kind: { type: 'investigate', location: me(s).location! },
    })
    expect(skillTestValue(investigate).passive).toBe(0)
    const parley = run(s, {
      type: 'BeginSkillTest',
      investigator: 'b',
      skill: 'willpower',
      difficulty: 1,
      tags: ['parley'],
      kind: { type: 'effect', source: foe(s).id, onSuccess: [], onFail: [], onFailEach: [] },
    })
    expect(skillTestValue(parley).passive).toBe(1)
    s = { ...s, round: s.round + 1 }
    expect(value(s, 'a')).toBe(0)
  })
  it('swaps with the Blade moving the charges, and back discarding them', () => {
    let s = withAsset(base({ outOfPlay: [BLADE] }), EYES, { uses: 2 })
    s = use(s, ':swap')
    const blade = Object.values(s.assets).find((a) => a.code === BLADE)!
    expect(blade.uses).toBe(2)
    expect(me(s).outOfPlay).toEqual([EYES])
    s = use(s, ':swap')
    expect(Object.values(s.assets).map((a) => [a.code, a.uses])).toEqual([[EYES, 0]])
    expect(me(s).outOfPlay).toEqual([BLADE])
  })
  it('fights with +2 skill value and +1 damage for each of the 1–3 charges spent', () => {
    const s = withAsset(withEnemy(base()), BLADE, { uses: 2 })
    const fights = availableAbilities(s, 'a').filter((o) => o.key.includes(':fight:'))
    expect(fights.map((o) => o.params?.n)).toEqual([1, 1, 2, 2])
    const test = use(s, ':fight:willpower:2')
    expect(test.assets[BLADE]?.uses).toBe(0)
    expect(test.skillTest).toMatchObject({
      skill: 'willpower',
      baseModifier: 4,
      kind: { type: 'fight', extraDamage: 2 },
    })
  })
})

describe('Ravenous Myconid (Nurturing Strain)', () => {
  it('searches for Uncanny Growth once per round and receives its growth', () => {
    let s = withAsset(base({ outOfPlay: ['10045'] }), MYCONID)
    s = use(s, ':growth')
    expect(me(s).hand).toContain('10045')
    s = patch({ outOfPlay: ['10045'] })(s)
    expect(ability(s, ':growth')).toBeUndefined()
    s = withAsset(base({ hand: ['10045'] }), MYCONID)
    s = { ...s, chaosBag: [2] }
    s = choose(play(s, '10045'), 'choice.revealToken')
    while (s.pending && labels(s).includes('choice.applyResults'))
      s = choose(s, 'choice.applyResults')
    expect(s.assets[MYCONID]?.uses).toBeGreaterThan(0)
  })
  it('removes all growth to heal itself, choosing how to split it', () => {
    let s = withAsset(base(), MYCONID, { uses: 2, damage: 2, horror: 1 })
    s = use(s, ':heal')
    expect(s.pending?.question.choices.map((c) => c.params)).toEqual([
      { damage: 1, horror: 1 },
      { damage: 2, horror: 0 },
    ])
    s = choose(s, 'choice.myconidHeal', { damage: 1 })
    expect(s.assets[MYCONID]).toMatchObject({ uses: 0, damage: 1, horror: 0 })
  })
  it('moves damage and horror from investigators and Allies here, up to its health and sanity', () => {
    let s = patch({ damage: 5, horror: 1 }, 'b')(base({ damage: 1 }))
    s = withAsset(withAsset(s, MYCONID, { uses: 3, damage: 1 }), '01018', { damage: 1 })
    s = use(s, ':move')
    s = choose(s, 'choice.myconidDamage', { name: playerCardDef('01018')!.name })
    s = choose(s, 'choice.myconidHorror', { name: 'B' })
    s = choose(s, 'choice.myconidDamage', { name: 'B' })
    expect(s.investigators[1]).toMatchObject({ damage: 4, horror: 0 })
    expect(s.assets['01018']?.damage).toBe(0)
    expect(me(s).damage).toBe(1)
    // Both kinds move together before checking whether it is defeated.
    expect(s.assets[MYCONID]).toBeUndefined()
    expect(me(s).discard).toContain(MYCONID)
  })
  it('ignores holders at other locations and does nothing without growth', () => {
    const s = patch({ damage: 3, location: 'B' }, 'b')(withAsset(base(), MYCONID, { uses: 2 }))
    expect(ability(s, ':move')).toBeUndefined()
    expect(ability(withAsset(base({ damage: 2 }), MYCONID, { uses: 0 }), ':move')).toBeUndefined()
  })
})
