/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { messages } from './index'

function keys(obj: object, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    typeof v === 'object' && v !== null ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  )
}

describe('i18n', () => {
  it('inglés y español tienen exactamente las mismas claves', () => {
    expect(keys(messages.es).sort()).toEqual(keys(messages.en).sort())
  })

  it('ningún texto está vacío', () => {
    const check = (value: unknown): void => {
      if (typeof value === 'string') expect(value.trim()).not.toBe('')
      else if (value && typeof value === 'object') Object.values(value).forEach(check)
    }
    for (const locale of [messages.en, messages.es]) {
      check(locale)
    }
  })

  // JSON.parse keeps the last duplicate silently: a text once hid a whole block this way.
  it('ninguna clave está repetida dentro del mismo bloque', () => {
    for (const file of ['en.json', 'es.json']) {
      const blocks: Set<string>[] = []
      const repeated: string[] = []
      const text = readFileSync(new URL(file, import.meta.url), 'utf8')
      for (const [token, key] of text.matchAll(/"((?:[^"\\]|\\.)*)"\s*:|"(?:[^"\\]|\\.)*"|[{}]/g)) {
        if (token === '{') blocks.push(new Set())
        else if (token === '}') blocks.pop()
        else if (key !== undefined) {
          if (blocks.at(-1)!.has(key)) repeated.push(key)
          blocks.at(-1)!.add(key)
        }
      }
      expect(repeated, file).toEqual([])
    }
  })

  it('existen los textos que el código nombra de forma literal', () => {
    const root = fileURLToPath(new URL('../../../', import.meta.url))
    const known = new Set(keys(messages.en))
    const missing = new Set<string>()
    for (const folder of ['packages/engine/src', 'packages/cards/src', 'apps/web/src'])
      for (const file of readdirSync(root + folder, { recursive: true, encoding: 'utf8' })) {
        if (!/\.(ts|vue)$/.test(file) || /(\.test|testing)\.ts$/.test(file)) continue
        const source = readFileSync(`${root}${folder}/${file}`, 'utf8')
        for (const [, literal, called] of source.matchAll(
          /'((?:choice|prompt|action|ability)\.[\w.]*\w)'(?!\s*\+)|\bt\(\s*'(\w+\.[\w.]*\w)'(?!\s*\+)/g,
        )) {
          // Components with their own messages use keys without a dot; prefixes are followed by "+".
          const key = (literal ?? called)!
          if (!known.has(key)) missing.add(`${key} (${file})`)
        }
      }
    expect([...missing].sort()).toEqual([])
  })
})
