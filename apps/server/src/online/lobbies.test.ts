import { describe, expect, it, vi } from 'vitest'
import Fastify from 'fastify'
import type { Database } from '../accounts/database'
import { ApiError } from '../accounts/security'
import { LobbyService, onlineLobbies, type Lobby } from './lobbies'
import { randomUUID } from 'node:crypto'
import { starterDeck, starterInvestigator } from '@lcg/cards'
import type { OnlineProgressAction } from '@lcg/shared'
import { dispatch } from '@lcg/engine'
import { newTestGame, throughSetup } from '@lcg/engine/testing'

const deck = (key: 'joe' | 'daniela' | 'marie' | 'marie2025') => ({
  investigator: starterInvestigator(key).id,
  cards: starterDeck(key),
})

// Transactional adapter for service tests. Real MySQL locking is tested separately.
function memory() {
  const data = new Map<string, string>()
  /** Accounts already removed; the owner column references `users`, as in migration 004. */
  const deleted = new Set<string>()
  let tail = Promise.resolve()
  const db = {
    rows: async (sql: string, args: string[]) => {
      const lobbies = [...data.values()].map((payload) => JSON.parse(payload) as Lobby)
      if (sql.includes('FROM users'))
        return args.filter((id) => !deleted.has(id)).map((id) => ({ id }))
      if (sql.includes('COUNT(*)'))
        return [{ count: lobbies.filter((l) => l.owner === args[0]).length }]
      if (sql.includes('JSON_CONTAINS')) {
        const mine = lobbies.filter((l) => l.owner === args[0] || l.members.includes(args[1]!))
        if (!sql.includes('ORDER BY updated_at')) return mine
        return mine.map((l) => ({
          id: l.id,
          owner_id: l.owner,
          campaign: l.campaignId ?? null,
          scenario: l.game?.scenarioId ?? null,
          members: JSON.stringify(l.members),
          absent: l.absent ? JSON.stringify(l.absent) : null,
          updated: 1000,
        }))
      }
      return data.has(args[0]!) ? [{ payload: data.get(args[0]!) }] : []
    },
    exec: async (sql: string, args: string[]) => {
      if (sql.startsWith('INSERT')) data.set(args[0]!, args[2]!)
      else if (sql.includes('updated_at')) return
      else if (sql.startsWith('DELETE')) data.delete(args[0]!)
      else {
        if (deleted.has(args[1]!)) throw new Error('foreign key: owner_id')
        data.set(args.at(-1)!, args[0]!)
      }
    },
    transaction: async <T>(run: (tx: Database) => Promise<T>) => {
      const previous = tail
      let release!: () => void
      tail = new Promise<void>((resolve) => {
        release = resolve
      })
      await previous
      const backup = new Map(data)
      try {
        return await run(db as unknown as Database)
      } catch (error) {
        data.clear()
        for (const [key, value] of backup) data.set(key, value)
        throw error
      } finally {
        release()
      }
    },
  }
  return { db: db as unknown as Database, data, deleted }
}

describe('private online lobbies', () => {
  it.each(['night-of-the-zealot', 'the-path-to-carcosa'])(
    'starts %s with the selected encounter variant and restores it from storage',
    async (campaignId) => {
      const { db, data } = memory()
      const service = new LobbyService(db)
      let lobby = await service.create('host')
      lobby = await service.configure(
        lobby.id,
        'host',
        lobby.revision,
        campaignId,
        'standard',
        'chapter-two',
      )
      lobby = await service.select(lobby.id, 'host', lobby.revision, deck('joe'))
      lobby = await service.ready(lobby.id, 'host', lobby.revision, true)
      lobby = await service.start(lobby.id, 'host', lobby.revision)
      expect((await new LobbyService(db).get(lobby.id, 'host')).encounterSetVariant).toBe(
        'chapter-two',
      )
      const stored = JSON.parse(data.get(lobby.id)!) as Lobby
      expect(stored.campaign?.encounterSetVariant).toBe('chapter-two')
      expect(stored.game?.encounterDeck.some((c) => c.code === '12123')).toBe(true)
      expect(stored.game?.encounterDeck.some((c) => c.code === '01159')).toBe(false)
    },
  )
  it('plays Call of the Plaguebearer from setup to the first turn', async () => {
    // La calavera depende del Lugar: la mesa debe poder verse antes de colocar a nadie.
    const { db } = memory()
    const service = new LobbyService(db)
    let lobby = await service.create('host')
    lobby = await service.configure(
      lobby.id,
      'host',
      lobby.revision,
      'call-of-the-plaguebearer',
      'standard',
    )
    lobby = await service.select(lobby.id, 'host', lobby.revision, deck('joe'))
    lobby = await service.ready(lobby.id, 'host', lobby.revision, true)
    lobby = await service.start(lobby.id, 'host', lobby.revision)
    let view = await service.game(lobby.id, 'host')
    expect(view.table!.investigators[0]!.location).toBeNull()
    for (let n = 0; n < 40 && view.pending?.prompt !== 'prompt.chooseAction'; n++)
      view = await service.decide(lobby.id, 'host', {
        commandId: randomUUID(),
        revision: view.revision,
        questionId: view.pending!.id,
        choice: 0,
      })
    expect(view.pending?.prompt).toBe('prompt.chooseAction')
    expect(view.table!.investigators[0]!.location).not.toBeNull()
  })
  it('persists Chapter Two encounters authoritatively and resets readiness when changed', async () => {
    const { db, data } = memory()
    const service = new LobbyService(db)
    let lobby = await service.create('host')
    lobby = await service.configure(
      lobby.id,
      'host',
      lobby.revision,
      'the-dunwich-legacy',
      'standard',
      'chapter-two',
    )
    expect(lobby.encounterSetVariant).toBe('chapter-two')
    lobby = await service.select(lobby.id, 'host', lobby.revision, deck('joe'))
    lobby = await service.ready(lobby.id, 'host', lobby.revision, true)
    lobby = await service.configure(
      lobby.id,
      'host',
      lobby.revision,
      'the-dunwich-legacy',
      'standard',
      'original',
    )
    expect(lobby.encounterSetVariant).toBeUndefined()
    expect(lobby.seats[0]!.ready).toBe(false)
    await expect(
      service.configure(
        lobby.id,
        'host',
        lobby.revision,
        'brethren-of-ash',
        'standard',
        'chapter-two',
      ),
    ).rejects.toMatchObject({ code: 'invalid_campaign' })
    lobby = await service.configure(
      lobby.id,
      'host',
      lobby.revision,
      'the-dunwich-legacy',
      'standard',
      'chapter-two',
    )
    lobby = await service.ready(lobby.id, 'host', lobby.revision, true)
    await service.start(lobby.id, 'host', lobby.revision)
    const persisted = JSON.parse(data.get(lobby.id)!) as Lobby
    expect(persisted.campaign?.encounterSetVariant).toBe('chapter-two')
    expect(persisted.game?.scenarioMeta?.chapterTwoEncounters).toBe(1)
    expect(persisted.game?.encounterDeck.filter((c) => c.code === '12124')).toHaveLength(3)
    expect(persisted.game?.encounterDeck.some((c) => c.code === '01166')).toBe(false)
    await expect(
      service.configure(
        lobby.id,
        'host',
        persisted.revision,
        'the-dunwich-legacy',
        'standard',
        'original',
      ),
    ).rejects.toMatchObject({ code: 'already_started' })
  })
  it('starts a solo table only after selecting a deck and confirming readiness', async () => {
    const service = new LobbyService(memory().db)
    let lobby = await service.create('host')
    await expect(service.start(lobby.id, 'host', lobby.revision)).rejects.toMatchObject({
      code: 'not_ready',
    })
    lobby = await service.select(lobby.id, 'host', lobby.revision, deck('joe'))
    await expect(service.start(lobby.id, 'host', lobby.revision)).rejects.toMatchObject({
      code: 'not_ready',
    })
    lobby = await service.ready(lobby.id, 'host', lobby.revision, true)
    const started = await service.start(lobby.id, 'host', lobby.revision)
    expect(started.status).toBe('active')
    expect(started.game?.investigatorCount).toBe(1)
    const view = await service.game(lobby.id, 'host')
    expect(view.investigators).toHaveLength(1)
    expect(view.pending?.choices.length).toBeGreaterThan(0)
    // A poll at the current revision gets no view (D7); an older one gets the table.
    expect(await service.game(lobby.id, 'host', view.revision)).toEqual({
      unchanged: true,
      revision: view.revision,
    })
    expect(await service.game(lobby.id, 'host', view.revision - 1)).toMatchObject({
      revision: view.revision,
    })
  })
  async function active(campaignId?: string) {
    const { db, data } = memory(),
      service = new LobbyService(db)
    let lobby = await service.create('host')
    const invite = await service.invite(lobby.id, 'host')
    lobby = await service.join(lobby.id, 'friend', invite.token)
    if (campaignId)
      lobby = await service.configure(lobby.id, 'host', lobby.revision, campaignId, 'standard')
    lobby = await service.select(lobby.id, 'host', lobby.revision, deck('joe'))
    // Two versions of one investigator share a title and cannot play together (RR).
    lobby = await service.select(lobby.id, 'host', lobby.revision, deck('marie'))
    await expect(
      service.select(lobby.id, 'friend', lobby.revision, deck('marie2025')),
    ).rejects.toMatchObject({ code: 'investigator_taken' })
    lobby = await service.select(lobby.id, 'host', lobby.revision, deck('joe'))
    lobby = await service.select(lobby.id, 'friend', lobby.revision, deck('daniela'))
    lobby = await service.ready(lobby.id, 'host', lobby.revision, true)
    lobby = await service.ready(lobby.id, 'friend', lobby.revision, true)
    await service.start(lobby.id, 'host', lobby.revision)
    return { service, db, data, id: lobby.id }
  }
  const progressCommand = (revision: number, action: OnlineProgressAction) => ({
    ...action,
    revision,
    commandId: randomUUID(),
  })
  it('persists a declined Memorial and distinguishes its retry from granting the card', async () => {
    const { service, db, data, id } = await active('edge-of-the-earth')
    const lobby = JSON.parse(data.get(id)!) as Lobby
    lobby.game = dispatch(
      { ...lobby.game!, pending: null, queue: [] },
      { type: 'InitializeExpedition' },
    )
    lobby.game.outcome = { type: 'resolution', resolution: 1 }
    lobby.campaign!.log = lobby.game.campaignLog!
    lobby.campaign!.scenarioIndex = 5
    lobby.campaign!.log.expedition!.partners['08714']!.status = 'eliminated'
    lobby.intermission = true
    data.set(id, JSON.stringify(lobby))
    const decline = progressCommand(lobby.revision, {
      action: 'nightVisit',
      choice: { partner: '08714', decline: true },
    })
    await expect(service.progress(id, 'friend', decline)).rejects.toMatchObject({
      code: 'not_owner',
    })
    const result = await service.progress(id, 'host', decline)
    expect(result.campaign?.restfulNight?.remaining).toBe(2)
    expect(await new LobbyService(db).progress(id, 'host', decline)).toEqual(result)
    await expect(
      service.progress(id, 'host', {
        ...decline,
        action: 'nightVisit',
        choice: {
          partner: '08714',
          decline: false,
        },
      }),
    ).rejects.toMatchObject({ code: 'command_conflict' })
    const saved = JSON.parse(data.get(id)!) as Lobby
    expect(saved.campaign!.log.investigators[deck('joe').investigator]!.storyAssets).not.toContain(
      '08733',
    )
  })
  it('persists automatic summaries once per command and delivers each member their own summary after polling or restart', async () => {
    const { service, db, data, id } = await active()
    const stored = JSON.parse(data.get(id)!) as Lobby
    stored.game = throughSetup(newTestGame({ players: [deck('joe').investigator] }))
    const choice = stored.game.pending!.question.choices.findIndex(
      (c) => c.label === 'action.endTurn',
    )
    expect(choice).toBeGreaterThanOrEqual(0)
    stored.autoSteps = Array.from({ length: 32 }, (_, n) => ({
      revision: n - 32,
      reviews: { host: { steps: [] } },
    }))
    stored.cardEntries = Array.from({ length: 32 }, (_, n) => ({
      revision: n - 32,
      cards: { host: [] },
    }))
    data.set(id, JSON.stringify(stored))
    const command = {
      commandId: randomUUID(),
      revision: stored.revision,
      questionId: String(stored.revision),
      choice,
    }
    const result = await service.decide(id, 'host', command)
    expect(result.autoSteps?.at(-1)?.revision).toBe(stored.revision + 1)
    expect(result.cardEntries?.at(-1)?.cards.some((card) => card.code === 'test-ghoul')).toBe(true)
    expect((JSON.parse(data.get(id)!) as Lobby).cardEntries).toHaveLength(32)
    expect(
      result.autoSteps?.at(-1)?.review.steps.some((s) => s.key === 'log.step.huntersMove'),
    ).toBe(true)
    expect((JSON.parse(data.get(id)!) as Lobby).autoSteps).toHaveLength(32)
    expect(await new LobbyService(db).decide(id, 'host', command)).toEqual(result)
    expect((JSON.parse(data.get(id)!) as Lobby).cardEntries).toHaveLength(32)
    expect((JSON.parse(data.get(id)!) as Lobby).autoSteps).toHaveLength(32)
    const friend = await new LobbyService(db).game(id, 'friend')
    expect(friend.autoSteps).toHaveLength(1)
    expect(friend.cardEntries).toHaveLength(1)
    expect(friend.autoSteps![0]!.review.next?.prompt).toBe('game.waitingFor')
    expect(JSON.stringify(friend.autoSteps)).not.toContain('"then"')
  })
  async function ended() {
    const fixture = await active()
    const lobby = JSON.parse(fixture.data.get(fixture.id)!) as Lobby
    // The transport starts with the engine's completed resolution, including awards/trauma.
    lobby.game!.outcome = { type: 'resolution', resolution: 1 }
    lobby.game!.pending = null
    lobby.game!.queue = []
    lobby.game!.campaignLog = structuredClone(lobby.campaign!.log)
    for (const record of Object.values(lobby.game!.campaignLog.investigators)) {
      record.xp += 5
      record.physicalTrauma = 1
    }
    fixture.data.set(fixture.id, JSON.stringify(lobby))
    return { ...fixture, revision: lobby.revision }
  }
  it('saves the expedition checkpoint once and only accepts its decision from the host', async () => {
    const { service, db, data, id } = await active('edge-of-the-earth')
    const lobby = JSON.parse(data.get(id)!) as Lobby
    lobby.game = dispatch(
      { ...lobby.game!, pending: null, queue: [] },
      { type: 'InitializeExpedition' },
      { type: 'RecordExpeditionCamp', location: '08502', shelter: 0 },
    )
    lobby.game.outcome = { type: 'resolution', resolution: 1 }
    data.set(id, JSON.stringify(lobby))
    const first = await service.progress(
      id,
      'host',
      progressCommand(lobby.revision, { action: 'finish' }),
    )
    expect(first.campaign?.disappearance?.missing).toHaveLength(9)
    const choice = progressCommand(first.revision, { action: 'disappearance', decision: 'leave' })
    await expect(service.progress(id, 'friend', choice)).rejects.toMatchObject({
      code: 'not_owner',
    })
    const result = await service.progress(id, 'host', choice)
    expect(result.campaign?.nextScenario).toBe('ice-and-death-checkpoint-2')
    expect(result.campaign?.disappearance?.story.body).toContain('disappearanceLeave')
    expect(await new LobbyService(db).progress(id, 'host', choice)).toEqual(result)
    const saved = JSON.parse(data.get(id)!) as Lobby
    expect(saved.campaign?.results.filter(({ skipped }) => skipped)).toHaveLength(1)
    expect(saved.campaign?.log.expedition?.partners['08720']?.status).toBe('eliminated')
    expect(result.campaign?.attack?.choices).toEqual(['fight', 'flee'])
    const flee = progressCommand(result.revision, { action: 'attack', decision: 'flee' })
    await expect(service.progress(id, 'friend', flee)).rejects.toMatchObject({ code: 'not_owner' })
    const escaped = await service.progress(id, 'host', flee)
    expect(escaped.campaign?.nextScenario).toBe('edge-of-the-earth-restful-night')
    expect(escaped.campaign?.attack?.story.body).toContain('attackFlee')
    expect(await new LobbyService(db).progress(id, 'host', flee)).toEqual(escaped)
    const night = escaped.campaign!.restfulNight!
    expect(night.remaining).toBe(4)
    expect(night.offersMirage).toBe(true)
    expect((await service.game(id, 'friend')).campaign?.restfulNight).toMatchObject({
      remaining: 4,
      options: [],
      ownedWeaknesses: {},
    })
    const early = progressCommand(escaped.revision, { action: 'nightFinish', route: 'peaks' })
    await expect(service.progress(id, 'host', early)).rejects.toMatchObject({
      code: 'campaign_cannot_continue',
    })
    let current = escaped
    for (const option of night.options.slice(0, 4)) {
      const choice = { partner: option.partner, target: option.targets[0]! }
      const visit = progressCommand(current.revision, { action: 'nightVisit', choice })
      await expect(service.progress(id, 'friend', visit)).rejects.toMatchObject({
        code: 'not_owner',
      })
      current = await service.progress(id, 'host', visit)
      expect((JSON.parse(data.get(id)!) as Lobby).commands?.[visit.commandId]?.signature).toBe(
        JSON.stringify([
          'progress',
          visit.revision,
          'nightVisit',
          [choice.partner, choice.target?.type, choice.target?.id, null],
        ]),
      )
      expect(await new LobbyService(db).progress(id, 'host', visit)).toEqual(current)
      await expect(
        service.progress(id, 'host', { ...visit, action: 'nightFinish', route: 'peaks' }),
      ).rejects.toMatchObject({ code: 'command_conflict' })
    }
    expect(current.campaign?.restfulNight?.canContinue).toBe(true)
    const finish = progressCommand(current.revision, { action: 'nightFinish', route: 'mirage' })
    const finished = await service.progress(id, 'host', finish)
    expect(finished.campaign?.restfulNight).toBeUndefined()
    expect(finished.campaign?.nextScenario).toBe('edge-of-the-earth-fatal-mirage')
    expect(await new LobbyService(db).progress(id, 'host', finish)).toEqual(finished)
  })

  it('records outcomes once, buys only the authenticated player deck and starts the next shared scenario', async () => {
    const { service, db, data, id, revision } = await ended()
    const finish = progressCommand(revision, { action: 'finish' })
    await expect(service.progress(id, 'friend', finish)).rejects.toMatchObject({
      code: 'not_owner',
    })
    const [first, duplicate] = await Promise.all([
      service.progress(id, 'host', finish),
      service.progress(id, 'host', finish),
    ])
    expect(duplicate).toEqual(first)
    expect(first.campaign!.nextScenario).toBe('smoke-and-mirrors')
    expect(first.campaign!.members.every((m) => m.xp === 5 && m.physicalTrauma === 1)).toBe(true)
    expect(first.campaign!.own!.deck).toEqual(deck('joe').cards)
    expect((await service.game(id, 'friend')).campaign!.own!.deck).toEqual(deck('daniela').cards)
    expect((JSON.parse(data.get(id)!) as Lobby).campaign!.results).toHaveLength(1)
    let view = await service.progress(
      id,
      'host',
      progressCommand(first.revision, { action: 'ready', ready: true }),
    )
    const option =
      view.campaign!.own!.options.find((o) => o.replaces) ?? view.campaign!.own!.options[0]!
    const remove = option.needsRemoval ? view.campaign!.own!.removable[0] : option.replaces
    const buy = progressCommand(view.revision, {
      action: 'purchase',
      card: option.code,
      upgrade: !!option.replaces,
      ...(option.needsRemoval ? { remove: remove! } : {}),
    })
    view = await service.progress(id, 'host', buy)
    expect(view.campaign!.ready).toBe(false)
    expect(view.campaign!.members[0]!.xp).toBe(5 - option.cost)
    expect(view.campaign!.members[1]!.xp).toBe(5)
    const expected = [...deck('joe').cards]
    if (remove) expected.splice(expected.indexOf(remove), 1)
    expected.push(option.code)
    expect(view.campaign!.own!.deck).toEqual(expected)
    expect(await new LobbyService(db).progress(id, 'host', buy)).toEqual(view)
    await expect(
      service.progress(id, 'host', progressCommand(view.revision, { action: 'next' })),
    ).rejects.toMatchObject({ code: 'not_ready' })
    view = await service.progress(
      id,
      'host',
      progressCommand(view.revision, { action: 'ready', ready: true }),
    )
    view = await service.progress(
      id,
      'friend',
      progressCommand(view.revision, { action: 'ready', ready: true }),
    )
    expect(view.campaign!.allReady).toBe(true)
    await expect(
      service.progress(id, 'friend', progressCommand(view.revision, { action: 'next' })),
    ).rejects.toMatchObject({ code: 'not_owner' })
    const next = progressCommand(view.revision, { action: 'next' })
    const [a, b] = await Promise.all([
      service.progress(id, 'host', next),
      service.progress(id, 'host', next),
    ])
    expect(a).toEqual(b)
    expect(a.scenarioId).toBe('smoke-and-mirrors')
    expect(a.finished).toBe(false)
    expect(a.campaign).toBeUndefined()
    expect(a.investigators.every((i) => i.damage === 1)).toBe(true)
    expect(await new LobbyService(db).game(id, 'host')).toEqual(a)
    expect((JSON.parse(data.get(id)!) as Lobby).campaign!.investigators[0]!.deck).toEqual(expected)
    // An old acknowledged purchase cannot spend XP in the new scenario.
    expect(await service.progress(id, 'host', buy)).toEqual(a)
  })
  it('rejects early, invalid, stale and conflicting campaign commands without changing the game', async () => {
    const { service, id, data, revision } = await ended()
    await expect(
      service.progress(id, 'outsider', progressCommand(revision, { action: 'finish' })),
    ).rejects.toMatchObject({ code: 'not_member' })
    await expect(
      service.progress(id, 'host', progressCommand(revision, { action: 'ready', ready: true })),
    ).rejects.toMatchObject({ code: 'not_intermission' })
    const finish = progressCommand(revision, { action: 'finish' })
    const view = await service.progress(id, 'host', finish)
    await expect(service.progress(id, 'host', { ...finish, action: 'next' })).rejects.toMatchObject(
      { code: 'command_conflict' },
    )
    await expect(
      service.progress(id, 'host', progressCommand(view.revision, { action: 'finish' })),
    ).rejects.toMatchObject({ code: 'already_finished' })
    const before = data.get(id)
    for (const card of ['missing', '12004']) {
      await expect(
        service.progress(
          id,
          'host',
          progressCommand(view.revision, { action: 'purchase', card, upgrade: false }),
        ),
      ).rejects.toMatchObject({ code: 'invalid_purchase' })
    }
    expect(data.get(id)).toBe(before)
    const outcomes = await Promise.allSettled(
      ['host', 'friend'].map((user) =>
        service.progress(
          id,
          user,
          progressCommand(view.revision, { action: 'ready', ready: true }),
        ),
      ),
    )
    expect(outcomes.filter((o) => o.status === 'fulfilled')).toHaveLength(1)
    expect(outcomes.find((o) => o.status === 'rejected')).toMatchObject({
      reason: { code: 'stale_revision' },
    })
    const running = await active()
    const runningView = await running.service.game(running.id, 'host')
    await expect(
      running.service.progress(
        running.id,
        'host',
        progressCommand(runningView.revision, { action: 'finish' }),
      ),
    ).rejects.toMatchObject({ code: 'scenario_not_finished' })
  })
  it('blocks continuation and purchases until eliminated players choose replacements', async () => {
    const { service, id, data, revision } = await ended()
    const lobby = JSON.parse(data.get(id)!) as Lobby
    lobby.game!.campaignLog!.investigators[deck('daniela').investigator]!.killed = true
    data.set(id, JSON.stringify(lobby))
    const view = await service.progress(id, 'host', progressCommand(revision, { action: 'finish' }))
    expect((await service.game(id, 'friend')).campaign!.own).toBeNull()
    await expect(
      service.progress(
        id,
        'friend',
        progressCommand(view.revision, { action: 'ready', ready: true }),
      ),
    ).rejects.toMatchObject({ code: 'campaign_cannot_continue' })
    await expect(
      service.progress(
        id,
        'friend',
        progressCommand(view.revision, { action: 'purchase', card: '01030', upgrade: false }),
      ),
    ).rejects.toMatchObject({ code: 'campaign_cannot_continue' })
    await expect(
      service.progress(
        id,
        'host',
        progressCommand(view.revision, { action: 'ready', ready: true }),
      ),
    ).rejects.toMatchObject({ code: 'campaign_cannot_continue' })
    await expect(
      service.progress(id, 'host', progressCommand(view.revision, { action: 'next' })),
    ).rejects.toMatchObject({ code: 'campaign_cannot_continue' })
  })
  it('goes on with the homunculus after the owner of The Great Work is defeated', async () => {
    const { service, id, data, revision } = await ended()
    const lobby = JSON.parse(data.get(id)!) as Lobby
    const old = lobby.decks!.friend!.investigator
    lobby.campaign!.investigators.find((i) => i.id === old)!.deck.push('11068a')
    Object.assign(
      lobby.game!.investigators.find((i) => i.id === old)!,
      {
        eliminated: true,
        resigned: false,
      },
    )
    data.set(id, JSON.stringify(lobby))
    let view = await service.progress(id, 'host', progressCommand(revision, { action: 'finish' }))
    const own = (await service.game(id, 'friend')).campaign!.own!
    expect(own.options).toEqual([])
    expect(own.removable).toEqual([])
    const stored = JSON.parse(data.get(id)!) as Lobby
    expect(stored.decks!.friend!.investigator).toBe('11068b')
    expect(stored.decks!.friend!.cards).toEqual(own.deck)
    for (const user of ['host', 'friend'])
      view = await service.progress(
        id,
        user,
        progressCommand(view.revision, { action: 'ready', ready: true }),
      )
    view = await service.progress(id, 'host', progressCommand(view.revision, { action: 'next' }))
    expect(view.investigators.map((i) => i.id)).toContain('11068b')
  })
  it('checks replacement requirements and available XP at purchase time', async () => {
    const { service, data, id, revision } = await ended()
    const view = await service.progress(id, 'host', progressCommand(revision, { action: 'finish' }))
    const option = view.campaign!.own!.options.find((o) => o.needsRemoval)!
    expect(option).toBeDefined()
    const invalid = progressCommand(view.revision, {
      action: 'purchase',
      card: option.code,
      upgrade: false,
    })
    await expect(service.progress(id, 'host', invalid)).rejects.toMatchObject({
      code: 'invalid_purchase',
    })
    await expect(
      service.progress(id, 'host', {
        ...invalid,
        action: 'purchase',
        card: option.code,
        upgrade: false,
        remove: 'missing',
      }),
    ).rejects.toMatchObject({ code: 'invalid_purchase' })
    const lobby = JSON.parse(data.get(id)!) as Lobby
    lobby.campaign!.log.investigators[deck('joe').investigator]!.xp = 0
    data.set(id, JSON.stringify(lobby))
    const before = data.get(id)
    await expect(
      service.progress(
        id,
        'host',
        progressCommand(view.revision, {
          action: 'purchase',
          card: option.code,
          upgrade: false,
          remove: view.campaign!.own!.removable[0]!,
        }),
      ),
    ).rejects.toMatchObject({ code: 'invalid_purchase' })
    expect(data.get(id)).toBe(before)
  })
  it('asks the buyer to choose trauma online and heals only the chosen type', async () => {
    const { service, data, id, revision } = await ended()
    await service.progress(id, 'host', progressCommand(revision, { action: 'finish' }))
    const lobby = JSON.parse(data.get(id)!) as Lobby
    const owner = deck('joe').investigator
    lobby.campaign!.log.investigators[owner]!.mentalTrauma = 1
    data.set(id, JSON.stringify(lobby))
    const view = await service.game(id, 'host')
    expect(view.campaign!.own!.options.find((o) => o.code === '11098')?.chooseTrauma).toBe(true)
    const buy = { action: 'purchase' as const, card: '11098', upgrade: false }
    await expect(
      service.progress(id, 'host', progressCommand(view.revision, buy)),
    ).rejects.toMatchObject({ code: 'invalid_purchase' })
    const next = await service.progress(
      id,
      'host',
      progressCommand(view.revision, { ...buy, healTrauma: 'mental' }),
    )
    expect(next.campaign!.members.find((m) => m.investigator === owner)).toMatchObject({
      physicalTrauma: 1,
      mentalTrauma: 0,
      xp: 1,
    })
    expect(next.campaign!.own!.deck).toContain('11098')
  })
  it('exposes campaign progress through authenticated HTTP and rejects malformed purchases', async () => {
    const { db, id, revision } = await ended()
    const app = Fastify()
    app.setErrorHandler((error, _req, reply) =>
      reply.code(error instanceof ApiError ? error.statusCode : 400).send({}),
    )
    onlineLobbies(app, db, {
      requireUser: async (req) => ({
        id: String(req.headers['test-user']),
        name: 'Test',
        email: 'test@example.test',
        verified: 1,
        locale: 'es',
      }),
    })
    const post = (user: string, payload: object) =>
      app.inject({
        method: 'POST',
        url: `/api/online/lobbies/${id}/game/progress`,
        headers: { 'test-user': user },
        payload,
      })
    try {
      expect(
        (
          await post('outsider', {
            ...progressCommand(revision, {
              action: 'nightVisit',
              choice: { partner: '08714', decline: true },
            }),
          })
        ).statusCode,
      ).toBe(403)
      expect(
        (await post('host', { commandId: randomUUID(), revision, action: 'purchase' })).statusCode,
      ).toBe(400)
      expect(
        (await post('host', { commandId: randomUUID(), revision, action: 'ready' })).statusCode,
      ).toBe(400)
      const finish = progressCommand(revision, { action: 'finish' })
      expect((await post('outsider', finish)).statusCode).toBe(403)
      const response = await post('host', finish)
      expect(response.statusCode).toBe(200)
      const view = response.json()
      expect(view.campaign.own.deck).toEqual(deck('joe').cards)
      const ready = await post('friend', {
        ...progressCommand(view.revision, { action: 'ready', ready: true }),
        investigator: deck('joe').investigator,
      })
      expect(ready.statusCode).toBe(200)
      expect(ready.json().campaign.members[0].ready).toBe(false)
      expect(ready.json().campaign.members[1].ready).toBe(true)
      expect(ready.json().campaign.own.deck).toEqual(deck('daniela').cards)
    } finally {
      await app.close()
    }
  })
  it('lets only the host choose the new bearer before the next scenario', async () => {
    const { service, data, id, revision } = await ended()
    const finished = await service.progress(
      id,
      'host',
      progressCommand(revision, { action: 'finish' }),
    )
    const lobby = JSON.parse(data.get(id)!) as Lobby
    const [heir] = lobby.campaign!.investigators.map((i) => i.id)
    lobby.campaign!.log.values = { ...lobby.campaign!.log.values, 'transfer:03059': '03001' }
    data.set(id, JSON.stringify(lobby))
    let view = await service.game(id, 'friend')
    expect(view.campaign!.canContinue).toBe(false)
    expect(view.campaign!.transfers).toEqual([
      { card: '03059', from: '03001', candidates: lobby.campaign!.investigators.map((i) => i.id) },
    ])
    const choose = (who: string, to: string) =>
      service.progress(
        id,
        who,
        progressCommand(finished.revision, { action: 'heir', card: '03059', heir: to }),
      )
    await expect(choose('friend', heir!)).rejects.toMatchObject({ code: 'not_owner' })
    await expect(
      service.progress(
        id,
        'host',
        progressCommand(finished.revision, { action: 'ready', ready: true }),
      ),
    ).rejects.toMatchObject({ code: 'campaign_cannot_continue' })
    await expect(choose('host', '03001')).rejects.toMatchObject({ code: 'invalid_heir' })
    view = await choose('host', heir!)
    expect(view.campaign!.transfers).toEqual([])
    expect(view.campaign!.canContinue).toBe(true)
    const stored = JSON.parse(data.get(id)!) as Lobby
    expect(stored.campaign!.log.investigators[heir!]!.storyAssets).toContain('03059')
  })

  it('lets each player whose investigator left choose an unused one with a level 0 deck', async () => {
    const { service, data, id } = await ended()
    const lobby = JSON.parse(data.get(id)!) as Lobby
    for (const record of Object.values(lobby.game!.campaignLog!.investigators)) record.insane = true
    data.set(id, JSON.stringify(lobby))
    let view = await service.progress(
      id,
      'host',
      progressCommand(lobby.revision, { action: 'finish' }),
    )
    expect(view.campaign!.canContinue).toBe(false)
    expect(view.campaign!.lost).toBe(false)
    expect(view.campaign!.awaitingReplacement).toBe(true)
    expect(view.campaign!.replacement?.leaving).toBe(deck('joe').investigator)
    expect(view.campaign!.replacement?.investigators).not.toContain(deck('daniela').investigator)
    const starter = (key: 'trish' | 'isabelle') => ({
      investigator: starterInvestigator(key).id,
      cards: starterDeck(key),
    })
    const replace = (
      who: string,
      revision: number,
      chosen: { investigator: string; cards: string[] },
    ) => service.progress(id, who, progressCommand(revision, { action: 'replace', deck: chosen }))
    await expect(replace('host', view.revision, deck('daniela'))).rejects.toMatchObject({
      code: 'invalid_replacement',
    })
    view = await replace('friend', view.revision, starter('trish'))
    // Do not let the host skip the other player's replacement after only one joins.
    expect(view.campaign!.canContinue).toBe(false)
    await expect(
      service.progress(id, 'host', progressCommand(view.revision, { action: 'next' })),
    ).rejects.toMatchObject({ code: 'campaign_cannot_continue' })
    expect(view.ownInvestigator).toBe(starter('trish').investigator)
    expect(view.campaign!.replacement).toBeNull()
    expect(view.campaign!.members.at(-1)).toMatchObject({
      investigator: starter('trish').investigator,
      xp: 0,
      active: true,
    })
    await expect(replace('friend', view.revision, starter('isabelle'))).rejects.toMatchObject({
      code: 'invalid_replacement',
    })
    view = await replace('host', view.revision, starter('isabelle'))
    expect(view.campaign!.canContinue).toBe(true)
    expect(view.campaign!.awaitingReplacement).toBe(false)
    for (const who of ['host', 'friend'])
      view = await service.progress(
        id,
        who,
        progressCommand(view.revision, { action: 'ready', ready: true }),
      )
    view = await service.progress(id, 'host', progressCommand(view.revision, { action: 'next' }))
    expect(view.investigators.map((i) => i.id)).toEqual([
      starter('trish').investigator,
      starter('isabelle').investigator,
    ])
  })

  it('blocks further scenarios at campaign end and preserves replay outcomes without advancing twice', async () => {
    const fixture = await ended()
    const lobby = JSON.parse(fixture.data.get(fixture.id)!) as Lobby
    lobby.campaign!.scenarioIndex = 2
    lobby.game!.scenarioId = 'queen-of-ash'
    fixture.data.set(fixture.id, JSON.stringify(lobby))
    const final = await fixture.service.progress(
      fixture.id,
      'host',
      progressCommand(fixture.revision, { action: 'finish' }),
    )
    expect(final.campaign!.canContinue).toBe(false)
    await expect(
      fixture.service.progress(
        fixture.id,
        'host',
        progressCommand(final.revision, { action: 'next' }),
      ),
    ).rejects.toMatchObject({ code: 'campaign_cannot_continue' })
    const replay = await ended()
    const replayLobby = JSON.parse(replay.data.get(replay.id)!) as Lobby
    replayLobby.game!.scenarioMeta = { replay: 1 }
    replay.data.set(replay.id, JSON.stringify(replayLobby))
    const result = await replay.service.progress(
      replay.id,
      'host',
      progressCommand(replay.revision, { action: 'finish' }),
    )
    expect(result.campaign!.nextScenario).toBe('spreading-flames')
    expect((JSON.parse(replay.data.get(replay.id)!) as Lobby).campaign!.results).toHaveLength(0)
  })
  it('projects only the current player hand and decision, never messages or hidden piles', async () => {
    const { service, id } = await active()
    const host = await service.game(id, 'host'),
      friend = await service.game(id, 'friend')
    expect(host.investigators[0]!.hand).toBeDefined()
    expect(friend.investigators[0]!.hand).toBeUndefined()
    expect(host.investigators[1]!.hand).toBeUndefined()
    expect(friend.investigators[1]!.hand).toBeDefined()
    for (const view of [host, friend]) {
      for (const key of ['rng', 'queue', 'encounterDeck', 'setAside', 'campaign', 'log'])
        expect(view).not.toHaveProperty(key)
      expect(JSON.stringify(view)).not.toContain('"then"')
      expect(view.investigators.every((i) => !('deck' in i))).toBe(true)
    }
    const deciding = host.pending!.investigator === deck('joe').investigator ? host : friend
    const waiting = deciding === host ? friend : host
    expect(deciding.pending!.choices.length).toBeGreaterThan(0)
    expect(waiting.pending!.choices).toEqual([])
    expect(waiting.pending!.prompt).toBeUndefined()
    await expect(service.game(id, 'outsider')).rejects.toMatchObject({ code: 'not_member' })
  })
  it('serializes simultaneous answers, persists deduplication and rejects stale or foreign decisions', async () => {
    const { service, db, data, id } = await active()
    const view = await service.game(id, 'host')
    const user = view.pending!.investigator === deck('joe').investigator ? 'host' : 'friend'
    const command = {
      commandId: randomUUID(),
      revision: view.revision,
      questionId: view.pending!.id,
      choice: 0,
    }
    await expect(
      service.decide(id, user === 'host' ? 'friend' : 'host', command),
    ).rejects.toMatchObject({ code: 'not_your_decision' })
    await expect(service.decide(id, 'outsider', command)).rejects.toMatchObject({
      code: 'not_member',
    })
    await expect(service.decide(id, user, { ...command, choice: -1 })).rejects.toMatchObject({
      code: 'invalid_choice',
    })
    await expect(
      service.decide(id, user, { ...command, questionId: 'wrong' }),
    ).rejects.toMatchObject({ code: 'stale_question' })
    const [a, b] = await Promise.all([
      service.decide(id, user, command),
      service.decide(id, user, command),
    ])
    expect(a).toEqual(b)
    expect(a.revision).toBe(view.revision + 1)
    const stored = data.get(id)
    expect(await new LobbyService(db).decide(id, user, command)).toEqual(a)
    expect(data.get(id)).toBe(stored)
    await expect(service.decide(id, user, { ...command, choice: 1 })).rejects.toMatchObject({
      code: 'command_conflict',
    })
    await expect(
      service.decide(id, user, { ...command, commandId: randomUUID() }),
    ).rejects.toMatchObject({ code: 'stale_revision' })
  })
  it('plays setup and synchronized actions with the actual engine and resumes after reconnecting', async () => {
    const { service, db, data, id } = await active()
    // RR: setup/mulligan and investigation actions use exactly the engine choices.
    for (let step = 0; step < 80; step++) {
      const stored = JSON.parse(data.get(id)!) as Lobby
      const pending = stored.game!.pending!
      if (pending.question.prompt === 'prompt.chooseAction') break
      const user = pending.investigator === deck('joe').investigator ? 'host' : 'friend'
      const view = await service.game(id, user)
      const done = pending.question.choices.findIndex((c) => /done|finish|keep/i.test(c.label))
      await service.decide(id, user, {
        commandId: randomUUID(),
        revision: view.revision,
        questionId: view.pending!.id,
        choice: done < 0 ? 0 : done,
      })
    }
    const stored = JSON.parse(data.get(id)!) as Lobby
    expect(stored.game!.pending!.question.prompt).toBe('prompt.chooseAction')
    const p = stored.game!.pending!,
      user = p.investigator === deck('joe').investigator ? 'host' : 'friend'
    const choice = p.question.choices.findIndex((c) =>
      c.then.some((m) => m.type === 'TakeAction' && m.action.kind === 'resource'),
    )
    expect(choice).toBeGreaterThanOrEqual(0)
    const before = stored.game!.investigators.find((i) => i.id === p.investigator)!
    await service.decide(id, user, {
      commandId: randomUUID(),
      revision: stored.revision,
      questionId: String(stored.revision),
      choice,
    })
    const recovered = await new LobbyService(db).game(id, user)
    expect(recovered.investigators.find((i) => i.id === p.investigator)!.resources).toBe(
      before.resources + 1,
    )
    expect(recovered.investigators.find((i) => i.id === p.investigator)!.actionsRemaining).toBe(
      before.actionsRemaining - 1,
    )
    const other = await service.game(id, user === 'host' ? 'friend' : 'host')
    expect(other.revision).toBe(recovered.revision)
    expect(other.cards).toEqual(recovered.cards)
  })
  it('accepts only one of two distinct commands against the same question', async () => {
    const { service, id } = await active()
    const view = await service.game(id, 'host')
    const user = view.pending!.investigator === deck('joe').investigator ? 'host' : 'friend'
    const results = await Promise.allSettled(
      [0, 1].map(() =>
        service.decide(id, user, {
          commandId: randomUUID(),
          revision: view.revision,
          questionId: view.pending!.id,
          choice: 0,
        }),
      ),
    )
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect(results.find((r) => r.status === 'rejected')).toMatchObject({
      reason: { code: 'stale_revision' },
    })
    expect((await service.game(id, user)).revision).toBe(view.revision + 1)
  })
  it('prepares and starts a shared game through the HTTP routes for two identities', async () => {
    const app = Fastify()
    app.setErrorHandler((error, _req, reply) =>
      reply.code(error instanceof ApiError ? error.statusCode : 400).send({}),
    )
    onlineLobbies(app, memory().db, {
      requireUser: async (req) => ({
        id: String(req.headers['test-user']),
        name: 'Test',
        email: 'test@example.test',
        verified: 1,
        locale: 'es',
      }),
    })
    const post = (path: string, user: string, body?: object) =>
      app.inject({
        method: 'POST',
        url: `/api/online/lobbies${path}`,
        headers: { 'test-user': user },
        ...(body ? { payload: body } : {}),
      })
    try {
      let lobby = (await post('', 'host')).json()
      const configure = (body: object) =>
        post(`/${lobby.id}/configure`, 'host', {
          revision: lobby.revision,
          campaignId: 'the-dunwich-legacy',
          difficulty: 'standard',
          ...body,
        })
      const legacy = await configure({})
      expect(legacy.statusCode).toBe(200)
      lobby = legacy.json()
      expect(lobby.encounterSetVariant).toBeUndefined()
      expect((await configure({ encounterSetVariant: 'unavailable' })).statusCode).toBe(400)
      const variant = await configure({ encounterSetVariant: 'chapter-two' })
      expect(variant.statusCode).toBe(200)
      lobby = variant.json()
      expect(lobby.encounterSetVariant).toBe('chapter-two')
      const original = await post(`/${lobby.id}/configure`, 'host', {
        revision: lobby.revision,
        campaignId: 'brethren-of-ash',
        difficulty: 'standard',
      })
      expect(original.statusCode).toBe(200)
      lobby = original.json()
      const invitation = (await post(`/${lobby.id}/invite`, 'host')).json()
      lobby = (await post(`/${lobby.id}/join`, 'friend', { token: invitation.token })).json()
      expect(
        (await post(`/${lobby.id}/ready`, 'host', { revision: lobby.revision, ready: 'yes' }))
          .statusCode,
      ).toBe(400)
      for (const [user, key] of [
        ['host', 'joe'],
        ['friend', 'daniela'],
      ] as const) {
        const response = await post(`/${lobby.id}/deck`, user, {
          revision: lobby.revision,
          deck: deck(key),
        })
        expect(response.statusCode).toBe(200)
        lobby = response.json()
      }
      for (const user of ['host', 'friend']) {
        const response = await post(`/${lobby.id}/ready`, user, {
          revision: lobby.revision,
          ready: true,
        })
        expect(response.statusCode).toBe(200)
        lobby = response.json()
      }
      const response = await post(`/${lobby.id}/start`, 'host', { revision: lobby.revision })
      expect(response.statusCode).toBe(200)
      expect(response.json().status).toBe('active')
      const friend = await app.inject({
        url: `/api/online/lobbies/${lobby.id}`,
        headers: { 'test-user': 'friend' },
      })
      expect(friend.json()).toEqual(response.json())
      const game = await app.inject({
        url: `/api/online/lobbies/${lobby.id}/game`,
        headers: { 'test-user': 'host' },
      })
      const view = game.json()
      const actor = view.pending.investigator === deck('joe').investigator ? 'host' : 'friend'
      const command = {
        commandId: randomUUID(),
        revision: view.revision,
        questionId: view.pending.id,
        choice: 0,
      }
      expect(
        (await post(`/${lobby.id}/game/decisions`, actor, { ...command, choice: -1 })).statusCode,
      ).toBe(400)
      expect(
        (await post(`/${lobby.id}/game/decisions`, actor, { ...command, commandId: '__proto__' }))
          .statusCode,
      ).toBe(400)
      const decision = await post(`/${lobby.id}/game/decisions`, actor, command)
      expect(decision.statusCode).toBe(200)
      expect(decision.json().revision).toBe(view.revision + 1)
      expect((await post(`/${lobby.id}/game/decisions`, actor, command)).json()).toEqual(
        decision.json(),
      )
    } finally {
      await app.close()
    }
  })
  it('validates decks, ownership and readiness before one durable shared start', async () => {
    const { db, data } = memory(),
      service = new LobbyService(db)
    let lobby = await service.create('host')
    const invitation = await service.invite(lobby.id, 'host')
    lobby = await service.join(lobby.id, 'friend', invitation.token)
    await expect(service.start(lobby.id, 'friend', lobby.revision)).rejects.toMatchObject({
      code: 'not_owner',
    })
    await expect(service.start(lobby.id, 'host', lobby.revision)).rejects.toMatchObject({
      code: 'not_ready',
    })
    await expect(
      service.select(lobby.id, 'outsider', lobby.revision, deck('joe')),
    ).rejects.toMatchObject({ code: 'not_member' })
    await expect(
      service.select(lobby.id, 'host', lobby.revision, { investigator: 'missing', cards: [] }),
    ).rejects.toMatchObject({ code: 'invalid_deck' })
    lobby = await service.select(lobby.id, 'host', lobby.revision, deck('joe'))
    await expect(
      service.select(lobby.id, 'friend', lobby.revision, deck('joe')),
    ).rejects.toMatchObject({ code: 'investigator_taken' })
    await expect(service.ready(lobby.id, 'host', lobby.revision - 1, true)).rejects.toMatchObject({
      code: 'stale_revision',
    })
    lobby = await service.select(lobby.id, 'friend', lobby.revision, deck('daniela'))
    lobby = await service.ready(lobby.id, 'host', lobby.revision, true)
    lobby = await service.ready(lobby.id, 'friend', lobby.revision, true)
    const [first, second] = await Promise.all([
      service.start(lobby.id, 'host', lobby.revision),
      service.start(lobby.id, 'host', lobby.revision),
    ])
    expect(first).toEqual(second)
    expect(first.status).toBe('active')
    expect(first.game?.investigatorCount).toBe(2)
    const persisted = JSON.parse(data.get(lobby.id)!)
    expect(persisted.game.pending).toBeTruthy()
    expect(persisted.game.investigators).toHaveLength(2)
    expect(persisted.invite).toBeUndefined()
    expect(first).not.toHaveProperty('decks')
    expect(first.game).not.toHaveProperty('rng')
    expect(first.game).not.toHaveProperty('investigators')
    expect(await new LobbyService(db).get(lobby.id, 'friend')).toEqual(first)
    await expect(service.join(lobby.id, 'late', invitation.token)).rejects.toMatchObject({
      code: 'already_started',
    })
    await expect(
      service.select(lobby.id, 'host', first.revision, deck('joe')),
    ).rejects.toMatchObject({ code: 'already_started' })
  })
  it('invalidates readiness when configuration, decks or members change', async () => {
    const service = new LobbyService(memory().db)
    let lobby = await service.create('host')
    lobby = await service.select(lobby.id, 'host', lobby.revision, deck('joe'))
    lobby = await service.ready(lobby.id, 'host', lobby.revision, true)
    lobby = await service.configure(lobby.id, 'host', lobby.revision, 'brethren-of-ash', 'hard')
    expect(lobby.seats.every((seat) => !seat.ready)).toBe(true)
    lobby = await service.ready(lobby.id, 'host', lobby.revision, true)
    lobby = await service.select(lobby.id, 'host', lobby.revision, deck('daniela'))
    expect(lobby.seats[0]!.ready).toBe(false)
    lobby = await service.ready(lobby.id, 'host', lobby.revision, true)
    const invitation = await service.invite(lobby.id, 'host')
    lobby = await service.join(lobby.id, 'friend', invitation.token)
    expect(lobby.seats.every((seat) => !seat.ready)).toBe(true)
    await expect(
      service.configure(lobby.id, 'friend', lobby.revision, 'brethren-of-ash', 'easy'),
    ).rejects.toMatchObject({ code: 'not_owner' })
    await expect(
      service.configure(lobby.id, 'host', lobby.revision, 'missing', 'easy'),
    ).rejects.toMatchObject({ code: 'invalid_campaign' })
    expect((await service.get(lobby.id, 'host')).difficulty).toBe('hard')
  })
  it('protects reads and invitations, hashes tokens and allows idempotent joins', async () => {
    const { db, data } = memory(),
      service = new LobbyService(db)
    const lobby = await service.create('owner')
    await expect(service.get(lobby.id, 'stranger')).rejects.toMatchObject({ code: 'not_member' })
    await expect(service.invite(lobby.id, 'stranger')).rejects.toMatchObject({ code: 'not_owner' })
    const invite = await service.invite(lobby.id, 'owner')
    expect(data.get(lobby.id)).not.toContain(invite.token)
    await expect(service.join(lobby.id, 'friend', 'wrong')).rejects.toMatchObject({
      code: 'invalid_invite',
    })
    const joined = await service.join(lobby.id, 'friend', invite.token)
    expect(joined.members).toEqual(['owner', 'friend'])
    expect(await service.join(lobby.id, 'friend', invite.token)).toEqual(joined)
    expect(await service.get(lobby.id, 'friend')).not.toHaveProperty('invite')
  })
  it('revokes, rotates and expires invitations', async () => {
    const service = new LobbyService(memory().db),
      lobby = await service.create('owner')
    const old = await service.invite(lobby.id, 'owner')
    const current = await service.invite(lobby.id, 'owner')
    await expect(service.join(lobby.id, 'a', old.token)).rejects.toMatchObject({
      code: 'invalid_invite',
    })
    const clock = vi.spyOn(Date, 'now').mockReturnValue(current.expiresAt)
    try {
      await expect(service.join(lobby.id, 'a', current.token)).rejects.toMatchObject({
        code: 'invalid_invite',
      })
    } finally {
      clock.mockRestore()
    }
    await service.revoke(lobby.id, 'owner')
    await expect(service.join(lobby.id, 'a', current.token)).rejects.toMatchObject({
      code: 'invalid_invite',
    })
  })
  it('serializes competing joins into the last seat', async () => {
    const service = new LobbyService(memory().db),
      lobby = await service.create('owner')
    const invite = await service.invite(lobby.id, 'owner')
    await service.join(lobby.id, 'a', invite.token)
    await service.join(lobby.id, 'b', invite.token)
    const results = await Promise.allSettled(
      ['c', 'd'].map((user) => service.join(lobby.id, user, invite.token)),
    )
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect((await service.get(lobby.id, 'owner')).members).toHaveLength(4)
  })
  it('applies authentication, mutation protection and request schemas over HTTP', async () => {
    const app = Fastify()
    app.setErrorHandler((error, _req, reply) =>
      reply.code(error instanceof ApiError ? error.statusCode : 400).send({}),
    )
    app.addHook('onRequest', async (req) => {
      if (req.method === 'POST' && req.url === '/api/online/lobbies')
        throw new ApiError('csrf', 403)
    })
    onlineLobbies(app, memory().db, {
      requireUser: async () => {
        throw new ApiError('unauthorized', 401)
      },
    })
    try {
      expect((await app.inject({ method: 'POST', url: '/api/online/lobbies' })).statusCode).toBe(
        403,
      )
      expect(
        (await app.inject('/api/online/lobbies/00000000-0000-4000-8000-000000000000')).statusCode,
      ).toBe(401)
      expect(
        (
          await app.inject({
            method: 'POST',
            url: '/api/online/lobbies/invalid/join',
            payload: { token: 'x' },
          })
        ).statusCode,
      ).toBe(400)
    } finally {
      await app.close()
    }
  })
})

describe('rules updates and lobby lifecycle (doc 100, S3 and S4)', () => {
  async function playing() {
    const { db, data, deleted } = memory(),
      service = new LobbyService(db)
    let lobby = await service.create('host')
    const invite = await service.invite(lobby.id, 'host')
    lobby = await service.join(lobby.id, 'friend', invite.token)
    lobby = await service.select(lobby.id, 'host', lobby.revision, deck('joe'))
    lobby = await service.select(lobby.id, 'friend', lobby.revision, deck('daniela'))
    lobby = await service.ready(lobby.id, 'host', lobby.revision, true)
    lobby = await service.ready(lobby.id, 'friend', lobby.revision, true)
    await service.start(lobby.id, 'host', lobby.revision)
    const stored = () => JSON.parse(data.get(lobby.id)!) as Lobby
    const store = (value: Lobby) => data.set(lobby.id, JSON.stringify(value))
    /** Whoever decides takes a resource (or the first choice). */
    async function decideOnce() {
      const current = stored()
      const pending = current.game!.pending!
      const user = pending.investigator === current.decks!.host!.investigator ? 'host' : 'friend'
      const resource = pending.question.choices.findIndex((c) => c.label === 'action.resource')
      await service.decide(lobby.id, user, {
        commandId: randomUUID(),
        revision: current.revision,
        questionId: String(current.revision),
        choice: Math.max(0, resource),
      })
    }
    return { service, data, deleted, id: lobby.id, stored, store, decideOnce }
  }
  const oldRules = (lobby: Lobby): Lobby => ({
    ...lobby,
    game: { ...lobby.game!, engineVersion: lobby.game!.engineVersion - 1 },
  })

  it('rebuilds a scenario saved under older rules with every decision that still fits', async () => {
    const { service, id, stored, store, decideOnce } = await playing()
    await decideOnce()
    await decideOnce()
    const before = stored()
    expect(before.history?.inputs).toHaveLength(2)
    store(oldRules(before))
    const view = await service.game(id, 'host')
    expect(view.rulesUpdate).toEqual({ revision: before.revision + 1, dropped: 0 })
    expect(stored().game).toEqual(before.game)
    expect(stored().history).toEqual(before.history)
  })

  it('drops the decisions that no longer fit, and starts over without a record', async () => {
    const { service, id, stored, store, decideOnce } = await playing()
    await decideOnce()
    const lobby = stored()
    store(
      oldRules({
        ...lobby,
        history: {
          ...lobby.history!,
          inputs: [...lobby.history!.inputs, { investigator: 'nobody', choice: 0 }],
        },
      }),
    )
    expect((await service.game(id, 'friend')).rulesUpdate?.dropped).toBe(1)
    expect(stored().history?.inputs).toHaveLength(1)
    const { history: _gone, ...unrecorded } = stored()
    store(oldRules(unrecorded))
    expect((await service.game(id, 'host')).rulesUpdate?.dropped).toBeNull()
    expect(stored().history?.inputs).toEqual([])
  })

  it('a decision sent against the old rules is refused as stale, so the client reloads', async () => {
    const { service, id, stored, store } = await playing()
    const lobby = stored()
    store(oldRules(lobby))
    const user =
      lobby.game!.pending!.investigator === lobby.decks!.host!.investigator ? 'host' : 'friend'
    await expect(
      service.decide(id, user, {
        commandId: randomUUID(),
        revision: lobby.revision,
        questionId: String(lobby.revision),
        choice: 0,
      }),
    ).rejects.toMatchObject({ code: 'stale_revision' })
  })

  it('keeps only the most recent command ids', async () => {
    const { stored, store, decideOnce } = await playing()
    store({
      ...stored(),
      commands: Object.fromEntries(
        Array.from({ length: 100 }, (_, n) => [`old-${n}`, { user: 'host', signature: '' }]),
      ),
    })
    await decideOnce()
    const commands = Object.keys(stored().commands ?? {})
    expect(commands).toHaveLength(100)
    expect(commands).not.toContain('old-0')
  })

  it('lets a player leave and the owner remove one before the game starts', async () => {
    const { db } = memory(),
      service = new LobbyService(db)
    let lobby = await service.create('host')
    const invite = await service.invite(lobby.id, 'host')
    lobby = await service.join(lobby.id, 'friend', invite.token)
    lobby = await service.join(lobby.id, 'other', invite.token)
    lobby = await service.select(lobby.id, 'friend', lobby.revision, deck('daniela'))
    await expect(service.leave(lobby.id, 'host', lobby.revision)).rejects.toMatchObject({
      code: 'owner_cannot_leave',
    })
    await expect(service.leave(lobby.id, 'other', lobby.revision, 'friend')).rejects.toMatchObject({
      code: 'not_owner',
    })
    lobby = await service.leave(lobby.id, 'friend', lobby.revision)
    expect(lobby.members).toEqual(['host', 'other'])
    expect(lobby.seats.map((s) => s.investigator)).toEqual([null, null])
    lobby = await service.leave(lobby.id, 'host', lobby.revision, 'other')
    expect(lobby.members).toEqual(['host'])
    await expect(service.get(lobby.id, 'other')).rejects.toMatchObject({ code: 'not_member' })
  })

  it('hands the lobby over during a game and lets only the new owner close it', async () => {
    const { service, id, data, stored } = await playing()
    const lobby = await service.transfer(id, 'host', stored().revision, 'friend')
    expect(lobby.owner).toBe('friend')
    expect((await service.game(id, 'friend')).room).toMatchObject({ owner: true })
    await expect(service.close(id, 'host')).rejects.toMatchObject({ code: 'not_owner' })
    await service.close(id, 'friend')
    expect(data.has(id)).toBe(false)
  })

  /** Decides as `user` the pending question, whoever's investigator it is for. */
  const decideAs = (service: LobbyService, lobby: Lobby, user: string) =>
    service.decide(lobby.id, user, {
      commandId: randomUUID(),
      revision: lobby.revision,
      questionId: String(lobby.revision),
      choice: Math.max(
        0,
        lobby.game!.pending!.question.choices.findIndex((c) => c.label === 'action.endTurn'),
      ),
    })

  it('the owner plays for a player who left a started game until they come back', async () => {
    const { service, id, stored } = await playing()
    const [joe, daniela] = ['host', 'friend'].map((m) => stored().decks![m]!.investigator)
    await expect(service.leave(id, 'host', stored().revision)).rejects.toMatchObject({
      code: 'owner_cannot_leave',
    })
    await service.leave(id, 'friend', stored().revision)
    expect((await service.game(id, 'host')).room!.members).toEqual([
      { user: 'host', investigator: joe, self: true },
      { user: 'friend', investigator: daniela, absent: true },
    ])
    const acted = new Set<string>()
    for (let n = 0; n < 40 && acted.size < 2; n++) {
      const lobby = stored()
      const decider = lobby.game!.pending!.investigator
      const view = await service.game(id, 'host')
      expect(view.ownInvestigator).toBe(decider)
      expect(view.pending!.choices.length).toBeGreaterThan(0)
      // Only that investigator's hand is shown, and the absent player sees neither.
      expect(view.investigators.filter((i) => i.hand).map((i) => i.id)).toEqual([decider])
      const outside = await service.game(id, 'friend')
      expect(outside.ownInvestigator).toBeUndefined()
      expect(outside.investigators.some((i) => i.hand)).toBe(false)
      await expect(decideAs(service, lobby, 'friend')).rejects.toMatchObject({
        code: 'not_your_decision',
      })
      await decideAs(service, lobby, 'host')
      acted.add(decider)
    }
    expect([...acted].sort()).toEqual([joe, daniela].sort())
    await expect(service.transfer(id, 'host', stored().revision, 'friend')).rejects.toMatchObject({
      code: 'seat_absent',
    })
    await service.comeBack(id, 'friend')
    expect((await service.game(id, 'friend')).ownInvestigator).toBe(daniela)
    for (let n = 0; n < 40 && stored().game!.pending!.investigator !== daniela; n++)
      await decideAs(service, stored(), 'host')
    await expect(decideAs(service, stored(), 'host')).rejects.toMatchObject({
      code: 'not_your_decision',
    })
    await decideAs(service, stored(), 'friend')
  })

  it('between scenarios the owner readies the decks of absent members one by one', async () => {
    const { service, id, stored, store } = await playing()
    const lobby = stored()
    lobby.game!.outcome = { type: 'resolution', resolution: 1 }
    lobby.game!.pending = null
    store(lobby)
    await service.leave(id, 'friend', lobby.revision)
    const send = async (user: string, action: OnlineProgressAction) =>
      service.progress(id, user, {
        ...action,
        commandId: randomUUID(),
        revision: stored().revision,
      })
    let view = await send('host', { action: 'finish' })
    expect(view.ownInvestigator).toBe(lobby.decks!.host!.investigator)
    await expect(send('friend', { action: 'ready', ready: true })).rejects.toMatchObject({
      code: 'seat_absent',
    })
    view = await send('host', { action: 'ready', ready: true })
    expect(view.ownInvestigator).toBe(lobby.decks!.friend!.investigator)
    expect(view.campaign!.allReady).toBe(false)
    view = await send('host', { action: 'ready', ready: true })
    expect(view.campaign!.allReady).toBe(true)
    await send('host', { action: 'next' })
    expect(stored().intermission).toBe(false)
  })

  it('a started game never passes to an account that no longer exists', async () => {
    const { service, id, data, deleted, stored, store } = await playing()
    const three = stored()
    store({ ...three, members: ['host', 'friend', 'third'] })
    await service.handOver('friend')
    deleted.add('friend')
    expect(stored()).toMatchObject({ owner: 'host', absent: ['friend'] })
    // Games left before absences were recorded are refused and repaired as well.
    const { absent: _absent, ...older } = stored()
    store(older)
    await expect(service.transfer(id, 'host', stored().revision, 'friend')).rejects.toMatchObject({
      code: 'seat_absent',
    })
    await service.handOver('host')
    deleted.add('host')
    expect(stored()).toMatchObject({ owner: 'third', absent: ['host', 'friend'] })
    await service.handOver('third')
    expect(data.has(id)).toBe(false)
  })

  it('passes the lobbies of a deleted account to another member', async () => {
    const { db, data } = memory(),
      service = new LobbyService(db)
    const solo = await service.create('host')
    let shared = await service.create('host')
    const invite = await service.invite(shared.id, 'host')
    shared = await service.join(shared.id, 'friend', invite.token)
    let guest = await service.create('friend')
    const guestInvite = await service.invite(guest.id, 'friend')
    guest = await service.join(guest.id, 'host', guestInvite.token)
    await service.handOver('host')
    expect(data.has(solo.id)).toBe(false)
    expect(await service.get(shared.id, 'friend')).toMatchObject({
      owner: 'friend',
      members: ['friend'],
    })
    expect((await service.get(guest.id, 'friend')).members).toEqual(['friend'])
  })

  it('lists only the tables of the player, with their game and absence', async () => {
    const { db, data } = memory(),
      service = new LobbyService(db)
    let shared = await service.create('host')
    const invite = await service.invite(shared.id, 'host')
    shared = await service.join(shared.id, 'friend', invite.token)
    await service.create('stranger')
    expect(await service.mine('friend')).toEqual([
      {
        id: shared.id,
        owner: false,
        members: 2,
        campaignId: 'brethren-of-ash',
        scenarioId: null,
        away: false,
        updatedAt: 1_000_000,
      },
    ])
    const stored = JSON.parse(data.get(shared.id)!) as Lobby
    data.set(
      shared.id,
      JSON.stringify({ ...stored, game: { scenarioId: 'spreading-flames' }, absent: ['friend'] }),
    )
    expect(await service.mine('friend')).toMatchObject([
      { scenarioId: 'spreading-flames', away: true },
    ])
    expect(await service.mine('host')).toMatchObject([{ owner: true, away: false }])
    expect(await service.mine('nobody')).toEqual([])
  })

  it('limits the lobbies a player owns', async () => {
    const service = new LobbyService(memory().db)
    for (let n = 0; n < 10; n++) await service.create('host')
    await expect(service.create('host')).rejects.toMatchObject({ code: 'too_many_lobbies' })
  })
})
