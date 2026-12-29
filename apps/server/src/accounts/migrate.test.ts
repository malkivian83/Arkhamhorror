import { expect, it } from 'vitest'
import { Database, migrate, migrationFiles } from './database'

/** MySQL where every ALTER was already applied but its version was never recorded. */
function interrupted(existing: string[]) {
  const recorded: number[] = []
  const connection = {
    query: async (sql: string) => {
      if (sql.includes('GET_LOCK')) return [[{ acquired: 1 }]]
      if (/ALTER TABLE/.test(sql))
        throw Object.assign(new Error('duplicate'), { code: 'ER_DUP_FIELDNAME' })
      return [[]]
    },
    execute: async (sql: string, values: (string | number)[]) => {
      if (sql.startsWith('INSERT INTO schema_migrations')) recorded.push(Number(values[0]))
      if (sql.includes('information_schema'))
        return [existing.includes(values.join('.')) ? [{ 1: 1 }] : []]
      return [[]]
    },
    release: () => {},
  }
  const db = new Database({ getConnection: async () => connection } as never)
  return { db, recorded }
}

const added = [
  'account_tokens.password_hash',
  'online_lobbies.updated_at',
  'online_lobbies.online_lobbies_updated',
]

it('resumes a migration interrupted after its ALTER and before being recorded', async () => {
  const { db, recorded } = interrupted(added)
  await migrate(db)
  expect(recorded).toEqual([1, 2, 3, 4, 5, 6])
})

it('does not record an ALTER when part of what it adds is missing', async () => {
  const { db, recorded } = interrupted(added.slice(0, 2))
  await expect(migrate(db)).rejects.toThrow('duplicate')
  expect(recorded).toEqual([1, 2, 3, 4, 5])
})

it('accepts digits in migration names and rejects misnamed files instead of skipping them', () => {
  expect(migrationFiles(['007_taboo_2026.sql', 'README.md', '001_accounts.sql'])).toEqual([
    '001_accounts.sql',
    '007_taboo_2026.sql',
  ])
  expect(() => migrationFiles(['7-new.sql'])).toThrow('7-new.sql')
})
