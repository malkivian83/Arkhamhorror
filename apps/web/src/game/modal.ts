import { onBeforeUnmount, onMounted, watch, type Ref } from 'vue'

const FOCUSABLE =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), audio[controls], [tabindex]:not([tabindex="-1"])'

/**
 * Dónde sigue el foco al pulsar Tab dentro de una ventana: `null` si el navegador
 * puede moverlo solo, o el elemento del otro extremo si iba a salirse.
 */
export function wrapFocus<T>(items: T[], active: T | null, backwards: boolean): T | null {
  const first = items[0]
  const last = items.at(-1)
  if (first === undefined || last === undefined) return null
  // Desde la propia ventana (recién abierta), hacia atrás se saldría de ella.
  if (backwards) return active === first || !items.includes(active as T) ? last : null
  return active === last ? first : null
}

/**
 * Ventana que no es un `<dialog>` nativo: recibe el foco al abrirse (la ventana, no
 * un botón, para no responder sin querer), lo retiene con Tab y lo devuelve al
 * cerrarse. Con `content`, también lo recupera al cambiar lo que muestra.
 */
export function useModalFocus(
  panel: Ref<HTMLElement | null>,
  options: { content?: () => unknown; escape?: () => void } = {},
) {
  let previous: HTMLElement | null = null

  function release() {
    if (previous?.isConnected && document.activeElement === document.body)
      previous.focus({ preventScroll: true })
    previous = null
  }

  watch(
    [panel, () => options.content?.()],
    ([element], [before]) => {
      if (element) {
        if (!before && document.activeElement instanceof HTMLElement)
          previous = document.activeElement
        element.focus({ preventScroll: true })
      } else if (before) release()
    },
    { flush: 'post' },
  )

  function onKey(event: KeyboardEvent) {
    const element = panel.value
    // Un diálogo nativo abierto encima atiende sus propias teclas.
    if (!element || event.defaultPrevented || document.querySelector('dialog[open]')) return
    if (event.key === 'Escape' && options.escape) {
      event.preventDefault()
      options.escape()
    } else if (event.key === 'Tab') {
      const active = document.activeElement
      if (!element.contains(active)) {
        event.preventDefault()
        element.focus()
        return
      }
      const next = wrapFocus(
        [...element.querySelectorAll<HTMLElement>(FOCUSABLE)],
        active as HTMLElement | null,
        event.shiftKey,
      )
      if (!next) return
      event.preventDefault()
      next.focus()
    }
  }
  onMounted(() => document.addEventListener('keydown', onKey))
  onBeforeUnmount(() => {
    document.removeEventListener('keydown', onKey)
  })
}
