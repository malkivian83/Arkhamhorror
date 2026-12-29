import { accountStorage } from '../account/storage'
import {
  cardPool,
  finishScenario,
  isStandard,
  newCampaign,
  starterDeckList,
  startScenario,
  resolveDisappearance,
  resolveExpeditionAttack,
  restfulNight,
} from '@lcg/cards'
import { dispatch, isPermanent } from '@lcg/engine'
import { throughSetup, withForcedOrder } from '@lcg/engine/testing'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { showAutoSteps } from '../game/autoStepsPreference'
import { canonical, replay, session, SESSION_KEY } from '../game/session'
import lodge from '../../../../docs-proyecto/evidencias/gala-lodge-57.json'
import type { PlayerInput } from '@lcg/engine'
import { markOf } from '../game/undo'
import { useDecksStore } from './decks'
import { useGameStore } from './game'

let values: Map<string, string>
beforeEach(() => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) })
  vi.stubGlobal('document', { visibilityState: 'visible' })
  accountStorage.clear()
  values = new Map()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  })
  setActivePinia(createPinia())
})
afterEach(() => vi.unstubAllGlobals())
const rewarded = () => {
  const campaign = newCampaign('brethren-of-ash', ['joe'], 'easy')
  return session(null, null, { ...campaign, log: { ...campaign.log, rewards: ['12181'] } })
}
describe('recuperación de recompensas junto con la campaña', () => {
  it('starts and reloads a Chapter Two Dunwich campaign from the first prologue frame', () => {
    const game = useGameStore()
    game.start(
      'the-dunwich-legacy',
      ['joe'],
      'standard',
      [],
      'the-house-always-wins',
      'chapter-two',
    )
    expect(game.campaign?.encounterSetVariant).toBe('chapter-two')
    expect(game.state?.scenarioMeta?.chapterTwoEncounters).toBe(1)
    expect(game.storageIssue).toBeNull()
    const saved = accountStorage.getItem(SESSION_KEY)!
    expect(saved).toBeTruthy()
    setActivePinia(createPinia())
    expect(useGameStore().campaign?.encounterSetVariant).toBe('chapter-two')
    expect(useGameStore().state?.scenarioId).toBe('the-house-always-wins')
    expect(useGameStore().storageIssue).toBeNull()
  })
  it('guarda al momento la personalización de una carta e insertar Carnevale', () => {
    const campaign = newCampaign('brethren-of-ash', ['joe'], 'standard')
    const [member] = campaign.investigators
    const id = member!.id
    const game = useGameStore()
    game.importSession(
      JSON.stringify(
        session(null, null, {
          ...campaign,
          scenarioIndex: 1,
          results: [{ scenario: 'spreading-flames', outcome: { type: 'noResolution' }, xp: {} }],
          log: {
            ...campaign.log,
            investigators: { [id]: { ...campaign.log.investigators[id]!, xp: 10 } },
          },
        }),
      ),
    )
    const saved = () => JSON.parse(accountStorage.getItem(SESSION_KEY)!).campaign
    game.customizeCard(
      id,
      '09042',
      { 'card:Medical Texts': 0 },
      { copies: 1, remove: member!.deck.filter(isStandard).slice(0, 1) },
    )
    expect(game.error).toBeNull()
    expect(saved().log.investigators[id].xp).toBe(9)
    game.insertCarnevale()
    expect(saved().carnevaleAt).toBe(1)
  })
  it('inicia una campaña con un mazo válido que incluye una recompensa ganada', () => {
    const decks = useDecksStore()
    decks.addRewards(['12181'])
    const deck = starterDeckList('daniela', 'collector', 'Collector')
    const extra = cardPool(deck.investigator)
      .filter(
        (c) =>
          !/^(09042|09060|09079|09101)$/.test(c.code) &&
          !c.xp &&
          !isPermanent(c.code) &&
          !deck.cards.includes(c.code),
      )
      .slice(0, 5)
    deck.cards.push('12181', ...extra.map((c) => c.code))
    expect(decks.check(deck).problems).toEqual([])
    const game = useGameStore()
    game.start('brethren-of-ash', [deck], 'standard')
    expect(game.campaign?.log.rewards).toContain('12181')
    expect(game.state?.scenarioId).toBe('spreading-flames')
    expect(game.storageIssue).toBeNull()
  })

  it('rechazar un mazo inválido conserva la campaña y el guardado actuales', () => {
    const game = useGameStore()
    game.start('brethren-of-ash', ['joe'], 'standard')
    const campaign = game.campaign
    const state = game.state
    const saved = accountStorage.getItem(SESSION_KEY)
    accountStorage.setItem('active-save', 'current-adventure')
    expect(() =>
      game.start('brethren-of-ash', [{ investigator: '12001', cards: [] }], 'standard'),
    ).toThrow()
    expect(game.campaign).toBe(campaign)
    expect(game.state).toBe(state)
    expect(accountStorage.getItem(SESSION_KEY)).toBe(saved)
    expect(accountStorage.getItem('active-save')).toBe('current-adventure')
  })
  it('importar una campaña recupera Collector en el constructor de mazos', () => {
    const game = useGameStore()
    expect(game.importSession(JSON.stringify(rewarded()))).toBe(true)
    expect(useDecksStore().rewards).toContain('12181')
  })
  it('recargar una campaña también reconstruye la recompensa si falta la clave auxiliar', () => {
    accountStorage.setItem(SESSION_KEY, JSON.stringify(rewarded()))
    expect(useGameStore().campaign?.log.rewards).toContain('12181')
    expect(useDecksStore().rewards).toContain('12181')
  })
  it('una clave auxiliar de recompensas dañada no impide recuperar la campaña', () => {
    accountStorage.setItem('lcg:rewards', '{}')
    expect(useGameStore().importSession(JSON.stringify(rewarded()))).toBe(true)
    expect(useDecksStore().rewards).toEqual(['12181'])
  })
  it('un archivo rechazado no concede recompensas ni sustituye el guardado', () => {
    const game = useGameStore()
    expect(game.importSession(JSON.stringify({ ...rewarded(), version: 99 }))).toBe(false)
    expect(useDecksStore().rewards).toEqual([])
    expect(values.has(SESSION_KEY)).toBe(false)
  })
})

const inputs = (game: ReturnType<typeof useGameStore>) =>
  (JSON.parse(game.exportSession()) as { history: { inputs: unknown[] } }).history.inputs
describe('pasos automáticos en la mesa', () => {
  it('queues a revealed Carnevale identity without persisting the preview, and clears it on undo', () => {
    const game = useGameStore()
    const state = throughSetup(
      startScenario(newCampaign('carnevale-of-horrors', ['joe'], 'standard'), 42),
    )
    const placed = Object.values(state.placedAssets!).find((p) => p.code === '82017b')!
    const investigator = state.investigators[0]!.id
    state.pending = {
      investigator,
      question: {
        kind: 'chooseOne',
        prompt: 'test',
        choices: [
          {
            label: 'test',
            then: [{ type: 'ScenarioSpecific', key: 'carnevaleFlip', data: { placed: placed.id } }],
          },
        ],
      },
    }
    state.queue = []
    expect(
      game.importSession(
        JSON.stringify(session(state, { base: state, inputs: [], marks: [markOf(state)] }, null)),
      ),
    ).toBe(true)
    game.answer(0)
    expect(game.error).toBeNull()
    expect(game.cardEntries).toEqual([
      expect.objectContaining({ reason: 'reveal', code: '82017', from: 'masked' }),
    ])
    expect(accountStorage.getItem(SESSION_KEY)).not.toContain('cardEntries')
    const resolved = game.state
    game.acceptCardEntry()
    expect(game.cardEntries).toEqual([])
    expect(game.state).toBe(resolved)
    game.undo('step')
    game.answer(0)
    expect(game.cardEntries).not.toHaveLength(0)
    game.undo('step')
    expect(game.cardEntries).toEqual([])
  })
  it('durante la animación de movimiento no responde a la pregunta que aún se ve', () => {
    vi.useFakeTimers()
    try {
      vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) })
      vi.stubGlobal('document', {
        visibilityState: 'visible',
        // The transition never completes on its own: only the 400 ms fallback lands it.
        startViewTransition: () => ({ updateCallbackDone: new Promise(() => {}) }),
      })
      const game = useGameStore()
      const state = throughSetup(
        startScenario(newCampaign('the-midwinter-gala', ['joe'], 'standard'), 13),
      )
      const history = { base: state, inputs: [], marks: [markOf(state)] }
      expect(game.importSession(JSON.stringify(session(state, history, null)))).toBe(true)
      const start = game.state!.investigators[0]!.location
      game.answerLabel('action.move')
      // Moving may first ask for horror from the location: answer until the move lands.
      while (game.state!.investigators[0]!.location === start && inputs(game).length < 5) {
        const before = inputs(game).length
        game.answer(0)
        if (inputs(game).length === before) break
      }
      const shown = game.state
      const count = inputs(game).length
      expect(JSON.parse(game.exportSession()).state.investigators[0].location).not.toBe(start)
      expect(shown!.investigators[0]!.location).toBe(start)
      // An index chosen on the table that is still visible is not applied to the new question.
      game.answer(0)
      expect(inputs(game)).toHaveLength(count)
      vi.advanceTimersByTime(400)
      expect(game.state).not.toBe(shown)
      game.answer(0)
      expect(inputs(game)).toHaveLength(count + 1)
    } finally {
      vi.useRealTimers()
    }
  })
  it('terminar el turno muestra los pasos resueltos solos, sin guardarlos', () => {
    const game = useGameStore()
    const state = throughSetup(
      startScenario(newCampaign('the-midwinter-gala', ['joe'], 'standard'), 13),
    )
    const history = { base: state, inputs: [], marks: [markOf(state)] }
    expect(game.importSession(JSON.stringify(session(state, history, null)))).toBe(true)
    game.answerLabel('action.endTurn')
    expect(game.error).toBeNull()
    expect(game.autoSteps?.steps.some((s) => s.key === 'log.step.enemyBegins')).toBe(true)
    expect(accountStorage.getItem(SESSION_KEY)).not.toContain('autoSteps')
    game.acceptAutoSteps()
    expect(game.autoSteps).toBeNull()
  })
  it('con el visor desactivado no se abre el resumen de pasos automáticos', () => {
    const game = useGameStore()
    const state = throughSetup(
      startScenario(newCampaign('the-midwinter-gala', ['joe'], 'standard'), 13),
    )
    const history = { base: state, inputs: [], marks: [markOf(state)] }
    expect(game.importSession(JSON.stringify(session(state, history, null)))).toBe(true)
    showAutoSteps.value = false
    try {
      game.answerLabel('action.endTurn')
      expect(game.error).toBeNull()
      expect(game.autoSteps).toBeNull()
    } finally {
      showAutoSteps.value = true
    }
  })
})

describe('deshacer desde puntos de control (doc 100, O3)', () => {
  it('en una partida grabada larga, deshacer deja el mismo estado que rejugar desde el principio', () => {
    const recording = lodge as unknown as {
      campaign: Parameters<typeof startScenario>[0]
      seed: number
      inputs: PlayerInput[]
    }
    const base = startScenario(recording.campaign, recording.seed)
    const played = replay(base, withForcedOrder(base, recording.inputs))
    expect(recording.inputs.length).toBeGreaterThan(100)
    const game = useGameStore()
    expect(game.importSession(JSON.stringify(session(played.state, played.history, null)))).toBe(
      true,
    )
    const saved = () => JSON.parse(game.exportSession()) as ReturnType<typeof session>
    for (const kind of ['step', 'round', 'step', 'round'] as const) {
      game.undo(kind)
      expect(game.error).toBeNull()
      const data = saved()
      const rebuilt = replay(data.history!.base, data.history!.inputs)
      expect(canonical(data.state)).toBe(canonical(rebuilt.state))
      expect(data.history!.marks).toEqual(rebuilt.history.marks)
    }
  })
})

it.each(['search', 'leave'] as const)(
  'restores a saved expedition checkpoint and its %s decision',
  (decision) => {
    const campaign = newCampaign('edge-of-the-earth', ['joe'], 'standard')
    const started = startScenario(campaign, 44)
    const completed = dispatch(
      { ...started, pending: null, queue: [] },
      { type: 'InitializeExpedition' },
      { type: 'RecordExpeditionCamp', location: '08502', shelter: 0 },
      { type: 'EndScenario', told: true, outcome: { type: 'resolution', resolution: 1 } },
    )
    const atCheckpoint = finishScenario(campaign, completed)
    const game = useGameStore()
    expect(game.importSession(JSON.stringify(session(null, null, atCheckpoint)))).toBe(true)
    game.chooseDisappearance(decision)
    expect(game.storageIssue).toBeNull()
    const result = game.campaign
    setActivePinia(createPinia())
    const reloaded = useGameStore()
    expect(reloaded.campaign).toEqual(result)
    expect(reloaded.campaign?.log.values.edgeOfTheEarthDisappearanceDecision).toBe(decision)
    expect(reloaded.storageIssue).toBeNull()
  },
)

it('restores Restful Night visits and their recorded memorial after reloading', () => {
  const campaign = newCampaign('edge-of-the-earth', ['joe'], 'standard')
  const started = startScenario(campaign, 44)
  const completed = dispatch(
    { ...started, pending: null, queue: [] },
    { type: 'InitializeExpedition' },
    { type: 'SetExpeditionPartnerStatus', partner: '08718', status: 'eliminated' },
    { type: 'RecordExpeditionCamp', location: '08502', shelter: 0 },
    { type: 'EndScenario', told: true, outcome: { type: 'resolution', resolution: 1 } },
  )
  const night = resolveExpeditionAttack(
    resolveDisappearance(finishScenario(campaign, completed), 'leave'),
    'flee',
  )
  const store = useGameStore()
  expect(store.importSession(JSON.stringify(session(null, null, night)))).toBe(true)
  const id = campaign.investigators[0]!.id
  store.visitRestfulNight({ partner: '08718', target: { type: 'investigator', id } })
  expect(store.storageIssue).toBeNull()
  setActivePinia(createPinia())
  const reloaded = useGameStore()
  expect(restfulNight(reloaded.campaign!)?.remaining).toBe(3)
  expect(reloaded.campaign?.log.investigators[id]?.storyAssets).toContain('08730')
  expect(reloaded.storageIssue).toBeNull()
})
