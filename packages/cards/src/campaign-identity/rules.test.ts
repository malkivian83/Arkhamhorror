import { describe, expect, it } from 'vitest'
import {
  availableAbilities,
  availableActions,
  getInvestigator,
  investigatorBehavior,
  playerCardBehavior,
  playerCardDef,
  skillTestValue,
  type ChaosToken,
  type GameState,
  type Message,
} from '@lcg/engine'
import { choose, labels } from '@lcg/engine/testing'
import {
  activeMembers,
  brandedSpell,
  canPlayNext,
  cardPool,
  currentInvestigator,
  deckIssues,
  finishScenario,
  isStandard,
  newCampaign,
  purchase,
  purchaseOptions,
  removableCards,
  replacementOptions,
  startScenario,
  starterDeck,
  type Campaign,
} from '@lcg/cards'
import {
  finish,
  me,
  patch,
  run,
  saved,
  table,
  use,
  withAsset,
  withEnemy,
} from '../dunwich-pilot/testing'

const DAISY = '01002'
const AGNES = '01004'
const [ANALYSIS, COFFER, WORK, HOMUNCULUS, CHANGE, BRAND] = [
  '04106',
  '05196',
  '11068a',
  '11068b',
  '11076',
  '11080',
] as const
const CACHE = '01088'
const SHRIVELLING = '01060'

/** A legal deck of that investigator that includes some cards. */
const deckOf = (investigator: string, extra: string[], without: string[] = []) => {
  const def = playerCardDef(investigator)!
  const permanent = extra.filter((c) => [ANALYSIS, WORK, BRAND].includes(c as never))
  const chosen = extra.filter((c) => !permanent.includes(c))
  const filler = cardPool(investigator)
    .filter(
      (c) =>
        c.xp === 0 &&
        isStandard(c.code) &&
        !without.includes(c.code) &&
        !extra.some((e) => playerCardDef(e)?.name === c.name) &&
        !/^(04106|06279|03264|09077|10079|08125|08046|08059|08031|11095|02110|03308|04109|11068a|07303|09042|09060|09079|09101)$/.test(
          c.code,
        ) &&
        !c.customizable &&
        !c.bonded &&
        !c.traits.includes('Covenant') &&
        (c.class === def.class || c.class === 'neutral') &&
        (c.deckLimit ?? 2) === 2,
    )
    .slice(0, 30 - chosen.length)
    .map((c) => c.code)
  return [...(def.signatures ?? []), ...permanent, ...chosen, ...filler]
}
const campaignOf = (
  members: { investigator: string; cards: string[] }[],
  xp = 0,
  id = 'brethren-of-ash',
): Campaign => {
  const c = newCampaign(id, members, 'easy')
  for (const r of Object.values(c.log.investigators)) r.xp = xp
  return c
}
const ended = (c: Campaign, defeated: string[] = [], resigned: string[] = []): Campaign => {
  const s = startScenario(c, 5, false)
  return finishScenario(c, {
    ...s,
    outcome: { type: 'resolution', resolution: 1 },
    investigators: s.investigators.map((i) => ({
      ...i,
      eliminated: defeated.includes(i.id) || resigned.includes(i.id),
      resigned: resigned.includes(i.id),
    })),
  })
}
const start = (changes = {}, players = ['a']): GameState => ({
  ...patch({ skills: { willpower: 5, intellect: 5, combat: 5, agility: 5 }, ...changes })(
    table(changes, players),
  ),
  activeTurn: 'a',
  chaosBag: [0],
})

describe('Shrewd Analysis', () => {
  const STONE = '02021' // Strange Solution (Unidentified)
  const VERSIONS = ['02262', '02263', '02264', '51004']
  const build = (extra: string[], xp = 4) => {
    const c = campaignOf([{ investigator: DAISY, cards: deckOf(DAISY, extra) }], xp)
    c.log.notes.push(playerCardBehavior(VERSIONS[0]!)!.requiredResearch!)
    return c
  }
  const upgraded = (c: Campaign) =>
    c.investigators[0]!.deck.filter((x) => playerCardDef(x)?.name === 'Strange Solution')
  it('upgrades two copies at random for the price of one', () => {
    const c = build([ANALYSIS, STONE, STONE])
    const option = purchaseOptions(c, DAISY).find((o) => o.code === '02262')!
    expect(option).toMatchObject({ analysis: true, replaces: STONE, cost: 4 })
    const seen = new Set<string>()
    for (let seed = 1; seed <= 8; seed++) {
      const next = purchase(c, DAISY, '02262', { upgrade: true, analysis: true, seed })
      expect(next.log.investigators[DAISY]!.xp).toBe(0)
      expect(upgraded(next)).toHaveLength(2)
      for (const code of upgraded(next)) {
        expect(VERSIONS).toContain(code)
        seen.add(code)
      }
      expect(deckIssues(next)).toEqual([])
    }
    expect(seen.size).toBeGreaterThan(1)
  })
  it('is optional and needs the card and a second copy', () => {
    const c = build([ANALYSIS, STONE, STONE])
    expect(upgraded(purchase(c, DAISY, '02263', { upgrade: true })).sort()).toEqual([
      STONE,
      '02263',
    ])
    const flags = (x: Campaign) => purchaseOptions(x, DAISY).filter((o) => o.analysis)
    expect(flags(build([STONE, STONE]))).toEqual([])
    expect(flags(build([ANALYSIS, STONE]))).toEqual([])
    expect(() =>
      purchase(build([STONE, STONE]), DAISY, '02262', { upgrade: true, analysis: true }),
    ).toThrow()
  })
})

describe("The Council's Coffer", () => {
  const box = (changes = {}, players = ['a', 'b'], uses = 1): GameState => {
    const s = start(changes, players)
    return withAsset(
      patch({ actionsRemaining: 3, skills: me(s).skills, ...changes }, players.at(-1)!)(s),
      COFFER,
      { uses },
    )
  }
  const options = (s: GameState, by: string) =>
    availableAbilities(s, by).filter((o) => o.key.startsWith(COFFER))
  it('enters play with one lock per investigator', () => {
    const s = run(start({ hand: [COFFER] }, ['a', 'b', 'c']), {
      type: 'PlayCard',
      investigator: 'a',
      code: COFFER,
    })
    expect(Object.values(s.assets).find((a) => a.code === COFFER)!.uses).toBe(3)
  })
  it('costs two actions, tests any skill, and others there can use it', () => {
    let s = box({}, ['a', 'b'], 2)
    expect(options(s, 'a')).toHaveLength(4)
    expect(options(s, 'b')).toHaveLength(4)
    expect(options(s, 'b').every((o) => o.provokes && o.actions === 2)).toBe(true)
    s = { ...s, activeTurn: 'b' }
    s = run(s, { ...options(s, 'b')[2]!, type: 'UseAbility', investigator: 'b' } as Message)
    expect(s.skillTest).toMatchObject({ investigator: 'b', skill: 'combat', difficulty: 5 })
    s = finish(s)
    expect(getInvestigator(s, 'b').actionsRemaining).toBe(1)
    expect(s.assets[COFFER]!.uses).toBe(1)
    const away = Object.keys(s.locations).find((l) => l !== me(s).location)!
    expect(options(patch({ location: away }, 'b')(s), 'b')).toEqual([])
  })
  it('lets each investigator play a card for free, then is exiled once per campaign', () => {
    let s = box({ deck: ['01018', CACHE], discard: ['01016'], resources: 0 })
    s = use(s, ':willpower')
    while (!labels(s).includes('ability.searchDeck')) s = choose(s, labels(s)[0]!)
    expect(s.pending!.investigator).toBe('a')
    s = choose(saved(s), 'ability.searchDeck')
    s = choose(s, 'choice.playFree', { card: playerCardDef('01018')!.name })
    expect(s.pending!.investigator).toBe('b')
    s = choose(s, 'choice.playFromDiscardFree', { card: playerCardDef('01016')!.name })
    expect(Object.values(s.assets).map((a) => [a.owner, a.code])).toEqual([
      ['a', '01018'],
      ['b', '01016'],
    ])
    expect(getInvestigator(s, 'b').discard).toEqual([])
    expect(me(s)).toMatchObject({ resources: 0, deck: [CACHE] })
    expect(s.exiled).toEqual([{ investigator: 'a', code: COFFER }])
    expect(s.campaignLog!.notes).toContain('councilsCofferOpened')
    // A second one in the same campaign does nothing.
    s = finish(use(withAsset(patch({ actionsRemaining: 3 })(s), COFFER, { uses: 1 }), ':willpower'))
    expect(s.pending).toBeNull()
    expect(s.assets[COFFER]!.uses).toBe(0)
  })
})

describe('The Great Work', () => {
  const build = (other: string[] = []) =>
    campaignOf([
      { investigator: AGNES, cards: deckOf(AGNES, [WORK, ...other]) },
      { investigator: DAISY, cards: deckOf(DAISY, []) },
    ])
  it('earns 1 experience after each scenario, also when resigning', () => {
    const c = ended(build(), [], [AGNES])
    expect(c.log.investigators[AGNES]!.xp).toBe(1)
    expect(c.log.investigators[DAISY]!.xp).toBe(0)
    expect(c.results[0]!.xp[AGNES]).toBe(1)
    expect(activeMembers(c).map((i) => i.id)).toEqual([AGNES, DAISY])
  })
  it('replaces a defeated owner with the homunculus for the rest of the campaign', () => {
    const before = build()
    before.log.investigators[AGNES]!.storyAssets = ['01117']
    before.log.investigators[AGNES]!.physicalTrauma = 2
    const c = ended(before, [AGNES])
    const own = playerCardDef(AGNES)!.signatures!
    const usurper = c.investigators[0]!
    expect(usurper.id).toBe(HOMUNCULUS)
    expect(currentInvestigator(c, AGNES)).toBe(HOMUNCULUS)
    expect(currentInvestigator(c, DAISY)).toBe(DAISY)
    expect(usurper.deck).toHaveLength(before.investigators[0]!.deck.length - 1)
    for (const code of [...own, WORK]) expect(usurper.deck).not.toContain(code)
    const weaknesses = (deck: string[]) =>
      deck.filter((x) => playerCardDef(x)?.weakness === 'basicweakness').length
    expect(weaknesses(usurper.deck)).toBe(weaknesses(before.investigators[0]!.deck) + own.length)
    expect(c.log.investigators[AGNES]).toBeUndefined()
    expect(c.log.investigators[HOMUNCULUS]).toMatchObject({
      physicalTrauma: 0,
      storyAssets: ['01117'],
    })
    // Its deck cannot change, but it is legal.
    c.log.investigators[HOMUNCULUS]!.xp = 20
    expect(purchaseOptions(c, HOMUNCULUS)).toEqual([])
    expect(removableCards(c, HOMUNCULUS)).toEqual([])
    expect(deckIssues(c)).toEqual([])
    expect(canPlayNext(c)).toBe(true)
    expect(replacementOptions(c).length).toBeGreaterThan(0)
    const s = startScenario(c, 9, false)
    expect(s.investigators[0]).toMatchObject({
      id: HOMUNCULUS,
      health: 6,
      sanity: 6,
      skills: { willpower: 2, intellect: 2, combat: 2, agility: 2 },
    })
    // "When you are defeated: You are killed."
    expect(ended(c, [HOMUNCULUS]).log.investigators[HOMUNCULUS]!.killed).toBe(true)
  })
  it('is only bought at deck creation, by one investigator of the group', () => {
    const c = campaignOf([{ investigator: AGNES, cards: deckOf(AGNES, []) }], 20)
    expect(purchaseOptions(c, AGNES).some((o) => o.code === WORK)).toBe(false)
    expect(() =>
      campaignOf([
        { investigator: AGNES, cards: deckOf(AGNES, [WORK]) },
        { investigator: '02004', cards: deckOf('02004', [WORK]) },
      ]),
    ).toThrow('deck.problem.greatWorkGroup')
    expect(() =>
      campaignOf([{ investigator: HOMUNCULUS, cards: starterDeck('daniela' as never) }]),
    ).toThrow()
  })
  it('gives the homunculus +2 on Spell abilities and a card with its elder sign', () => {
    const lost = (s: GameState): GameState => ({
      ...s,
      investigators: s.investigators.map((i) => ({ ...i, front: HOMUNCULUS })),
    })
    const base = lost(withEnemy(start({ deck: [CACHE] }), { fight: 3 }, 'a'))
    const spell = use(withAsset(base, SHRIVELLING, { uses: 4 }), SHRIVELLING)
    expect(skillTestValue(spell).total).toBe(7)
    const gun = use(withAsset(base, '01016', { uses: 4 }), '01016')
    expect(skillTestValue(gun).total).toBe(6)
    const drawn = finish(
      use(
        { ...withAsset(base, SHRIVELLING, { uses: 4 }), chaosBag: ['elderSign' as ChaosToken] },
        SHRIVELLING,
      ),
    )
    expect(me(drawn).hand).toEqual([CACHE])
  })
})

describe('Transfiguration', () => {
  const ROLAND = '01001'
  const turn = (code: string, changes = {}) =>
    run(start({ hand: [CHANGE, CHANGE], deck: [CACHE, CACHE], ...changes }), {
      type: 'ReplaceFront',
      investigator: 'a',
      code,
    })
  it('replaces the whole front with that of an investigator nobody plays', () => {
    let s = start({ hand: [CHANGE, CHANGE], damage: 1 })
    const action = availableActions(s, 'a').find((a) => a.kind === 'play')!
    s = run(s, { type: 'TakeAction', investigator: 'a', action })
    expect(labels(s).length).toBeGreaterThan(30)
    const agnes = playerCardDef(AGNES)!
    const at = s.pending!.question.choices.findIndex((c) => c.params?.card === agnes.name)
    s = run({ ...saved(s), pending: null }, ...s.pending!.question.choices[at]!.then)
    expect(me(s)).toMatchObject({
      id: 'a',
      name: agnes.name,
      skills: agnes.skills,
      health: agnes.health,
      sanity: agnes.sanity,
      damage: 1,
    })
    // Max once per game.
    expect(availableActions(s, 'a').some((a) => a.kind === 'play')).toBe(false)
  })
  it('gains the abilities of the new front', () => {
    let s = withEnemy(turn(ROLAND), { health: 1 }, 'a')
    const at = me(s).location!
    s = { ...s, locations: { ...s.locations, [at]: { ...s.locations[at]!, clues: 2 } } }
    const enemy = Object.keys(s.enemies)[0]!
    s = run(s, { type: 'DamageEnemy', enemy, amount: 5, by: 'a' })
    expect(investigatorBehavior(ROLAND)!.reactions).toBeDefined()
    expect(labels(s).length).toBeGreaterThan(1)
    s = choose(s, labels(s)[0]!)
    expect(me(s).clues).toBe(1)
  })
  it('defeats an investigator whose damage reaches the new health', () => {
    const fragile = turn(DAISY, { damage: 5 })
    expect(me(fragile).eliminated).toBe(true)
  })
})

describe('Eldritch Brand', () => {
  const rich = (spells: string[], xp = 10) =>
    campaignOf([{ investigator: AGNES, cards: deckOf(AGNES, spells, [SHRIVELLING]) }], xp)
  const branded = () =>
    purchase(rich([SHRIVELLING, SHRIVELLING]), AGNES, BRAND, { brand: SHRIVELLING })
  it('costs 10, records a spell and keeps a single copy of it', () => {
    const c = rich([SHRIVELLING, SHRIVELLING])
    const option = purchaseOptions(c, AGNES).find((o) => o.code === BRAND)!
    expect(option.cost).toBe(10)
    expect(option.brands).toContain(SHRIVELLING)
    expect(() => purchase(c, AGNES, BRAND)).toThrow('campaign.brand.choose')
    expect(() => purchase(c, AGNES, BRAND, { brand: CACHE })).toThrow('campaign.brand.choose')
    const next = branded()
    expect(brandedSpell(next.log, AGNES)).toBe('Shrivelling')
    expect(next.investigators[0]!.deck.filter((x) => x === SHRIVELLING)).toHaveLength(1)
    next.log.investigators[AGNES]!.xp = 10
    // The free slot takes another card, never a second copy; upgrades stay branded.
    const again = purchaseOptions(next, AGNES).filter((o) => o.name === 'Shrivelling')
    expect(again.length).toBeGreaterThan(0)
    expect(again.every((o) => o.replaces === SHRIVELLING)).toBe(true)
  })
  it('chooses the spell in the first game when bought at deck creation', () => {
    let s = start({ deck: [SHRIVELLING, '01065', '01065', CACHE], resources: 5 })
    s = run(withAsset(s, BRAND), {
      type: 'Reactions',
      trigger: { type: 'beforeOpeningHand', investigator: 'a' },
    } as Message)
    // Only spells with a single copy: the deck may not include more.
    expect(
      s.pending!.question.choices.filter((c) => c.label === 'ability.playBranded'),
    ).toHaveLength(1)
    s = choose(s, 'ability.playBranded')
    expect(s.campaignLog!.values['branded:a']).toBe('Shrivelling')
    expect(s.campaignLog!.notes).not.toContain('branded:a')
    expect(me(s).resources).toBe(2)
  })
  it('plays the branded spell before the opening hand, paying its cost', () => {
    let c = branded()
    c = purchase(c, AGNES, '01065')
    let s = startScenario(c, 4, true)
    for (let n = 0; s.pending && n < 20 && !labels(s).includes('ability.playBranded'); n++)
      s = choose(s, labels(s)[0]!)
    s = choose(s, 'ability.playBranded')
    const spell = Object.values(s.assets).find((a) => a.code === SHRIVELLING)!
    expect(spell.uses).toBe(4)
    expect(s.investigators[0]!.resources).toBe(2)
    expect(s.investigators[0]!.deck).not.toContain(SHRIVELLING)
    expect(s.investigators[0]!.hand).toHaveLength(5)
  })
})
