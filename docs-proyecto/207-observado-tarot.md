# 207 · Observado y el mazo de Tarot

Observado (54013), última carta estándar pendiente. Una carta nueva y ninguna reedición. Usa las 22 cartas de Tarot de Regreso a El círculo roto, siempre del derecho.

## Fuente

Los textos se leyeron en los escaneos EN/ES de las 22 cartas, en el mismo servidor de imágenes que usa [import-card-images](../scripts/import-card-images.mjs) (`tarot/tarot-0.jpg` a `tarot-21.jpg` y su versión en `es/`). Manda el texto impreso sobre la implementación de la referencia, que difiere en:

- **Cartas II a V:** la bonificación es para la primera prueba de cada ronda, no de cada turno.
- **El Sol:** las 2 acciones son para el primer turno del investigador, no para la primera ronda.
- **El Mundo:** exige no haber sido derrotado.

Las descripciones de la mesa adaptan el texto a «tú», porque Observado hace que los demás ignoren la carta.

## Decisiones y límites

- Al entrar Observado, antes de recursos y mano inicial, se sacan 3 cartas al azar y se elige 1. La elección se repite en cada partida.
- **La Torre** retira la debilidad antes de robar la mano inicial. El mazo de la campaña no cambia.
- **La Luna** se ofrece al necesitar una carta con el mazo vacío. Si se acepta no hay horror por agotar el mazo. Si se rechaza, no vuelve a ofrecerse.
- **La Rueda de la Fortuna** necesita un acto en juego y vale una vez por cada acto.
- **La Justicia** mira el último plan de cada mazo de Plan.
- **El Loco y El Mundo** también valen al retirarse. El Mundo se resuelve al acabar la partida, antes de los traumas que dé la resolución.
- El lado del revés y las lecturas de Tarot para todo el grupo quedan fuera.

## Comprobaciones

Cada carta de Tarot tiene prueba de su efecto y se elige en una partida real con guardado. También compra, límite, catálogo, huellas y textos EN/ES. El inventario queda sin códigos estándar pendientes. Queda pendiente la revisión visual de la elección y del texto en la mesa.
