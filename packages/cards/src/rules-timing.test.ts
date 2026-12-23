import {
  createGame,
  dispatch,
  playerCardDef,
  registerPlayerCard,
  type Enemy,
  type GameState,
  type Message,
} from '@lcg/engine'
import { choose, during, ghoul, labels, testInvestigator, testScenario } from '@lcg/engine/testing'
import { expect, it } from 'vitest'
import { code } from './core-2026/player-cards'
import { game, me, patch, withAsset } from './dunwich-pilot/testing'

const quiet = (state: GameState): GameState => ({ ...state, pending: null, queue: [] })
const base = (players?: string[]) => quiet(game(players))
const enemy = (id: string, changes: Partial<Enemy> = {}): Enemy => ({
  ...ghoul,
  id,
  health: 9,
  maxHealth: 9,
  damageTaken: 0,
  location: 'A',
  engagedWith: 'a',
  exhausted: false,
  ...changes,
})
const withEnemies = (state: GameState, ...enemies: Enemy[]): GameState => ({
  ...state,
  enemies: { ...state.enemies, ...Object.fromEntries(enemies.map((e) => [e.id, e])) },
})
const WEAKNESS = code(6)
const NORMAL = code(89)

it('drawing with an empty deck and discard pile defeats the investigator with 1 mental trauma', () => {
  const draw: Message = { type: 'DrawCards', investigator: 'a', amount: 1 }
  const empty = patch({ deck: [], discard: [] })(base(['a', 'b']))
  const s = dispatch(empty, draw)
  expect(me(s)).toMatchObject({ eliminated: true, horror: 0 })
  expect(s.campaignLog?.investigators.a).toMatchObject({ mentalTrauma: 1, physicalTrauma: 0 })

  const reshuffled = dispatch(patch({ discard: [NORMAL] })(empty), draw)
  expect(me(reshuffled)).toMatchObject({ eliminated: false, horror: 1, deck: [] })
  expect(me(reshuffled).hand).toContain(NORMAL)
})

it('a weakness enemy leaves the game with its owner; other enemies stay at the location', () => {
  const s = dispatch(
    withEnemies(base(['a', 'b']), enemy('own', { owner: 'a' }), enemy('encounter')),
    { type: 'DefeatInvestigator', investigator: 'a' },
  )
  expect(Object.keys(s.enemies)).toEqual(['encounter'])
  expect(s.enemies.encounter).toMatchObject({ location: 'A' })
})

it('an enemy phase attacker exhausts only after its attack and the abilities it triggers', () => {
  const probe = 'rules-timing-exhaust-probe'
  const seen: boolean[] = []
  registerPlayerCard({
    code: probe,
    handReactions: (state, trigger) => {
      if (trigger.type === 'afterEnemyAttack') seen.push(state.enemies[trigger.enemy]!.exhausted)
      return []
    },
  })
  const s = dispatch(withEnemies(patch({ hand: [probe] })(base()), enemy('e')), {
    type: 'EnemyAttack',
    enemy: 'e',
    investigator: 'a',
    exhaustAfter: true,
  })
  expect(seen.length).toBeGreaterThan(0)
  expect(seen).not.toContain(true)
  expect(s.enemies.e!.exhausted).toBe(true)
})

it.each([
  ['fight', 'retaliate', false],
  ['fight', 'retaliate', true],
  ['evade', 'alert', false],
  ['evade', 'alert', true],
] as const)(
  'after failing to %s, %s attacks once the token results apply (they exhaust it: %s)',
  (kind, keyword, exhausts) => {
    let s = during(
      game(),
      (state) => ({
        ...withEnemies(state, enemy('e', { keywords: [keyword], fight: 9, evade: 9 })),
        interactive: true,
        chaosBag: [0],
      }),
      {
        type: 'BeginSkillTest',
        investigator: 'a',
        skill: kind === 'fight' ? 'combat' : 'agility',
        difficulty: 9,
        kind: { type: kind, enemy: 'e' },
      } as Message,
    )
    s = choose(s, 'choice.revealToken')
    s = {
      ...s,
      skillTest: {
        ...s.skillTest!,
        tokenOnFail: exhausts ? [{ type: 'ExhaustEnemy', enemy: 'e' }] : [],
      },
    }
    s = choose(s, 'choice.applyResults')
    expect(me(s).damage).toBe(exhausts ? 0 : ghoul.damage)
  },
)

it('weaknesses count towards the hand size but cannot be chosen to discard', () => {
  const s = dispatch(
    {
      ...patch({ hand: [WEAKNESS, ...Array<string>(8).fill(NORMAL)] })(base()),
      interactive: true,
    },
    { type: 'CheckHandSize', investigator: 'a' },
  )
  expect(playerCardDef(WEAKNESS)?.weakness).toBeTruthy()
  // With a single legal card there is nothing to choose: it is discarded at once.
  expect(s.pending?.question.choices.map((choice) => choice.params?.card) ?? me(s).discard).toEqual(
    [NORMAL],
  )
})

it('a massive enemy exhausts in the enemy phase only if it had someone to attack', () => {
  const s = dispatch(
    withEnemies(
      base(),
      enemy('here', { keywords: ['massive'], engagedWith: null }),
      enemy('away', { keywords: ['massive'], engagedWith: null, location: 'C' }),
    ),
    { type: 'EnemiesAttack' },
  )
  expect(s.enemies.here!.exhausted).toBe(true)
  expect(s.enemies.away!.exhausted).toBe(false)
})

it('the encounter deck is refilled as soon as its last card has been resolved', () => {
  const s = dispatch(
    {
      ...base(),
      encounterDeck: [{ ...ghoul }],
      encounterDiscard: [
        { ...ghoul, code: 'd1' },
        { ...ghoul, code: 'd2' },
      ],
    },
    { type: 'DrawEncounterCard', investigator: 'a' },
  )
  expect(s.encounterDeck.map((card) => card.code).sort()).toEqual(['d1', 'd2'])
  expect(s.encounterDiscard).toEqual([])
})

it('Counterpunch can also be played after a canceled attack', () => {
  const attack = (card: string) =>
    dispatch(
      {
        ...withEnemies(patch({ hand: [card], resources: 5 })(base()), enemy('e')),
        canceledAttack: 'e',
      },
      { type: 'ResolveEnemyAttack', enemy: 'e', investigator: 'a', exhaustAfter: false },
    )
  const s = attack('60112')
  expect(me(s).damage).toBe(0)
  expect(labels(s)).toContain('ability.playCard')
  expect(attack('60122').pending).toBeNull()
})

it('Dexter Drake may return the other copy of the asset he has just played', () => {
  const dexter = code(10)
  const machete = code(20)
  let s = quiet(
    createGame({
      seed: 3,
      scenario: testScenario(),
      investigators: [testInvestigator(dexter)],
    }),
  )
  s = withAsset(s, machete, { id: 'old', owner: dexter })
  s = withAsset(s, machete, { id: 'new', owner: dexter })
  s = dispatch(
    { ...patch({ hand: [] }, dexter)(s), interactive: true },
    {
      type: 'Forced',
      trigger: { type: 'afterPlayAsset', investigator: dexter, code: machete, asset: 'new' },
    },
  )
  const targets = s
    .pending!.question.choices.filter((choice) => choice.label === 'ability.dexterReturn')
    .map((choice) => choice.target)
  expect(targets).toEqual([{ type: 'asset', id: 'old' }])
})

it('Dial of Ancients is limited to one copy per deck', () => {
  expect(playerCardDef('11035')?.deckLimit).toBe(1)
})
