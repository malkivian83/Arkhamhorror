import { playerCardDef, type ChaosToken, type GameState, type Trigger } from '@lcg/engine'
import { choose, labels } from '@lcg/engine/testing'
import { me, patch, run, table } from '../dunwich-pilot/testing'

/** Sheet with those options completed and those entries recorded. */
export const sheet = (code: string, options: string[], recorded: string[] = []) =>
  Object.fromEntries([
    ...options.map((o) => [o, playerCardDef(code)!.customizable![o]!] as const),
    ...recorded.map((r) => [r, 0] as const),
  ])
export const everyOption = (code: string) => Object.keys(playerCardDef(code)!.customizable!)
export const owning = (code: string, options: string[], recorded: string[] = [], who = 'a') =>
  patch({ customizations: { [code]: sheet(code, options, recorded) } }, who)
/** a's turn with two investigators and a known chaos bag. */
export const turn = (bag: ChaosToken[] = [9], changes: Parameters<typeof table>[0] = {}) => ({
  ...table({ actionsRemaining: 3, ...changes }),
  activeTurn: 'a',
  chaosBag: bag,
})
const STEPS = ['choice.revealToken', 'choice.applyResults', 'choice.continue', 'choice.skip']
/** Choose those labels in order, resolving the tests in between. */
export const answer = (
  s: GameState,
  ...wanted: (string | [string, Record<string, string | number>])[]
) => {
  for (const w of wanted) {
    const [label, params] = typeof w === 'string' ? [w, undefined] : w
    // Only the steps of a test are answered on the way, one at a time.
    for (let n = 0; s.pending && !labels(s).includes(label) && n < 40; n++) {
      const next = STEPS.find((l) => labels(s).includes(l))
      if (!next) break
      s = choose(s, next)
    }
    s = choose(s, label, params)
  }
  return s
}
/** Put a location next to the investigators' one, revealed. */
export const neighbour = (s: GameState, changes: object = {}): [GameState, string] => {
  const here = me(s).location!
  const to = s.locations[here]!.connections[0]!
  return [
    {
      ...s,
      locations: { ...s.locations, [to]: { ...s.locations[to]!, revealed: true, ...changes } },
    },
    to,
  ]
}
export const here = (s: GameState, changes: object): GameState => {
  const at = me(s).location!
  return { ...s, locations: { ...s.locations, [at]: { ...s.locations[at]!, ...changes } } }
}
/** Labels of the reactions that event offers. */
export const reactions = (s: GameState, trigger: Trigger) => run(s, { type: 'Reactions', trigger })
export const fast = (s: GameState) => run(s, { type: 'InvestigatorFastWindow' })
