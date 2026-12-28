import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from './App.vue'
import './site-buttons.css'
import './styles/site.css'
import { detectAssets } from './game/assets'
import { i18n, localeReady } from './i18n'
import { router } from './router'
import { account, loadAccount } from './account/api'
import { discardLegacySaves, setStorageUser } from './account/storage'
import { initializeLibrary } from './account/library'
import { watchStaleBuild } from './staleBuild'

/** The texts are what failed to arrive, so this notice carries its own in both languages. */
function startFailed() {
  const notice = document.createElement('div')
  notice.setAttribute('role', 'alert')
  notice.style.cssText = 'max-width:32rem;margin:20vh auto;padding:0 24px;text-align:center'
  for (const [lang, text] of [
    ['es', 'No se ha podido cargar Arkham Online. Comprueba tu conexión y vuelve a intentarlo.'],
    ['en', 'Arkham Online could not be loaded. Check your connection and try again.'],
  ] as const) {
    const paragraph = document.createElement('p')
    paragraph.lang = lang
    paragraph.textContent = text
    notice.append(paragraph)
  }
  const retry = document.createElement('button')
  retry.type = 'button'
  retry.textContent = 'Reintentar · Retry'
  retry.addEventListener('click', () => location.reload())
  notice.append(retry)
  document.querySelector('#app')!.replaceChildren(notice)
}

watchStaleBuild(router)
discardLegacySaves()
await loadAccount()
setStorageUser(account.value.user?.id ?? null)
const [, texts] = await Promise.allSettled([initializeLibrary(), localeReady])

if (texts.status === 'fulfilled') {
  createApp(App).use(createPinia()).use(router).use(i18n).mount('#app')
  detectAssets()
} else startFailed()
