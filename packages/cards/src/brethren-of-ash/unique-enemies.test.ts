// RR Unique: the player card is discarded as the scenario card with its title enters play.
import { playerCardDef } from '@lcg/engine'
import { ghoul, spawnAt } from '@lcg/engine/testing'
import { expect, it } from 'vitest'
import { game, me, run, withAsset } from '../dunwich-pilot/testing'
import '../index'

it.each(['03112', '06324'])('%s leaves play when the enemy with its title spawns', (code) => {
  const s = withAsset(withAsset(game(), code), '01018')
  const other = run(s, spawnAt('A', ghoul, null))
  expect(other.assets[code]).toBeDefined()
  const after = run(s, spawnAt('A', { ...ghoul, name: playerCardDef(code)!.name }, null))
  expect(after.assets[code]).toBeUndefined()
  expect(after.assets['01018']).toBeDefined()
  expect(me(after).discard).toContain(code)
})
