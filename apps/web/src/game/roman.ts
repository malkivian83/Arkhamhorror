const NUMERALS: [number, string][] = [
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
]

/** Número de escenario en romanos: hay campañas con más de diez etapas. */
export function roman(n: number): string {
  let rest = n
  let text = ''
  for (const [value, numeral] of NUMERALS) for (; rest >= value; rest -= value) text += numeral
  return text
}
