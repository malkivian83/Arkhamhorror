import { allCampaigns } from '@lcg/cards'
import { messages } from '@lcg/i18n'
import { expect, it } from 'vitest'

// Las claves se forman con el código, así que la prueba de claves literales no las ve.
it.each(['en', 'es'] as const)('toda campaña y todo escenario tienen nombre en %s', (locale) => {
  const { names, scenario } = messages[locale].campaign as unknown as Record<
    'names' | 'scenario',
    Record<string, string>
  >
  const missing = allCampaigns().flatMap((c) => [
    ...(names[c.id] ? [] : [c.id]),
    ...c.scenarios.filter((s) => !scenario[s.id]).map((s) => s.id),
  ])
  expect(missing).toEqual([])
})
