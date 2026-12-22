# 196 · Avezado y los rasgos elegidos

Grupo A. Un código estándar nuevo (09101), un título de nivel inicial 0, cinco mejoras y ninguna reedición. Las mejoras no se contabilizan como cartas adicionales.

## Hoja de mejoras

- Al adquirir la primera copia se eligen dos rasgos distintos. La compra sin mejoras usa la tarifa ordinaria de la campaña. El editor permite cambiarlos mientras se prepara el mazo. En campaña se conservan al comprar la segunda copia y al mejorar la carta.
- Cada Especialista completo añade un rasgo. La segunda mejora exige dos casillas y no concede el rasgo a mitad de camino. Si Refinar completa la mejora durante la partida, se elige el rasgo antes de guardar la casilla.
- Las entradas `trait:Nombre` valen cero en la hoja existente. Se comprueban contra el vocabulario de la referencia local. Los identificadores son comunes a ambos idiomas. Las etiquetas españolas incluyen el término inglés para distinguir traducciones coincidentes. Los guardados sin esta carta conservan su formato.

## Resolución

- Un comodín impreso y dos por cada rasgo elegido que coincida con el enemigo o la traición. No se repite el bono si el mismo rasgo aparece dos veces. Las pruebas de negociar requieren un objetivo identificable. Si hay varios enemigos indistinguibles, el motor no supone cuál es.
- Con Némesis se puede vincular la copia asignada al enemigo tras el éxito. Las pruebas posteriores contra ese enemigo reducen su dificultad en uno por copia vinculada.
- Curtido en los Mitos permite llevar la traición y la habilidad a la zona de victoria. No se crea el efecto persistente de El ojo de la verdad.
- Siempre preparado permite recuperar una copia del descarte al robar un encuentro con un rasgo elegido, como máximo una vez por ronda.

## Comprobaciones

Pruebas dirigidas de reglas, compra, registro, recarga, hojas EN/ES y huellas. [Imágenes locales](evidencias/lote196-imagenes.json). El importador de ArkhamDB no reconstruye los rasgos y rechaza las listas sin una hoja válida. Se puede crear el mazo en el editor local. Quedan pendientes las pruebas de cartas de encuentro cuyo origen no se identifique en el motor y la revisión visual de la interfaz.
