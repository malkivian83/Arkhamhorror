import { expect, it } from 'vitest'
import { newCampaign, startScenario, LOST_ENCOUNTER_LOCATIONS } from '@lcg/cards'
import { skillTestValue, shroudOf, dispatch, registerTreachery } from '@lcg/engine'
import { throughSetup } from '@lcg/engine/testing'
import { tableView, tableStats } from './table'
import { gameView } from './game'

it('exposes only physical discard cards while an event source is still resolving', () => {
  const g = throughSetup(
    startScenario(newCampaign('night-of-the-zealot', ['yorick', 'rita'], 'standard'), 8),
  )
  const [a, b] = g.investigators
  a!.discard = ['01050', '01088']
  g.resolvingPlayerEvents = [
    { id: 'event-test', investigator: a!.id, code: '01088', provisional: true },
  ]
  expect(tableView(g, b!.id).investigators[0]!.discard).toEqual(['01050'])
  expect(g.investigators[0]!.discard).toEqual(['01050', '01088'])
})

it('keeps stored identities private while exposing face-up attachments and upgrade counters', () => {
  const g = throughSetup(
    startScenario(newCampaign('night-of-the-zealot', ['tommy', 'harvey'], 'standard'), 8),
  )
  const a = g.investigators[0]!.id,
    b = g.investigators[1]!.id
  g.assets = {
    ...g.assets,
    atlas: {
      id: 'atlas',
      code: '08067',
      owner: a,
      uses: 0,
      damage: 0,
      horror: 0,
      exhausted: false,
      storedCards: [{ code: '01090', owner: a }],
    },
    child: {
      id: 'child',
      code: '01031',
      owner: a,
      uses: 0,
      damage: 0,
      horror: 0,
      exhausted: false,
      attachedTo: 'atlas',
      upgrades: [{ code: '08074', owner: b, uses: 2 }],
    },
  }
  expect(tableView(g, a).assets.atlas!.storedCards).toEqual([{ code: '01090', owner: a }])
  expect(tableView(g, b).assets.atlas!.storedCards).toEqual([{ code: '', owner: a }])
  expect(tableView(g, undefined).assets.atlas!.storedCards).toEqual([{ code: '', owner: a }])
  expect(tableView(g, b).assets.child).toMatchObject({
    attachedTo: 'atlas',
    upgrades: [{ code: '08074', owner: b, uses: 2 }],
  })
  expect(g.assets.atlas!.storedCards![0]!.code).toBe('01090')
})

it('keeps the Market deck hidden even from its controller while sharing revealed names', () => {
  const g = throughSetup(
    startScenario(newCampaign('night-of-the-zealot', ['tommy'], 'standard'), 8),
  )
  const owner = g.investigators[0]!.id
  g.assets.market = {
    id: 'market',
    code: '09077',
    owner,
    uses: 0,
    damage: 0,
    horror: 0,
    exhausted: false,
    storedCards: [{ code: '01090', owner }],
  }
  g.log.push({ round: g.round, key: 'log.archiveReveal', params: { card: 'Test revealed card' } })
  expect(tableView(g, owner).assets.market!.storedCards).toEqual([{ code: '', owner }])
  expect(tableView(g, undefined).log.at(-1)?.params?.card).toBe('Test revealed card')
  expect(g.assets.market.storedCards![0]!.code).toBe('01090')
  registerTreachery({ code: 'blank-market', blanksAssetTrait: 'Illicit', revelation: () => [] })
  g.treacheries.blank = {
    id: 'blank',
    kind: 'treachery',
    code: 'blank-market',
    name: 'Blank',
    keywords: [],
    placement: { type: 'threatArea', investigator: owner },
  }
  expect(tableView(g, owner).assets.market!.storedCards).toEqual([{ code: '', owner }])
})

it('hides Carnevale identities and private looks while exposing the global boss', () => {
  let g = throughSetup(
    startScenario(newCampaign('carnevale-of-horrors', ['joe', 'daniela'], 'standard'), 42),
  )
  const [a, b] = g.investigators
  const hidden = Object.values(g.placedAssets!).filter((p) => p.faceDown)
  const spectator = tableView(g, undefined)
  for (const p of hidden)
    expect(spectator.placedAssets?.[p.id]).toMatchObject({ code: '82017b', name: '' })
  g = dispatch(
    { ...g, pending: null, queue: [] },
    {
      type: 'ScenarioSpecific',
      key: 'carnevaleLook',
      data: { placed: hidden[0]!.id, investigator: a!.id },
    },
  )
  expect(tableView(g, a!.id).pending?.question.choices.length).toBe(1)
  expect(tableView(g, b!.id).pending?.question.choices).toEqual([])
  g = dispatch(
    { ...g, pending: null, queue: [] },
    { type: 'ScenarioSpecific', key: 'carnevaleBoss', data: {} },
  )
  const boss = Object.values(tableView(g, undefined).enemies).find((e) => e.code === '82027')!
  expect(boss).toMatchObject({ global: true, location: '', cannotBeEvaded: true })
})

it('projects a discarded encounter location with its public location data while keeping the deck anonymous', () => {
  const campaign = { ...newCampaign('the-dunwich-legacy', ['joe'], 'standard'), scenarioIndex: 7 }
  const g = startScenario(campaign, 440)
  g.encounterDiscard = [LOST_ENCOUNTER_LOCATIONS[0]!]
  const view = tableView(g, g.investigators[0]!.id)
  expect(view.encounterDiscard[0]).toMatchObject({
    kind: 'location',
    code: '02324',
    shroud: 1,
    clueValue: 1,
    cluesPerInvestigator: false,
  })
  expect(view.encounterDeck.every((c) => c.code === '' && c.name === '')).toBe(true)
})

it('projects the normal board without hidden cards, future stages, RNG or deferred effects', () => {
  const g = startScenario(newCampaign('brethren-of-ash', ['joe', 'daniela'], 'standard'), 777)
  const [a, b] = g.investigators
  a!.hand = ['own-hand']
  a!.deck = ['secret-own-deck']
  b!.hand = ['secret-other-hand']
  b!.deck = ['secret-other-deck']
  a!.setAsideOpening = ['secret-mulligan']
  g.scenarioDecks = { guests: ['secret-guests'] }
  g.scenarioMeta = { secretFaction: 'secret-faction', cleanedUpTheBlood: 1 }
  g.queue = [{ type: 'Log', key: 'secret-queue' }]
  g.setAside = [{ kind: 'treachery', code: 'secret-aside', name: 'Secret', keywords: [] }]
  g.encounterDeck = g.setAside
  const location = Object.values(g.locations)[0]!
  location.beneath = g.setAside
  g.agendas.push({ code: 'secret-agenda', name: 'secret-agenda', doomThreshold: 99 })
  g.acts.push({
    code: 'secret-act',
    name: 'secret-act',
    clueThreshold: 99,
    cluesPerInvestigator: false,
    advanceTiming: 'objective',
  })
  g.placedAssets = {
    hidden: {
      id: 'hidden',
      code: 'secret-placed',
      name: 'secret-placed',
      faceDown: true,
      placement: { type: 'location', location: location.id },
      exhausted: false,
      damage: 0,
      horror: 0,
    },
  }
  g.log.push({ key: 'log.draw', params: { card: 'secret-draw' }, round: 1 })
  g.log.push({ key: 'log.round', params: { round: 1, hidden: 'secret-log-parameter' }, round: 1 })
  Object.assign(g, { futurePrivateField: 'secret-new-engine-field' })
  g.pending = {
    investigator: a!.id,
    question: {
      kind: 'chooseOne',
      prompt: 'prompt.chooseAction',
      choices: [
        {
          label: 'action.move',
          target: { type: 'location', id: location.id },
          display: { kind: 'basic', action: 'move', actions: 1 },
          then: g.queue,
        },
      ],
    },
  }
  const original = JSON.stringify(g)
  const view = gameView(
    {
      id: 'room',
      owner: 'host',
      members: ['host', 'friend'],
      revision: 1,
      game: g,
      decks: {
        host: { investigator: a!.id, cards: [] },
        friend: { investigator: b!.id, cards: [] },
      },
    },
    'host',
  )
  expect(JSON.stringify(view)).not.toContain('secret-')
  expect(JSON.stringify(view)).not.toContain('"then"')
  expect(view.table!.rng).toBe(0)
  expect(view.table!.investigators[0]!.hand).toEqual(['own-hand'])
  expect(view.table!.investigators[1]!.hand).toEqual([])
  expect(view.investigators[1]!.handCount).toBe(1)
  expect(view.table!.investigators[0]!.deck).toEqual([''])
  expect(view.table!.locations[location.id]!.connections).toEqual(location.connections)
  expect(view.table!.pending!.question.choices[0]).toMatchObject({
    target: { type: 'location', id: location.id },
    display: { action: 'move' },
  })
  expect(view.table!.scenarioMeta).toEqual({ cleanedUpTheBlood: 1 })
  const other = tableView(g, b!.id)
  expect(other.pending!.question.choices).toEqual([])
  expect(other.pending!.question.story).toBeUndefined()
  expect(JSON.stringify(other)).not.toContain('own-hand')
  expect(JSON.stringify(g)).toBe(original)
})

it('retains mulligan/story presentation and asset targets without sending engine messages', () => {
  const g = startScenario(newCampaign('brethren-of-ash', ['joe'], 'standard'), 9)
  const mine = g.investigators[0]!.id
  g.assets.a = {
    id: 'a',
    code: '01030',
    owner: mine,
    exhausted: false,
    damage: 0,
    horror: 0,
    uses: 1,
  }
  g.pending = {
    investigator: mine,
    question: {
      kind: 'chooseOne',
      mulligan: true,
      prompt: 'prompt.commitCards',
      story: { title: 'title', body: 'body', effects: [{ key: 'public-effect' }] },
      choices: [
        {
          label: 'ability',
          then: [
            {
              type: 'UseAbility',
              investigator: mine,
              key: 'a:ability',
              actions: 0,
              provokes: false,
              then: [],
            },
          ],
        },
      ],
    },
  }
  const q = tableView(g, mine).pending!.question
  expect(q.mulligan).toBe(true)
  expect(q.story?.effects).toEqual([{ key: 'public-effect', params: undefined }])
  expect(q.choices[0]).toMatchObject({
    target: { type: 'asset', id: 'a' },
    display: { kind: 'ability' },
  })
  expect(q.choices[0]).not.toHaveProperty('then')
})

it('keeps test information public but strips nested outcomes and computes display values on the server', () => {
  const g = startScenario(newCampaign('brethren-of-ash', ['joe'], 'standard'), 9)
  g.skillTest = {
    investigator: g.investigators[0]!.id,
    skill: 'intellect',
    difficulty: 3,
    kind: {
      type: 'effect',
      source: 'Public card',
      onSuccess: [{ type: 'Log', key: 'secret-success' }],
      onFail: [],
      onFailEach: [],
    },
    baseModifier: 2,
    committed: [],
    tokens: [-1],
    tokenModifier: -1,
    autoFail: false,
    tokenOnFail: [{ type: 'Log', key: 'secret-fail' }],
    tokenOnFailBy: [],
    modifiedSkill: null,
    succeeded: null,
    afterEnd: [{ type: 'Log', key: 'secret-after' }],
  }
  expect(JSON.stringify(tableView(g, g.investigators[0]!.id))).not.toContain('secret-')
  const stats = tableStats(g)
  expect(stats.agendaCount).toBe(g.agendas.length)
  expect(stats.actCount).toBe(g.acts.length)
  expect(stats.value).toEqual(skillTestValue(g))
  for (const l of Object.values(g.locations).filter((l) => l.revealed))
    expect(stats.shroud[l.id]).toBe(shroudOf(g, l.id))
  expect(stats.bag).toHaveLength(g.chaosBag.length)
  expect(JSON.stringify(stats)).not.toContain('onFail')
})

it('keeps hidden treacheries secret from other players, including the encounter log', () => {
  const g = startScenario(newCampaign('brethren-of-ash', ['joe', 'daniela'], 'standard'), 778)
  const [a, b] = g.investigators
  g.treacheries = {
    whispers: {
      kind: 'treachery',
      id: 'whispers',
      code: '03084b',
      name: 'Whispers in Your Head (Dread)',
      keywords: ['peril', 'hidden'],
      placement: { type: 'threatArea', investigator: a!.id },
      hidden: true,
    },
  }
  g.log = [
    {
      key: 'log.encounter',
      round: 1,
      params: { name: a!.name, card: 'Whispers in Your Head (Dread)', code: '03084b', hidden: 1 },
    },
  ]
  const location = Object.values(g.locations)[0]!
  location.horror = 1
  location.doom = 2
  location.unrevealedName = 'Lobby Doorway'
  location.revealed = false
  const own = tableView(g, a!.id)
  expect(own.treacheries.whispers).toMatchObject({ code: '03084b', hidden: true })
  expect(own.log[0]!.params).toMatchObject({ card: 'Whispers in Your Head (Dread)' })
  const other = tableView(g, b!.id)
  expect(other.treacheries.whispers).toMatchObject({ code: '', name: '', hidden: true })
  expect(JSON.stringify(other)).not.toContain('Dread')
  const lobby = {
    id: 'room',
    owner: 'host',
    members: ['host', 'friend'],
    revision: 1,
    game: g,
    decks: {
      host: { investigator: a!.id, cards: [] },
      friend: { investigator: b!.id, cards: [] },
    },
  }
  const listed = (user: string) => gameView(lobby, user).cards.map((card) => card.id)
  expect(listed('host')).toContain('whispers')
  expect(listed('friend')).not.toContain('whispers')
  expect(other.locations[location.id]).toMatchObject({
    name: 'Lobby Doorway',
    horror: 1,
    doom: 2,
  })
})

it('exposes the exact expedition companion printing only to the investigator choosing it', () => {
  const g = startScenario(newCampaign('edge-of-the-earth', ['joe', 'daniela'], 'standard'), 44)
  const [decider, other] = g.investigators
  const choosing = dispatch(
    { ...g, pending: null, queue: [] },
    { type: 'InitializeExpedition' },
    { type: 'SetExpeditionPartnerStatus', partner: '08720', status: 'resolute' },
    { type: 'ChooseExpeditionPartner', investigator: decider!.id },
  )
  const choices = tableView(choosing, decider!.id).pending!.question.choices
  expect(choices.find(({ previewCard }) => previewCard === '08593')).toMatchObject({
    label: 'choice.card',
  })
  expect(choices.at(-1)).not.toHaveProperty('previewCard')
  expect(choices.every((choice) => !('then' in choice))).toBe(true)
  expect(tableView(choosing, other!.id).pending?.question.choices).toEqual([])
})

it('exposes the public events beneath Sefina without exposing her private hand', () => {
  const g = throughSetup(
    startScenario(newCampaign('night-of-the-zealot', ['sefina', 'harvey'], 'standard'), 8),
  )
  const [a, b] = g.investigators
  a!.beneath = ['01088', '01050']
  a!.hand = ['03012', '01087']
  const table = tableView(g, b!.id)
  expect(table.investigators[0]!.beneath).toEqual(['01088', '01050'])
  expect(table.investigators[0]!.hand).toEqual([])
})

it('shows everyone the bounties, evidence and tarot card on the table', () => {
  const g = throughSetup(
    startScenario(newCampaign('night-of-the-zealot', ['tony', 'darrell'], 'standard'), 8),
  )
  const [a, b] = g.investigators
  const s = dispatch(
    { ...g, pending: null, queue: [] },
    {
      type: 'SpawnEnemy',
      card: {
        kind: 'enemy',
        code: 'test-ghoul',
        name: 'Ghoul',
        fight: 2,
        health: 2,
        evade: 2,
        damage: 1,
        horror: 1,
        keywords: [],
      },
      location: a!.location!,
      engageWith: null,
    },
  )
  const enemy = Object.values(s.enemies).find((e) => e.code === 'test-ghoul')!
  const shown = tableView(
    {
      ...s,
      enemies: { [enemy.id]: { ...enemy, bounties: 2, evidence: 1 } },
      assets: {
        tarot: {
          id: 'tarot',
          code: '54014',
          owner: a!.id,
          damage: 0,
          horror: 0,
          exhausted: false,
          uses: 0,
          abilityState: { tarot: 'death', reversed: true, turnTaken: true },
        },
      },
    },
    b!.id,
  )
  expect(shown.enemies[enemy.id]).toMatchObject({ bounties: 2, evidence: 1 })
  expect(shown.assets.tarot?.abilityState).toEqual({ tarot: 'death', reversed: true })
})

it('El Valle de la Cicuta: publica las marcas y cuántas cartas hay, no cuáles', () => {
  const base = startScenario(newCampaign('night-of-the-zealot', ['joe'], 'standard'), 8)
  const g = {
    ...base,
    scenarioId: 'hemlock-vale-fate-of-the-vale',
    scenarioMeta: {
      abyss: 'e:10671;p:x:01088;i:x',
      'beneath:10706b': '10694b;10716',
      'trap:10627': 1,
      hemlockVale_gas: 1,
      'self:x': 'secreto',
    },
  }
  expect(tableView(g, undefined).scenarioMeta).toEqual({
    abyss: '?;?;?',
    'beneath:10706b': '?;?',
    'trap:10627': 1,
    hemlockVale_gas: 1,
  })
})
