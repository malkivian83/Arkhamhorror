import { expect, it } from 'vitest'
import { wrapFocus } from './modal'

it('mantiene el foco dentro de la ventana al pasar de un extremo al otro', () => {
  const items = ['a', 'b', 'c']
  expect(wrapFocus(items, 'c', false)).toBe('a')
  expect(wrapFocus(items, 'a', true)).toBe('c')
  expect(wrapFocus(items, 'b', false)).toBeNull()
  expect(wrapFocus(items, 'b', true)).toBeNull()
  // Recién abierta, el foco está en la propia ventana.
  expect(wrapFocus(items, 'ventana', true)).toBe('c')
  expect(wrapFocus(items, 'ventana', false)).toBeNull()
  expect(wrapFocus([], 'ventana', false)).toBeNull()
})
