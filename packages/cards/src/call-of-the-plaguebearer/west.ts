import { getInvestigator, type Enemy, type GameState, type Message } from '@lcg/engine'
import { D } from './dawn-data'

/** Herbert West: «Cuando un enemigo fuese a ser derrotado en tu Lugar, agota a Herbert West». */
export function westInstead(s: GameState, e: Enemy): Message[] | null {
  if (s.scenarioMeta?.dawnWestDeclined === e.id) return null
  const west = Object.values(s.assets).find(
    (a) => a.code === D.west && !a.exhausted && getInvestigator(s, a.owner).location === e.location,
  )
  if (!west) return null
  return [
    {
      type: 'Ask',
      investigator: west.owner,
      question: {
        kind: 'chooseOne',
        prompt: 'prompt.plaguebearer.dawn.west',
        choices: [
          {
            label: 'choice.plaguebearer.dawn.west',
            params: { enemy: e.name },
            then: [
              { type: 'ExhaustAsset', asset: west.id },
              { type: 'HealEnemy', enemy: e.id, amount: 2 },
              { type: 'DiscoverClues', investigator: west.owner, amount: 2, location: e.location },
            ],
          },
          {
            label: 'choice.skip',
            then: [
              { type: 'SetScenarioMeta', key: 'dawnWestDeclined', value: e.id },
              { type: 'DefeatEnemy', enemy: e.id },
            ],
          },
        ],
      },
    },
  ]
}
