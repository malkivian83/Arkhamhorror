// RR Revelation, Dilemma, Move, Nearest and Farthest, Massive.
import {
  activeInvestigators,
  canEnter,
  distancesFrom,
  enemyBarredFrom,
  enemyNeighbours,
  engagedEnemies,
  findEnemy,
  getInvestigator,
  leadInvestigator,
  moveBlocked,
  registerPlayerCard,
  type GameState,
  type Message,
} from '@lcg/engine'
import { ask, continuation, moveChoices } from '../dunwich-pilot/effects'
const code = '09107'
const enemies = (s: GameState) =>
  Object.values(s.enemies).filter((e) => !e.global && s.locations[e.location])
registerPlayerCard({
  code,
  dilemma: true,
  canPlay: () => false,
  revelation: (s, by) => {
    if (!Object.keys(s.enemies).length) return [{ type: 'DrawCards', investigator: by, amount: 1 }]
    const flee = activeInvestigators(s).flatMap((i): Message[] => [
      { type: 'DisengageAll', investigator: i.id },
      continuation(code, i.id, 'away'),
    ])
    return ask(
      by,
      [
        {
          label: 'choice.dreamHunt',
          then: enemies(s).map((e) => continuation(code, by, 'toward', { enemy: e.id })),
        },
        { label: 'choice.dreamFlee', then: flee },
      ],
      true,
    )
  },
  effect: (s, by, step, data) => {
    if (step === 'toward') {
      const e = findEnemy(s, String(data.enemy))
      if (
        !e ||
        e.traits?.includes('Elite') ||
        e.engagedWith ||
        activeInvestigators(s).some((i) => engagedEnemies(s, i.id).some((x) => x.id === e.id))
      )
        return []
      const distance = (from: string) => {
        const map = distancesFrom(s, from, e)
        return Math.min(
          ...activeInvestigators(s).map((i) =>
            i.location ? (map.get(i.location) ?? Infinity) : Infinity,
          ),
        )
      }
      const here = distance(e.location)
      if (!Number.isFinite(here) || here === 0) return []
      const steps = enemyNeighbours(s, e.location, e).filter(
        (to) => s.locations[to] && !enemyBarredFrom(s, e, to) && distance(to) === here - 1,
      )
      return ask(
        leadInvestigator(s)?.id ?? by,
        steps.map((location) => ({
          label: 'choice.pilotMove',
          params: { name: e.name, location: s.locations[location]!.name },
          target: { type: 'location', id: location },
          then: [{ type: 'MoveEnemy', enemy: e.id, location }],
        })),
      )
    }
    const i = getInvestigator(s, by)
    if (step !== 'away' || !i.location || i.eliminated || moveBlocked(s, by)) return []
    const distances = distancesFrom(s, i.location)
    const nearest = Math.min(...enemies(s).map((e) => distances.get(e.location) ?? Infinity))
    if (!Number.isFinite(nearest)) return []
    const targets = enemies(s).filter((e) => distances.get(e.location) === nearest)
    return ask(
      by,
      moveChoices(s, by).filter((c) => {
        if (c.target?.type !== 'location' || !canEnter(s, by, c.target.id)) return false
        const fromStep = distancesFrom(s, c.target.id)
        return targets.some((e) => (fromStep.get(e.location) ?? Infinity) > nearest)
      }),
    )
  },
})
