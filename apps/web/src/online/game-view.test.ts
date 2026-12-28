import { createSSRApp, ref } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import { messages } from '@lcg/i18n'
import { newCampaign, startScenario } from '@lcg/cards'
import type { OnlineGame } from '@lcg/shared'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const mock = vi.hoisted(() => ({ state: null as OnlineGame | null }))
vi.mock('./game', () => ({
  gameClient: () => ({
    state: ref(mock.state),
    busy: ref(false),
    error: ref(''),
    retry: ref(null),
    refresh: vi.fn(),
    choose: vi.fn(),
    progress: vi.fn(),
    resend: vi.fn(),
    reset: vi.fn(),
  }),
}))
import OnlineGameView from '../components/OnlineGame.vue'
import PlayerArea from '../components/PlayerArea.vue'
import { onlineTable } from './table'
import { gameClient } from './game'
import { tableControllerKey } from '../game/tableController'

beforeEach(() => {
  vi.stubGlobal('window', {
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    innerWidth: 1400,
    innerHeight: 900,
  })
  vi.stubGlobal('document', { addEventListener: vi.fn(), removeEventListener: vi.fn() })
})
afterEach(() => vi.unstubAllGlobals())
function fixture() {
  const table = startScenario(newCampaign('brethren-of-ash', ['joe', 'daniela'], 'standard'), 1)
  const mine = table.investigators[0]!.id
  table.investigators[0]!.hand = ['01030']
  table.investigators[1]!.hand = []
  table.pending = {
    investigator: mine,
    question: {
      kind: 'chooseOne',
      prompt: 'prompt.chooseAction',
      choices: [{ label: 'action.resource', then: [] }],
    },
  }
  mock.state = {
    revision: 1,
    table,
    ownInvestigator: mine,
    scenarioId: table.scenarioId,
    difficulty: table.difficulty,
    round: 1,
    phase: 'investigation',
    doom: 0,
    finished: false,
    test: null,
    cards: [],
    investigators: table.investigators.map((i) => ({
      id: i.id,
      name: i.name,
      damage: 0,
      horror: 0,
      resources: 5,
      clues: 0,
      actionsRemaining: 3,
      location: i.location,
      eliminated: false,
      handCount: 5,
      deckCount: 25,
    })),
    pending: { id: '1', investigator: mine, choices: [{ label: 'action.resource' }] },
  }
  return table
}
async function render() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: OnlineGameView }],
  })
  await router.push('/')
  return renderToString(
    createSSRApp(OnlineGameView, { room: 'table' })
      .use(router)
      .use(createI18n({ legacy: false, locale: 'es', messages })),
  )
}
it('renders the actual local table components and only the owning player decision controls', async () => {
  const table = fixture()
  const html = await render()
  for (const marker of ['class="table"', 'scenario-row', 'board', 'player-desk', 'side'])
    expect(html).toContain(marker)
  expect(html).toContain(messages.es.action.resource)
  expect(html).not.toContain('class="undo"')
  table.pending!.question.choices = []
  table.pending!.question.prompt = 'game.waitingFor'
  table.pending!.question.promptParams = { name: 'Daniela' }
  const waiting = await render()
  expect(waiting).toContain('Daniela')
  expect(waiting).not.toContain('class="overlay"')
})
it('shows card backs and a count, with no hand inspection control, for another player', async () => {
  const state = fixture()
  const app = createSSRApp(PlayerArea, {
    state,
    investigator: state.investigators[1],
    deciding: false,
    privateHand: true,
    handCount: 5,
  })
    .provide(tableControllerKey, onlineTable(gameClient('room')))
    .use(createI18n({ legacy: false, locale: 'es', messages }))
  const html = await renderToString(app)
  expect(html.match(/class="private-card"/g)).toHaveLength(5)
  expect(html).not.toContain('class="view-hand"')
})

it('shows a stored-card count but disables inspection in another player’s area', async () => {
  const state = fixture(),
    owner = state.investigators[1]!.id
  state.assets = {
    ...state.assets,
    atlas: {
      id: 'atlas',
      code: '08067',
      owner,
      damage: 0,
      horror: 0,
      uses: 0,
      exhausted: false,
      storedCards: [{ code: '01090', owner }],
    },
  }
  const app = createSSRApp(PlayerArea, {
    state,
    investigator: state.investigators[1],
    deciding: false,
    privateHand: true,
  })
    .provide(tableControllerKey, onlineTable(gameClient('room')))
    .use(createI18n({ legacy: false, locale: 'es', messages }))
  const html = await renderToString(app)
  expect(html).toContain('stored-cards')
  expect(html).toMatch(/<button[^>]*disabled[^>]*>[^<]*Cartas guardadas/)
})
it('shows which slot the attached pocket actually provides', async () => {
  const state = fixture(),
    owner = state.investigators[0]!.id
  const asset = (code: string) => ({
    id: code,
    code,
    owner,
    damage: 0,
    horror: 0,
    uses: 0,
    exhausted: false,
  })
  state.assets = {
    '01094': { ...asset('01094'), upgrades: [{ code: '09065', owner }] },
    '01087': asset('01087'),
    '01030': asset('01030'),
    '03031': asset('03031'),
  }
  const app = createSSRApp(PlayerArea, {
    state,
    investigator: state.investigators[0],
    deciding: false,
  })
    .provide(tableControllerKey, onlineTable(gameClient('room')))
    .use(createI18n({ legacy: false, locale: 'es', messages }))
  expect(await renderToString(app)).toContain('aporta un espacio de Mano para')
})
it('shows shared intermission instead of local campaign navigation and removes it for the next scenario', async () => {
  const table = fixture()
  table.pending = null
  table.outcome = { type: 'resolution', resolution: 1 }
  mock.state!.finished = true
  mock.state!.canFinish = true
  let html = await render()
  expect(html).toContain(messages.es.online.campaignPlay.finish)
  expect(html).not.toContain('class="story end"')
  mock.state!.campaign = {
    canManage: true,
    nextScenario: 'smoke-and-mirrors',
    canContinue: true,
    ready: false,
    allReady: false,
    transfers: [],
    lost: false,
    awaitingReplacement: false,
    replacement: null,
    members: [],
    own: { deck: [], removable: [], options: [] },
  }
  html = await render()
  expect(html).toContain(messages.es.online.campaignPlay.title)
  fixture()
  expect(await render()).not.toContain('class="intermission"')
})

it('shows the public banked-event zone apart from a private hand', async () => {
  const state = fixture()
  state.investigators[1]!.beneath = ['01088', '01050']
  const app = createSSRApp(PlayerArea, {
    state,
    investigator: state.investigators[1],
    deciding: false,
    privateHand: true,
    handCount: 2,
  })
    .provide(tableControllerKey, onlineTable(gameClient('room')))
    .use(createI18n({ legacy: false, locale: 'es', messages }))
  const html = await renderToString(app)
  expect(html).toContain('fuera del juego')
  expect(html).toContain('(2)')
  expect(html).not.toContain('class="view-hand"')
})

it('renders the physical discard top without showing an event still resolving', async () => {
  const state = fixture(),
    investigator = state.investigators[1]!
  investigator.discard = ['01050', '01088']
  state.resolvingPlayerEvents = [
    { id: 'event-test', investigator: investigator.id, code: '01088', provisional: true },
  ]
  const app = createSSRApp(PlayerArea, {
    state,
    investigator,
    deciding: false,
    privateHand: true,
    handCount: 0,
  })
    .provide(tableControllerKey, onlineTable(gameClient('room')))
    .use(createI18n({ legacy: false, locale: 'es', messages }))
  const html = await renderToString(app)
  expect(html).toContain('/01050.')
  expect(html).not.toContain('/01088.')
})

it('offers to leave, come back, or play for a player according to who looks at the lobby', async () => {
  const table = fixture()
  const [mine, other] = table.investigators.map((i) => i.id) as [string, string]
  const room = messages.es.online.room
  const seat = (user: string, investigator: string) => ({ user, investigator })
  mock.state!.room = {
    owner: true,
    members: [{ ...seat('host', mine), self: true }, seat('friend', other)],
  }
  expect(await render()).toContain(room.playFor.split('{')[0])
  // While the owner plays the absent investigator, that member gets no further options.
  mock.state!.ownInvestigator = other
  mock.state!.room.members[1]!.absent = true
  expect(await render()).not.toContain(room.playFor.split('{')[0])
  mock.state!.room = {
    owner: false,
    members: [seat('host', mine), { ...seat('friend', other), self: true }],
  }
  expect(await render()).toContain(room.leaveGame)
  mock.state!.room.members[1]!.absent = true
  const away = await render()
  expect(away).toContain(room.comeBack)
  expect(away).not.toContain(room.leaveGame)
})
