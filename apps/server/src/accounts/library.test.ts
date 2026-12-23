import { randomUUID } from 'node:crypto'
import Fastify from 'fastify'
import { afterEach, expect, it, vi } from 'vitest'
import type { authentication } from './auth'
import type { Database } from './database'
import { library } from './library'
import { ApiError } from './security'

const unreadable = { format: 'lcg-session', version: 1, content: 'older', state: null }
let app = Fastify()
afterEach(() => app.close())

async function put(deleted: boolean) {
  app = Fastify()
  const exec = vi.fn(async (_sql: string, _args?: unknown[]) => ({}))
  const db = {
    rows: async (sql: string) =>
      sql.includes('FROM documents WHERE owner_id = ? AND id = ?')
        ? [{ revision: 1, kind: 'campaign' }]
        : [],
    exec,
    transaction: async (run: (tx: Database) => Promise<unknown>) => run(db as unknown as Database),
  }
  app.setErrorHandler((error, _req, reply) =>
    reply
      .code(error instanceof ApiError ? error.statusCode : 500)
      .send({ code: error instanceof ApiError ? error.code : 'internal' }),
  )
  library(
    app,
    db as unknown as Database,
    { requireUser: async () => ({ id: 'user' }) } as unknown as ReturnType<typeof authentication>,
  )
  const response = await app.inject({
    method: 'PUT',
    url: `/api/library/${randomUUID()}`,
    payload: {
      kind: 'campaign',
      name: 'Old save',
      revision: 1,
      operationId: randomUUID(),
      payload: unreadable,
      archived: false,
      deleted,
    },
  })
  return { response, exec }
}

it('deletes a save this version cannot read, without storing its contents', async () => {
  const { response, exec } = await put(true)
  expect(response.statusCode).toBe(200)
  const update = exec.mock.calls.find(([sql]) => sql.startsWith('UPDATE documents'))!
  expect(update[1]).toEqual(expect.arrayContaining(['{}', true]))
})

it('still rejects storing a save this version cannot read', async () => {
  const { response, exec } = await put(false)
  expect(response.statusCode).toBe(400)
  expect(response.json()).toEqual({ code: 'invalid_save' })
  expect(exec).not.toHaveBeenCalled()
})
