import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { STARTER_DECKS, investigatorCards, starterInvestigator, starterDeck } from '@lcg/cards'
import { allPlayerCardDefs } from '@lcg/engine'
import images from './cardImageManifest.json'
import narration from './cardNarrationManifest.json'

type Entry = { code: string; name: string; pack: string; classification: string }
function family(c: Entry) {
  if (c.code === '11068b') return 'Cara vinculada'
  if (c.pack === 'rcore') return 'Reedición'
  if (c.code === '89001') return 'Especial'
  if (c.code.startsWith('90')) return 'Paralelo'
  if (/^(98|99)/.test(c.code)) return 'Promoción'
  return 'Principal'
}
it('tracks investigator versions by code, characters by name and shared cards only once', async () => {
  const catalog = JSON.parse(
    readFileSync(
      new URL(
        '../../../../packages/cards/src/catalog/imports/3c8ee4b5d8100766/catalog.json',
        import.meta.url,
      ),
      'utf8',
    ),
  ).cards as Entry[]
  const source = catalog.filter((c) => c.classification === 'investigator')
  const profiles = investigatorCards()
  const decks = Object.keys(STARTER_DECKS).map((key) => ({ key, id: starterInvestigator(key).id }))
  const defs = allPlayerCardDefs().map((c) => c.code)
  for (const codes of [source.map((c) => c.code), profiles.map((i) => i.code), defs])
    expect(new Set(codes).size).toBe(codes.length)
  const byCode = new Map(profiles.map((i) => [i.code, i]))
  const registered = new Set(source.map((c) => c.code))
  const linked = new Set<string>()
  for (const { id } of decks) expect(byCode.has(id), id).toBe(true)
  for (const i of profiles) {
    expect(registered.has(i.code), i.code).toBe(true)
    const starters = decks.filter((d) => d.id === i.code)
    expect(starters.length, i.code).toBeGreaterThan(0)
    for (const code of i.signatures ?? []) {
      expect(defs, code).toContain(code)
      linked.add(code)
      for (const d of starters) expect(starterDeck(d.key), d.key).toContain(code)
    }
  }
  const main = source.filter((c) => family(c) === 'Principal')
  const names = new Set(main.map((c) => c.name))
  const available = new Set(source.filter((c) => byCode.has(c.code)).map((c) => c.name))
  const absent = [...names].filter((name) => !available.has(name))
  const rows = source.map((c) => {
    const i = byCode.get(c.code)
    const state = i
      ? 'Disponible'
      : available.has(c.name)
        ? 'Otra versión disponible'
        : 'Sin perfil'
    const langs = (['en', 'es'] as const).filter((l) => Object.hasOwn(images[l], c.code))
    return [
      c.code,
      c.name,
      c.pack,
      family(c),
      state,
      decks
        .filter((d) => d.id === c.code)
        .map((d) => d.key)
        .join(', '),
      (i?.signatures ?? []).join(', '),
      langs.join(', '),
      Object.hasOwn(narration, c.code) ? 'Sí' : '—',
    ].map((x) => x || '—')
  })
  const summary =
    [
      '# Seguimiento de investigadores',
      'Inventario 3c8ee4b5d8100766. Actualizar con `pnpm test investigator-tracking.test.ts -u` y revisar el cambio. La prueba ordinaria detecta diferencias.',
      '- ' +
        profiles.length +
        ' perfiles registrados y ' +
        decks.length +
        ' mazos iniciales. ' +
        available.size +
        ' nombres disponibles en total.\n- ' +
        main.filter((c) => byCode.has(c.code)).length +
        ' de ' +
        main.length +
        ' versiones principales disponibles. Faltan ' +
        main.filter((c) => !byCode.has(c.code)).length +
        ' códigos.\n- ' +
        absent.length +
        ' de ' +
        names.size +
        ' personajes principales sin ninguna versión jugable.\n- ' +
        linked.size +
        ' códigos distintos de exclusivas y debilidades declaradas en los perfiles.',
      'Se cuenta una vez cada nombre original del catálogo. Las versiones usan su código propio. La imagen indica presencia en el manifiesto por idioma y el audio solo indica narración de carta. El registro no acredita una revisión manual de todas las reglas.',
      '## Personajes principales sin versión jugable',
      absent.sort().join(', ') + '.',
      '## Catálogo por código',
      [
        '| Código | Nombre | Producto | Grupo | Estado | Mazos | Cartas asociadas | Imagen | Audio |',
        '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
        ...rows.map((r) => '| ' + r.join(' | ') + ' |'),
      ].join('\n'),
    ].join('\n\n') + '\n'
  await expect(summary).toMatchFileSnapshot(
    '../../../../docs-proyecto/seguimiento-investigadores.md',
  )
})
