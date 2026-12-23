import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildApp } from '../app'
import type { AccountConfig } from './config'
import type { Database } from './database'
import type { SendMail } from './mail'

const config: AccountConfig = {
  databaseUrl: 'mysql://unused',
  origin: 'http://localhost:5173',
  production: false,
}
const address = 'owner@example.test'

/** The few statements that registration, verification and login use, in memory. */
function memory() {
  const users: { id: string; email: string; password_hash: string | null; verified: number }[] = []
  let tokens: { hash: string; user: string; purpose: string; password: string | null }[] = []
  const db = {
    rows: async (sql: string, args: unknown[] = []) => {
      if (sql.startsWith('SELECT * FROM users WHERE email'))
        return users.filter((u) => u.email === args[0]).map((u) => ({ ...u }))
      if (sql.startsWith('SELECT password_hash FROM account_tokens'))
        return tokens
          .filter((t) => t.user === args[0] && t.purpose === 'verify' && t.password)
          .map((t) => ({ password_hash: t.password }))
      if (sql.startsWith('SELECT user_id FROM account_tokens'))
        return tokens
          .filter((t) => t.hash === args[0] && t.purpose === args[1])
          .map((t) => ({ user_id: t.user }))
      return []
    },
    exec: async (sql: string, args: unknown[] = []) => {
      const a = args as string[]
      if (sql.startsWith('INSERT IGNORE INTO users') && !users.some((u) => u.email === a[1]))
        users.push({ id: a[0]!, email: a[1]!, password_hash: a[3]!, verified: 0 })
      if (sql.startsWith('INSERT INTO account_tokens'))
        tokens.push({ hash: a[0]!, user: a[1]!, purpose: a[2]!, password: a[4] ?? null })
      if (sql.startsWith('UPDATE users SET verified = TRUE, password_hash = ?')) {
        const user = users.find((u) => u.id === a[1])!
        if (!user.verified || !sql.includes('AND verified = FALSE'))
          Object.assign(user, { verified: 1, password_hash: a[0] })
      }
      if (sql.startsWith('DELETE FROM account_tokens WHERE user_id'))
        tokens = tokens.filter((t) => t.user !== a[0] || t.purpose !== a[1])
      return {}
    },
    transaction: async (run: (tx: Database) => Promise<unknown>) => run(db as unknown as Database),
  }
  return { db: db as unknown as Database, users }
}

let app: Awaited<ReturnType<typeof buildApp>> | undefined
afterEach(async () => {
  await app?.close()
  app = undefined
})

async function start() {
  const { db, users } = memory()
  const sendMail = vi.fn<SendMail>(async () => {})
  app = await buildApp({ config, db, sendMail })
  const post = (url: string, payload: object, origin = config.origin) =>
    app!.inject({ method: 'POST', url, headers: { origin }, payload })
  const register = (password: string) =>
    post('/api/auth/register', { email: address, name: 'Owner', password })
  const login = async (password: string) =>
    (await post('/api/auth/login', { email: address, password })).statusCode
  const verifyLatest = () => {
    const link = sendMail.mock.calls.at(-1)![0].text.match(/token=([\w-]+)/)![1]!
    return post('/api/auth/verify-email', { token: link })
  }
  return { post, register, login, verifyLatest, users }
}

describe('API protections', () => {
  it.each(['/api/auth/login', '/%61pi/auth/login', '/ap%69/auth/login'])(
    'checks the origin and limits attempts on %s',
    async (url) => {
      const { post } = await start()
      const body = { email: address, password: 'wrong' }
      expect((await post(url, body, 'https://elsewhere.test')).statusCode).toBe(403)
      const codes = []
      for (let n = 0; n < 12; n++) codes.push((await post(url, body)).statusCode)
      expect(codes.filter((c) => c === 429).length).toBeGreaterThanOrEqual(2)
      expect(codes[0]).toBe(401)
    },
  )

  it('counts encoded and plain addresses together', async () => {
    const { post } = await start()
    const body = { email: address, password: 'wrong' }
    for (let n = 0; n < 10; n++) await post('/api/auth/login', body)
    expect((await post('/%61pi/auth/login', body)).statusCode).toBe(429)
  })

  it('has no anonymous socket endpoint', async () => {
    await start()
    const address = await app!.listen({ host: '127.0.0.1', port: 0 })
    const closed = await new Promise<string>((resolve) => {
      const socket = new WebSocket(address.replace('http', 'ws') + '/api/ws')
      socket.onopen = () => resolve('open')
      socket.onerror = () => resolve('refused')
    })
    expect(closed).toBe('refused')
    expect((await app!.inject('/api/health')).statusCode).toBe(200)
  })
})

describe('email verification', () => {
  it('keeps the password of a single registration, also through a resent link', async () => {
    const { post, register, login, verifyLatest } = await start()
    await register('the-owner-password')
    await post('/api/auth/resend-verification', { email: address })
    expect((await verifyLatest()).statusCode).toBe(200)
    expect(await login('the-owner-password')).toBe(200)
  })

  it.each([false, true])(
    'keeps no password when several people registered the address (resent: %s)',
    async (resent) => {
      const { post, register, login, verifyLatest, users } = await start()
      await register('someone-elses-password')
      await register('the-owner-password')
      if (resent) await post('/api/auth/resend-verification', { email: address })
      expect((await verifyLatest()).statusCode).toBe(200)
      expect(users[0]).toMatchObject({ verified: 1, password_hash: null })
      expect(await login('someone-elses-password')).toBe(401)
    },
  )
})
