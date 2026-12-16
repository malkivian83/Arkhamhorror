import { registerPlayerCard } from '@lcg/engine'
// RR: Turn, Victory Display. The bonus belongs to the player even if the event is copied.
const code = '06160'
registerPlayerCard({
  code,
  canPlay: (state, investigator) =>
    state.activeTurn === investigator &&
    (state.defeatedEnemyHealthThisTurn?.[investigator] ?? 0) >= 6,
  play: (state, investigator) => {
    const key = 'resolutionXP:' + investigator
    return [
      { type: 'EventToVictory', investigator, code, points: 0 },
      { type: 'SetScenarioMeta', key, value: Number(state.scenarioMeta?.[key] ?? 0) + 1 },
      { type: 'EndTurn', investigator },
    ]
  },
})
