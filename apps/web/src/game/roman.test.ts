import { allCampaigns } from '@lcg/cards'
import { expect, it } from 'vitest'
import { roman } from './roman'

it('numera todas las etapas de la campaña más larga', () => {
  const longest = Math.max(...allCampaigns().map((c) => c.scenarios.length))
  expect(longest).toBeGreaterThan(10)
  const all = Array.from({ length: longest }, (_, n) => roman(n + 1))
  expect(all.slice(0, 15)).toEqual(
    'I II III IV V VI VII VIII IX X XI XII XIII XIV XV'.split(' ').slice(0, longest),
  )
})
