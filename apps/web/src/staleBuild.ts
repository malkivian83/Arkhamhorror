import { shallowRef } from 'vue'
import type { Router } from 'vue-router'

/**
 * A deploy replaces the hashed files, so a tab opened before it can no longer download the
 * screens it had not opened yet. The page reloads once at the wanted address; if that does not
 * help (no connection), a notice explains it instead of leaving the click without effect.
 */
export const screenUnavailable = shallowRef(false)

const KEY = 'lcg:stale-reload'
const AGAIN_AFTER = 30_000

export const isLoadFailure = (error: unknown) =>
  /dynamically imported module|importing a module script|unable to preload|loading (css )?chunk/i.test(
    error instanceof Error ? error.message : String(error),
  )

/** Whether this tab may reload now: never twice in a row for the same cause. */
export function mayReload(now = Date.now()): boolean {
  try {
    if (now - Number(sessionStorage.getItem(KEY) ?? 0) < AGAIN_AFTER) return false
    sessionStorage.setItem(KEY, String(now))
    return true
  } catch {
    // Without storage a reload could not be told from a loop.
    return false
  }
}

export function watchStaleBuild(
  router: Router,
  load: (path: string) => void = (path) => location.assign(path),
) {
  router.onError((error, to) => {
    if (!isLoadFailure(error)) return
    if (mayReload()) load(to.fullPath)
    else screenUnavailable.value = true
  })
  router.afterEach((_to, _from, failure) => {
    if (!failure) screenUnavailable.value = false
  })
}
