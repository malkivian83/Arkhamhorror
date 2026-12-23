import { describe, expect, it } from 'vitest'
import {
  availableAbilities,
  availableActions,
  cardCost,
  getInvestigator,
  playableCards,
  playerCardBehavior,
  skillTestValue,
  type ChaosToken,
  type EncounterCard,
  type GameState,
  type Message,
} from '@lcg/engine'
import { choose, ghoul, labels } from '@lcg/engine/testing'
import {
  finish,
  foe,
  me,
  patch,
  run,
  saved,
  table,
  use,
  withAsset,
  withEnemy,
} from '../dunwich-pilot/testing'

const CACHE = '01088' // Emergency Cache, cost 0, +3 resources
const SHRIVELLING = '01060' // Spell asset, cost 3, 4 charges
const BLINDING = '01066' // Spell event, cost 2
const START = { willpower: 4, intellect: 4, combat: 4, agility: 4 }
const start = (changes = {}, players = ['a']): GameState => ({
  ...patch({ skills: START, ...changes })(table(changes, players)),
  activeTurn: 'a',
  chaosBag: [0],
})
const who = (s: GameState, id: string) => getInvestigator(s, id)
const owned = (s: GameState, code: string) => Object.values(s.assets).find((a) => a.code === code)
const act = (s: GameState, action: Extract<Message, { type: 'TakeAction' }>['action'], by = 'a') =>
  run(s, { type: 'TakeAction', investigator: by, action })
const plays = (s: GameState, code: string) =>
  availableActions(s, 'a').some((a) => a.kind === 'play' && a.card === code)
const treachery = (n: number, keywords: 'surge'[] = []): EncounterCard => ({
  kind: 'treachery',
  code: 'pc-treachery-' + n,
  name: 'Omen ' + n,
  traits: [],
  keywords,
})
const seals = (s: GameState, asset: string) =>
  (s.sealed ?? []).filter((e) => e.holder?.type === 'asset' && e.holder.id === asset).length
const sealed = (s: GameState, asset: string, n: number): GameState => ({
  ...s,
  sealed: Array.from({ length: n }, () => ({
    token: 'bless' as ChaosToken,
    investigator: 'a',
    code: asset,
    holder: { type: 'asset' as const, id: asset },
  })),
})

describe('The Gold Pocket Watch', () => {
  const WATCH = '02305'
  const upkeep = (s: GameState) => run(s, { type: 'UpkeepPhase' })
  it('skips a phase entirely and leaves the game', () => {
    let s = upkeep(withAsset(start({ resources: 0, deck: [CACHE, CACHE] }), WATCH))
    s = choose(saved(s), 'ability.skipPhase_upkeep')
    expect(me(s)).toMatchObject({ resources: 0, hand: [] })
    expect(owned(s, WATCH)).toBeUndefined()
    expect(me(s).discard).toEqual([])
    expect(s.pending).toBeNull()
  })
  it('repeats the phase after it ends, once', () => {
    let s = upkeep(withAsset(start({ resources: 0, deck: [CACHE, CACHE, CACHE] }), WATCH))
    s = choose(s, 'choice.skip')
    expect(me(s).resources).toBe(1)
    s = choose(s, 'ability.repeatPhase_upkeep')
    expect(me(s)).toMatchObject({ resources: 2, hand: [CACHE, CACHE] })
    expect(s.pending).toBeNull()
  })
  it('skips only the mythos phase of a round', () => {
    const deck = [treachery(1), treachery(2)]
    let s = withAsset({ ...start(), doom: 0, encounterDeck: deck }, WATCH)
    s = run(s, { type: 'MythosPhase' }, { type: 'GainResources', investigator: 'a', amount: 1 })
    s = choose(s, 'ability.skipPhase_mythos')
    expect(s.doom).toBe(0)
    expect(s.encounterDeck).toHaveLength(2)
    expect(me(s).resources).toBe(11)
  })
  it('repeats the investigation phase with new turns', () => {
    let s = withAsset(start({ actionsRemaining: 0, turnTaken: true }), WATCH)
    s = run(s, { type: 'PhaseEnds', phase: 'investigation' })
    s = choose(s, 'ability.repeatPhase_investigation')
    expect(s.phase).toBe('investigation')
    expect(s.activeTurn).toBe('a')
    expect(me(s).actionsRemaining).toBe(3)
  })
  it('opens no windows without it', () => {
    expect(upkeep(start({ deck: [CACHE] })).pending).toBeNull()
  })
})

describe('Time Warp', () => {
  const WARP = '03311'
  it('returns the game to before the action, except for its own play and cost', () => {
    let s = start({ hand: [WARP, CACHE], resources: 5, actionsRemaining: 3 })
    s = act(s, { kind: 'play', card: CACHE })
    expect(me(s).resources).toBe(8)
    s = choose(saved(s), 'ability.playCard')
    expect(me(s)).toMatchObject({
      resources: 4,
      hand: [CACHE],
      discard: [WARP],
      actionsRemaining: 3,
    })
    expect(s.actionSnapshot).toBeUndefined()
    expect(s.queue).toEqual([])
    expect(s.pending).toBeNull()
  })
  it('undoes a failed attack of another investigator there, with new chaos tokens', () => {
    let s = start({}, ['a', 'b'])
    s = patch({ hand: [WARP], resources: 1 }, 'b')(s)
    s = withEnemy({ ...s, chaosBag: [-8, -7, -6] }, { fight: 3, keywords: ['retaliate'] }, 'a')
    const rng = s.rng
    s = act(s, { kind: 'fight', enemy: foe(s).id })
    for (let n = 0; s.pending && n < 9 && !labels(s).includes('ability.playCard'); n++)
      s = choose(s, labels(s)[0]!)
    expect(me(s).damage).toBeGreaterThan(0)
    s = choose(s, 'ability.playCard')
    expect(me(s)).toMatchObject({ damage: 0, actionsRemaining: 3 })
    expect(who(s, 'b')).toMatchObject({ hand: [], discard: [WARP], resources: 0 })
    expect(s.rng).not.toEqual(rng)
  })
  it('undoes ability actions and the entry of an asset without side effects', () => {
    let s = start({ hand: [WARP, '01086'], resources: 5 })
    s = choose(act(s, { kind: 'play', card: '01086' }), 'ability.playCard')
    expect(owned(s, '01086')).toBeUndefined()
    expect(me(s)).toMatchObject({ hand: ['01086'], discard: [WARP], resources: 4 })
  })
  it('needs its controller at the same location and to have had it before the action', () => {
    let s = start({}, ['a', 'b'])
    const away = Object.keys(s.locations).find((l) => l !== me(s).location)!
    s = patch({ hand: [WARP], location: away }, 'b')(s)
    expect(act(s, { kind: 'resource' }).pending).toBeNull()
    s = act(start({ hand: [], deck: [WARP] }), { kind: 'draw' })
    expect(me(s).hand).toEqual([WARP])
    expect(s.pending).toBeNull()
  })
  it('can be declined, and keeps nothing afterwards', () => {
    const s = choose(act(start({ hand: [WARP] }), { kind: 'resource' }), 'choice.skip')
    expect(me(s).resources).toBe(11)
    expect(s.actionSnapshot).toBeUndefined()
    expect(playerCardBehavior(WARP)!.canPlay!(s, 'a')).toBe(false)
  })
})

describe('Deliverance', () => {
  const FREE = '11079'
  const mythos = (deck: EncounterCard[], changes = {}) =>
    run(
      { ...start({ hand: [FREE], ...changes }, ['a', 'b']), encounterDeck: deck },
      { type: 'BeginMythosEncounterStep' },
    )
  const four = [1, 2, 3, 4].map((n) => treachery(n))
  it('draws every card, the first one with surge, and skips the next step', () => {
    let s = choose(mythos([1, 2, 3, 4, 5, 6].map((n) => treachery(n))), 'ability.playCard')
    // Two investigators and one surge.
    expect(s.encounterDeck[0]!.code).toBe('pc-treachery-4')
    expect(s.encounterDiscard.every((c) => !(c.keywords as string[]).includes('surge'))).toBe(true)
    expect(s.skipNextEncounterStep).toBe(true)
    s = run(s, { type: 'BeginMythosEncounterStep' })
    expect(s.encounterDeck).toHaveLength(3)
    s = run(s, { type: 'BeginMythosEncounterStep' })
    expect(s.encounterDeck).toHaveLength(1)
  })
  it('does not add a second surge to a card that has it, and surges after an enemy', () => {
    const s = choose(mythos([treachery(1, ['surge']), ...four.slice(1)]), 'ability.playCard')
    expect(s.encounterDeck).toHaveLength(1)
    const enemy = choose(mythos([{ ...ghoul, code: 'pc-ghoul' }, ...four]), 'ability.playCard')
    expect(enemy.encounterDeck).toHaveLength(2)
  })
  it('prevents cancellations until the phase ends', () => {
    const WARD = '01065'
    const deck = [treachery(1), treachery(2), treachery(3)]
    let s = mythos(deck, { hand: [FREE, WARD] })
    s = choose(s, 'ability.playCard')
    expect(s.pending).toBeNull()
    expect(me(s).hand).toEqual([WARD])
    expect(run(s, { type: 'PhaseEnds', phase: 'mythos' }).encounterCertain).toBeUndefined()
    // Without it, Ward of Protection is offered.
    s = mythos(deck, { hand: [WARD] })
    expect(labels(s)).toContain('ability.playCard')
  })
  it('is played at most twice per game', () => {
    const s = start({ hand: [FREE] })
    const twice = { ...s, encounterDeck: four, remembered: { [FREE]: 2 } }
    expect(run(twice, { type: 'BeginMythosEncounterStep' }).pending).toBeNull()
  })
})

describe('Captivating Performance', () => {
  const SHOW = '11108'
  const stage = (changes = {}) =>
    withAsset(start({ deck: [CACHE, CACHE, CACHE], actionsRemaining: 5, ...changes }), SHOW)
  it('gives an action of a new type after three different ones in a row', () => {
    let s = act(stage({ hand: [CACHE] }), { kind: 'resource' })
    s = act(s, { kind: 'draw' })
    expect(s.pending).toBeNull()
    s = act(s, { kind: 'play', card: CACHE })
    expect(s.pending).not.toBeNull()
    s = choose(
      s,
      labels(s).find((l) => l !== 'choice.skip')!,
    )
    expect(owned(s, SHOW)!.exhausted).toBe(true)
    const offered = labels(s)
    expect(offered).toContain('action.investigate')
    expect(offered).toContain('action.move')
    for (const l of ['action.resource', 'action.draw', 'action.play'])
      expect(offered).not.toContain(l)
    s = finish(choose(s, 'action.investigate'))
    expect(me(s).actionsRemaining).toBe(2)
  })
  it('does not count repeated types', () => {
    let s = act(stage(), { kind: 'resource' })
    s = act(act(s, { kind: 'draw' }), { kind: 'resource' })
    expect(s.pending).toBeNull()
  })
})

describe('Shining Trapezohedron', () => {
  const STONE = '06329'
  const ready = (changes = {}, bag: ChaosToken[] = [0]): GameState => ({
    ...withAsset(start({ hand: [SHRIVELLING, SHRIVELLING], resources: 0, ...changes }), STONE),
    chaosBag: bag,
  })
  const pay = (s: GameState) => finish(choose(s, 'choice.payWithTest'))
  it('plays a Spell without resources if the test succeeds', () => {
    let s = ready()
    expect(plays(s, SHRIVELLING)).toBe(true)
    s = act(s, { kind: 'play', card: SHRIVELLING })
    expect(labels(s)).toEqual(['choice.payWithTest'])
    s = choose(s, 'choice.payWithTest')
    expect(s.skillTest!.difficulty).toBe(3)
    expect(me(s).actionsRemaining).toBe(3)
    s = finish(s)
    expect(owned(s, SHRIVELLING)!.uses).toBe(4)
    expect(owned(s, STONE)!.exhausted).toBe(true)
    expect(me(s)).toMatchObject({ actionsRemaining: 2, resources: 0, hand: [SHRIVELLING] })
  })
  it('cancels the play without any cost if it fails, and blocks copies this round', () => {
    let s = pay(act(ready({ resources: 9 }, [-8]), { kind: 'play', card: SHRIVELLING }))
    expect(me(s)).toMatchObject({ actionsRemaining: 3, resources: 9 })
    expect(me(s).hand).toHaveLength(2)
    expect(plays(s, SHRIVELLING)).toBe(false)
    s = { ...s, round: s.round + 1 }
    expect(plays(s, SHRIVELLING)).toBe(true)
  })
  it('may pay normally, and ignores cards that are not Spells or while exhausted', () => {
    let s = act(ready({ resources: 3 }), { kind: 'play', card: SHRIVELLING })
    s = choose(s, 'choice.payNormally')
    expect(me(s).resources).toBe(0)
    expect(owned(s, STONE)!.exhausted).toBe(false)
    expect(plays(ready({ hand: ['01086'] }), '01086')).toBe(false)
    const tired = withAsset(start({ hand: [SHRIVELLING], resources: 0 }), STONE, {
      exhausted: true,
    })
    expect(plays(tired, SHRIVELLING)).toBe(false)
  })
  it('works with Spell events', () => {
    const s = withEnemy(ready({ hand: [BLINDING] }), {}, 'a')
    const done = pay(act(s, { kind: 'play', card: BLINDING }))
    expect(me(done).discard).toEqual([BLINDING])
    expect(me(done).resources).toBe(0)
  })
})

describe('Rite of Sanctification', () => {
  const RITE = '07019'
  const ready = (n: number, changes = {}, players = ['a', 'b']) =>
    sealed(withAsset(start(changes, players), RITE), RITE, n)
  it('seals up to 5 bless tokens and is discarded without any', () => {
    let s: GameState = { ...start({ hand: [RITE] }), chaosBag: [0, 'bless', 'bless'] }
    s = act(s, { kind: 'play', card: RITE })
    expect(labels(s)).toHaveLength(3)
    s = choose(s, 'choice.sealCount', { n: 2 })
    expect(seals(s, owned(s, RITE)!.id)).toBe(2)
    s = act({ ...start({ hand: [RITE] }) }, { kind: 'play', card: RITE })
    expect(me(choose(s, 'choice.sealCount', { n: 0 })).discard).toEqual([RITE])
  })
  it('reduces by 2 a card of any investigator there', () => {
    let s = ready(2)
    s = {
      ...patch({ hand: ['01018'], resources: 2, actionsRemaining: 3 }, 'b')(s),
      activeTurn: 'b',
    }
    expect(playableCards(s, 'b', false)).toContain('01018')
    s = act(s, { kind: 'play', card: '01018' }, 'b')
    s = choose(s, 'choice.playEconomyModifier')
    expect(owned(s, '01018')).toMatchObject({ owner: 'b' })
    expect(who(s, 'b').resources).toBe(0)
    expect(s.assets[RITE]!.exhausted).toBe(true)
    expect(seals(s, RITE)).toBe(1)
    expect(s.chaosBag).toContain('bless')
  })
  it('is discarded with its last token and does not reach other locations', () => {
    let s = ready(1, { hand: ['01018'], resources: 2 })
    s = choose(act(s, { kind: 'play', card: '01018' }), 'choice.playEconomyModifier')
    expect(me(s).discard).toEqual([RITE])
    s = ready(2)
    const away = Object.keys(s.locations).find((l) => l !== me(s).location)!
    s = patch({ hand: ['01018'], resources: 2, location: away }, 'b')(s)
    expect(cardCost(s, 'b', '01018')).toBe(4)
  })
})

describe('Nephthys', () => {
  const LADY = '07262'
  const blessed = (): GameState => ({
    ...withAsset(start(), LADY),
    chaosBag: ['bless', 'bless', 1],
  })
  const test = (skill: 'willpower' | 'combat'): Message => ({
    type: 'BeginSkillTest',
    investigator: 'a',
    skill,
    difficulty: 1,
    kind: { type: 'effect', source: 'x', onSuccess: [], onFail: [], onFailEach: [] },
  })
  const until = (s: GameState, label: string) => {
    for (let n = 0; s.pending && n < 12 && !labels(s).includes(label); n++)
      s = choose(s, labels(s)[0]!)
    return s
  }
  it('seals the bless tokens a test would remove', () => {
    let s = run({ ...blessed(), chaosBag: ['bless', 'bless'] }, test('combat'))
    s = until(s, 'choice.sealRemoved')
    s = choose(saved(s), 'choice.sealRemoved')
    expect(seals(s, LADY)).toBe(2)
    expect(s.chaosBag).toEqual([])
    expect(s.skillTest).toBeNull()
  })
  it('may decline, and gives +1 willpower', () => {
    let s = run({ ...blessed(), chaosBag: ['bless'] }, test('willpower'))
    s = choose(until(s, 'choice.sealRemoved'), 'choice.skip')
    expect(seals(s, LADY)).toBe(0)
    expect(s.chaosBag).toEqual([])
    const plain = run({ ...blessed(), chaosBag: [0] }, test('willpower'))
    expect(skillTestValue(plain).total).toBe(5)
  })
  it('exhausts to release 3 or to return 3 and deal 2 damage', () => {
    const s = withEnemy(sealed(blessed(), LADY, 3), {}, 'a')
    const [free, strike] = playerCardBehavior(LADY)!.fastOptions!(s, s.assets[LADY]!)
    const released = run(s, ...free!.then)
    expect(released.chaosBag.filter((t) => t === 'bless')).toHaveLength(5)
    expect(seals(released, LADY)).toBe(0)
    const struck = run(s, ...strike!.then)
    expect(foe(struck).damageTaken).toBe(2)
    expect(struck.chaosBag.filter((t) => t === 'bless')).toHaveLength(2)
    expect(struck.assets[LADY]!.exhausted).toBe(true)
    const few = sealed(blessed(), LADY, 2)
    expect(playerCardBehavior(LADY)!.fastOptions!(few, few.assets[LADY]!)).toEqual([])
  })
})

describe('True Magick', () => {
  const TOME = '08070'
  const study = (hand = [SHRIVELLING], uses = 1) =>
    withEnemy(withAsset(start({ hand }), TOME, { uses }), { fight: 3 }, 'a')
  it('resolves a Spell in hand as if it were that asset, with its own charge', () => {
    let s = study()
    expect(availableAbilities(s, 'a').filter((o) => o.key.startsWith(TOME))).toHaveLength(1)
    s = use(s, ':as:' + SHRIVELLING)
    expect(s.skillTest!.skill).toBe('willpower')
    expect(s.assets[TOME]).toMatchObject({ uses: 0, actsAs: SHRIVELLING })
    s = finish(saved(s))
    expect(foe(s).damageTaken).toBe(2)
    expect(s.assets[TOME]!.actsAs).toBeUndefined()
    expect(me(s).hand).toEqual([SHRIVELLING])
    expect(availableAbilities(s, 'a').filter((o) => o.key.startsWith(TOME))).toEqual([])
  })
  it('suffers the effects of the revealed Spell', () => {
    const s = finish(
      use({ ...study(), chaosBag: ['skull'], tokenValues: { skull: -1 } } as GameState, ':as:'),
    )
    expect(me(s).horror).toBe(1)
  })
  it('replenishes its charge at the start of each round, never above 1', () => {
    const begin: Message = { type: 'Forced', trigger: { type: 'roundBegins' } }
    expect(run(study([], 0), begin).assets[TOME]!.uses).toBe(1)
    expect(run(study([], 1), begin).assets[TOME]!.uses).toBe(1)
  })
  it('ignores assets that are not Spells or that use something else', () => {
    // .45 Automatic and a Spell with secrets (Feed the Mind).
    const s = study(['01016', '60209'])
    expect(availableAbilities(s, 'a').filter((o) => o.key.startsWith(TOME))).toEqual([])
  })
})
