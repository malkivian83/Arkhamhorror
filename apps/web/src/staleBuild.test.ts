import { beforeEach, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { isLoadFailure, mayReload, screenUnavailable, watchStaleBuild } from './staleBuild'

const failure = () =>
  Promise.reject(new TypeError('Failed to fetch dynamically imported module: x'))
beforeEach(() => {
  const data = new Map<string, string>()
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  })
  screenUnavailable.value = false
})

it('recarga una vez en la dirección pedida y, si vuelve a fallar, avisa', async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: {} },
      { path: '/decks', component: failure },
    ],
  })
  const load = vi.fn()
  watchStaleBuild(router, load)
  await router.push('/')
  await router.push('/decks?a=1').catch(() => undefined)
  expect(load).toHaveBeenCalledExactlyOnceWith('/decks?a=1')
  expect(screenUnavailable.value).toBe(false)
  await router.push('/decks').catch(() => undefined)
  expect(load).toHaveBeenCalledOnce()
  expect(screenUnavailable.value).toBe(true)
})

it('no recarga por otros errores ni dos veces seguidas', () => {
  expect(isLoadFailure(new Error('error loading dynamically imported module'))).toBe(true)
  expect(isLoadFailure(new Error('Unable to preload CSS for /assets/a.css'))).toBe(true)
  expect(isLoadFailure(new Error('x is undefined'))).toBe(false)
  expect(mayReload(100_000)).toBe(true)
  expect(mayReload(110_000)).toBe(false)
  expect(mayReload(140_000)).toBe(true)
})
