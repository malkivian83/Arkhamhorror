import {
  availableAbilities,
  createGame,
  dispatch,
  playerCardDef,
  type Asset,
  type EnemyCard,
  type GameState,
  type Investigator,
  type Message,
} from '@lcg/engine'
import {
  choose,
  during,
  ghoul,
  labels,
  spawnAt,
  testInvestigator,
  testScenario,
} from '@lcg/engine/testing'
import '../index'

export function game(players = ['a']): GameState {
  let state = createGame({
    seed: 3,
    scenario: testScenario(),
    investigators: players.map((id) => testInvestigator(id)),
  })
  if (state.pending?.question.prompt === 'prompt.chooseNextInvestigator')
    state = choose(state, 'choice.investigator', { name: 'A' })
  return state
}
export const me = (state: GameState) => state.investigators[0]!
export const patch =
  (changes: Partial<Investigator>, who = 'a') =>
  (state: GameState): GameState => ({
    ...state,
    investigators: state.investigators.map((investigator) =>
      investigator.id === who ? { ...investigator, ...changes } : investigator,
    ),
  })
export function withAsset(state: GameState, code: string, changes: Partial<Asset> = {}): GameState {
  const asset: Asset = {
    id: code,
    code,
    owner: 'a',
    damage: 0,
    horror: 0,
    exhausted: false,
    uses: playerCardDef(code)?.uses?.count ?? 0,
    ...changes,
  }
  return { ...state, assets: { ...state.assets, [asset.id]: asset } }
}
export function hand(state: GameState, code: string): GameState {
  return during(state, patch({ hand: [code], resources: 10 }))
}
export const play = (state: GameState, code: string) =>
  choose(hand(state, code), 'action.play', { card: playerCardDef(code)!.name })
/** Concise helpers shared by the rules tests of later batches. */
export const clear = (s: GameState): GameState => ({ ...s, pending: null, queue: [] })
export const table = (changes: Partial<Investigator> = {}, players = ['a', 'b']): GameState => ({
  ...patch({ resources: 10, hand: [], discard: [], deck: ['01088', '01088'], ...changes })(
    clear(game(players)),
  ),
  interactive: true,
})
export const run = (s: GameState, ...m: Message[]) => dispatch(clear(s), ...m)
export const playCard = (s: GameState, code: string, investigator = 'a') =>
  run(s, { type: 'PlayCard', investigator, code })
export const ability = (s: GameState, suffix: string, by = 'a') =>
  availableAbilities(s, by).find((o) => o.key.includes(suffix))
export const use = (s: GameState, suffix: string, by = 'a') =>
  run(s, { ...ability(s, suffix, by)!, type: 'UseAbility', investigator: by })
export const withEnemy = (s: GameState, overrides: Partial<EnemyCard> = {}, by?: string) =>
  run(s, spawnAt(me(s).location!, { ...ghoul, health: 12, ...overrides }, by))
export const foe = (s: GameState) => Object.values(s.enemies)[0]!
/** Finish the current test, declining every optional decision. */
export function finish(s: GameState): GameState {
  for (let n = 0; s.pending && n < 40; n++) {
    const all = labels(s)
    const next = ['choice.revealToken', 'choice.applyResults', 'choice.skip', 'choice.continue']
    const label = next.find((l) => all.includes(l))
    if (!label) break
    s = choose(s, label)
  }
  return s
}
export const saved = (s: GameState) => JSON.parse(JSON.stringify(s)) as GameState
