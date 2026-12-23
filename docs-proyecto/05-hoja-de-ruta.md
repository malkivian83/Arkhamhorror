# 05 · Hoja de ruta de Arkham Online

**16 de diciembre de 2026 · Plan de trabajo local**

El primer objetivo es **incorporar diez cartas y niveles de mejora relacionados con pruebas de habilidad**. Empezaría por las dos versiones de El dinero habla. Obligan a distinguir quién juega la carta, quién realiza la prueba y de quién se cuentan los recursos. Esa separación también sirve para Abnegación y para mostrar una explicación fiable en la mesa.

[Estado de los lotes](continuacion-importacion.md) · [Referencia de diciembre](15-referencia-2026-12-16.md) · [Índice por carta](15-referencia-2026-12-16.csv) · [Plan anterior](05-hoja-de-ruta-2026-10-20.md)

## Punto de partida

El corte corresponde al lote 194 sobre `fa989852`, incluidos los lotes locales 190–194. El [resumen de continuación](continuacion-importacion.md) mantiene el último resultado y los bloqueos. Las cifras de esta página sirven para medir el avance desde ese corte.

| Indicador | Situación al corte | Objetivo |
| --- | --- | --- |
| Códigos estándar del inventario | 1.432 de 1.530 jugables en local, 98 pendientes | Cero pendientes y ninguna impresión duplicada en la tienda |
| Investigadores | 25 perfiles pendientes, contados aparte | Cada perfil con mazo válido, exclusivas y preparación verificadas |
| Relaciones entre cartas pendientes | Ocho cartas con enlazadas y una con otra cara | Comprobar cantidades, destino y recuperación sin ofrecer las enlazadas en la tienda |
| Material de referencia | 97 módulos para 98 códigos y 17 archivos de pruebas específicos para 18 códigos | Cubrir cada regla con pruebas propias, incluidas las que carecen de ejemplo externo |

## Orden de trabajo

| Prioridad | Entrega | Cuándo se da por terminada |
| --- | --- | --- |
| 1 · Ahora | Cartas, motor y revisión de reglas | Los nueve grupos pasan las comprobaciones de cada lote. El inventario identifica por separado cualquier bloqueo que siga abierto. |
| 2 · Al desbloquear cada mecánica | Investigadores y mazos | Un perfil se puede elegir, importar, preparar y mejorar sin perder sus restricciones al recargar la campaña. |
| 3 · Entre lotes estables | Claridad de la mesa y diagnóstico | Un jugador puede entender una decisión, encontrar la carta que busca y reproducir un problema sin revelar información privada. |
| 4 · Antes de ampliar el catálogo de campañas | Terminar rutas parciales y comprobar la experiencia compartida | Hay recorridos reproducibles hasta una resolución y la misma contabilidad de experiencia en local y online. |
| 5 · Después de medir el uso | Práctica, ayuda al construir mazos y accesibilidad | Cada mejora resuelve uno de los casos de uso descritos abajo y se puede desactivar sin afectar a la partida. |

La protección de partidas guardadas y la corrección de fallos que impidan jugar tienen prioridad en cualquier fase. Las ideas de producto quedan como propuestas. La planificación no autoriza publicar cambios.

## 1 · Cartas y motor

### Antes del próximo lote · Reglas 1.2

**Revisión local del [Grimorio 1.2](reglas/Arkham-Grimoire-v1.2-web.pdf), posterior al lote 194.** La página 42 distingue las ediciones anteriores a 2026. Para esas cartas se mantiene la FAQ de su edición.

- [x] Páginas 4 y 24. Las habilidades de los actos y planes actuales ya figuran entre las fuentes de activación.
- [x] Páginas 6 y 19. El motor admite Sangre y Depredador. Las pruebas cubren revelaciones encadenadas, sellado, límites, liberación y elección de presa. La campaña Children of Blood y sus cartas específicas siguen fuera de esta entrega.
- [x] Páginas 13 y 42. La debilidad de Marie restringe a quien cura el daño. Refugio oculto ofrece obligatoriamente el beneficio y cada jugador puede pasar. Daniela 12001 puede omitir el daño del signo arcano y su reacción solo cubre la primera acción. Revisados también los textos de Miguel en español.
- [x] La partida de Spreading Flames con semilla 278 reproduce las 245 decisiones previas a las dos elecciones nuevas de Daniela. Si falla la reproducción normal, solo se recupera una partida sin Tabú cuando las reglas antiguas reproducen exactamente el estado guardado. En ese caso el historial de deshacer comienza en el punto recuperado. Las partidas compatibles mantienen su historial. No se modificaron partidas personales.

- [x] La [lista opcional de Tabú 1.2](reglas/AHC-Grimoire-1.2-Taboo-Cards-web.pdf) se elige por investigador al preparar una campaña local o incorporar un sustituto. La elección se conserva en equipos mixtos. Los guardados sin ella mantienen el modo normal. Quedan fuera el selector en línea y Chosen of Zburamoarte, de Children of Blood.
- [x] Scrape By (12082) conserva el nivel 1 y el margen cero. Con Tabú cuesta 3 PX en el mazo inicial y la tienda. El cálculo de mejoras comparte el recargo, aunque no hay otro nivel de este título para probar el intercambio. Glassing (60563) pierde Rápido, Por la puerta (60370 y 60373) pierde el comodín y Marcus (60362 y 60375) puede agotarse en lugar de recibir horror.

### Primera entrega propuesta · Grupo A

- [x] **[El dinero habla (0 y 2)](195-pruebas-habilidad.md).** Probadas la reserva dinámica de quien juega el evento, la ayuda a distancia, el robo, el redondeo, los comodines, los iconos que dejan de contribuir y la recarga.
- [x] **Abnegación y El ojo de la verdad.** El ejecutor conserva la prueba cuando su compañero asume el fallo. Se distingue la copia vinculada en victoria de otras del mismo título.
- [x] **[Avezado](196-avezado.md).** La hoja conserva los rasgos de ambas copias. Especialista añade una elección por mejora completada y cada rasgo coincidente cuenta una vez. Reutilizar la hoja en el grupo D.
- [x] **Escrito en las estrellas.** Se asigna la copia descartada en cada prueba válida del turno. Si sale del descarte por otro efecto no se hereda el permiso.
- [x] **[Sexto sentido, Tirador de primera e Inspiración esotérica (0 y 1)](197-efectos-revelacion.md).** Probados los cambios de habilidad, la doble investigación y la cancelación o repetición de efectos místicos al revelar fichas.
- [x] **Regresión del lote 194.** Probados el descarte de Barricada al salir un compañero y el pago de un Juramento con otra copia sin agotar la primera. Bolsillo oculto muestra la asignación del motor en la mesa.

Completados los diez códigos de A, quedan **88** del inventario de partida. El siguiente es el grupo B.

### Grupo B, en curso

- [x] **[Eventos que se juegan de nuevo](198-eventos-repetidos.md).** Resueltos 05235, 05279, 05320, 10035, 10061 y 10128. El destino de cada evento queda ligado a su jugada.
- [ ] **Cartas con debilidades enlazadas.** Faltan 06018, 06024, 06282, 06330, 10038 y 10062 con sus vinculadas 06019, 06025, 06283, 06331, 10039 y 10063.

### Grupos siguientes

| Grupo | Mecánica compartida | Caso que debe quedar cubierto |
| --- | --- | --- |
| B | Cartas enlazadas, descarte y repetición de eventos | Repetir un evento y vincular solo la copia correcta. Respetar las tres copias físicas de 06019 y 06331. Reutilizar 10045, ya registrada. |
| C | Prevención, curación y cancelaciones | Resolver daño y horror simultáneos sin duplicar efectos. Para 05021 comparar saldos de uno, dos y tres recursos. |
| D | Trece personalizables restantes tras Avezado | Guardar selecciones, experiencia invertida y combinaciones de mejoras. Recargar una partida anterior y volver a abrir la hoja de mejora. |
| E | Enemigos, lugares, espacios y efectos temporales | Restaurar el texto al final de fase. Ignorar Distante solo durante el ataque concedido. Preservar fichas y vínculos al apartar un enemigo. |
| F | Búsqueda, préstamos y juego desde otras zonas | Separar propietario, controlador y pagador. Al cancelar, devolver cada carta a su zona sin exponer manos ajenas. |
| G | Ataques, costes y apoyos que cambian de zona | Comprobar el último uso, los efectos tras derrotar al enemigo y el destino del apoyo en éxito y fallo. |
| H | Fases, acciones adicionales, pagos alternativos y fichas | Al omitir o repetir un paso, conservar los límites por turno y ronda. Reanudar una elección pendiente sin repetir el coste. |
| I | Preparación, identidad y experiencia de campaña | Conservar las elecciones de compra y los límites por campaña. Restaurar el perfil original al terminar un efecto temporal. |

Los grupos organizan el trabajo por dependencia principal. Se pueden reunir varios en una entrega de 30–50 cartas si comparten infraestructura y pruebas. Si requieren reglas distintas, conviene avanzar en bloques de 10–20 y mantener abierto el lote hasta completar al menos cinco variantes nuevas mientras queden suficientes cartas viables. Las reediciones se cuentan aparte.

### Distribución de los 98 códigos

Cada código figura en un solo grupo. Consultar el [CSV de referencia](15-referencia-2026-12-16.csv) por código para ver título, nivel, vínculos y rutas. Antes de empezar, excluir lo ya implementado desde este corte. Borrado mental 01068 y 01568 comparten módulo y cuentan como una sola variante si se confirma su equivalencia.

| Grupo | Códigos | Identificadores |
| --- | ---: | --- |
| A | 10 | `05029` `08054` `06157` `06325` `09101` `08034` `05322` `60327` `05033` `60420` |
| B | 12 | `06018` `06024` `06282` `06330` `10035` `10038` `10061` `10062` `05235` `10128` `05320` `05279` |
| C | 11 | `05021` `05032` `05280` `07189` `11071` `09056` `09058` `09123` `03310` `06156` `08064` |
| D | 13 | `09041` `09040` `09042` `09059` `09060` `09061` `09079` `09080` `09081` `09100` `09021` `09022` `09023` |
| E | 13 | `01068` `01568` `50008` `02031` `10050` `09073` `04270` `09089` `11124` `07310` `11075` `09087` `11058` |
| F | 13 | `02115` `03149` `05231` `05319` `08051` `08055` `10026` `10049` `10070` `10080` `10113` `11116` `11125` |
| G | 12 | `04104` `05230` `09029` `10110` `10117` `11022` `11023` `11032` `11051` `11062` `11064` `11114` |
| H | 8 | `02305` `03311` `06329` `07019` `07262` `08070` `11079` `11108` |
| I | 6 | `04106` `05196` `11068a` `11076` `11080` `54013` |

### Cierre de cada lote

1. Contrastar texto EN/ES, reglas y erratas. Utilizar la referencia para encontrar interacciones y diseñar casos propios. Si hay discrepancias, documentar la decisión y el caso que la demuestra.
2. Probar el efecto principal, una restricción y las diferencias entre niveles. Reutilizar pruebas parametrizadas. Al cambiar una regla común, incluir las cartas anteriores que dependen de ella.
3. Verificar catálogo, compra, mazo, vínculos y presentación. Al cambiar estado persistente, guardar durante una decisión, recargar y comparar el resultado con una ejecución continua.
4. Agrupar formato, lint, tipos y pruebas comunes al final. Registrar duración y alcance para detectar comprobaciones duplicadas. Actualizar el changelog EN/ES y el resumen de continuación con los recuentos separados.

## 2 · Investigadores por dependencias

- [ ] **Charlie y Carson.** Resolver sus opciones de clase y comprobar que el editor, la importación y la tienda aceptan las mismas cartas al crear y mejorar el mazo.
- [ ] **Preston.** Separar la reserva personal de los recursos disponibles para pagar. Usar El dinero habla como prueba de que ambos conceptos se distinguen.
- [ ] **Resto de perfiles.** Agrupar por mecánica disponible. Seguir la [guía de importación de listas](59-guia-importar-lista-arkhamdb.md) y cruzar las exclusivas y debilidades con el inventario antes de añadirlas. Registrar por separado perfiles, cartas nuevas y cartas reutilizadas.

Para cerrar un perfil, jugar su preparación, habilidad, signo arcano y debilidad. Probar una mejora legal, una rechazada y una recarga. Verificar el funcionamiento con otro investigador cuando la habilidad afecte al grupo.

## 3 · Mejoras de mesa y diagnóstico

| Mejora | Qué verá el jugador | Criterio de aceptación |
| --- | --- | --- |
| **¿Por qué no puedo jugarla?** | Al tocar una carta propia, se muestra el requisito que falta y qué lo origina. | Distingue coste, ventana, objetivo y espacio. El motivo procede del mismo cálculo que habilita la acción y respeta la información oculta. |
| **Origen de la prueba** | Ampliar el [desglose existente](../apps/web/src/components/SkillTestPanel.vue) para explicar sustituciones. Por ejemplo, «El dinero habla usa tus 7 recursos. La base de la prueba de tu compañero pasa a 3». | Al cambiar una aportación se recalcula el total y coincide con el motor, incluso en una prueba de recursos. |
| **Buscador en elecciones largas** | Filtrar por texto, rasgo y tipo, con subtítulo, nivel y zona visibles. | Dos cartas homónimas siguen enviando la opción original tras ordenar o filtrar. Se puede elegir con teclado. |
| **Reanudar sin perder el hilo** | Al volver, un resumen de ronda, turno, objetivo visible, cambios recientes y decisión pendiente. | Reabrir tras una interrupción devuelve el control a quien debía decidir sin ejecutar otra acción ni mostrar cartas privadas. |
| **Compartir una incidencia** | Elegir entre relato legible EN/ES y diagnóstico técnico con vista previa. | Reutilizar la [reproducción de sesiones](../packages/saves/src/session.ts). Mantener el diagnóstico íntegro en local y permitir exportar un relato filtrado por jugador. Nada se envía automáticamente. |

## 4 · Campañas y juego online

1. **Cerrar el siguiente tramo del Valle de la Cicuta.** La [definición actual](../packages/cards/src/hemlock-vale/definition.ts) ya incluye La segunda tarde. La noche más larga figura en la ruta sin constructor jugable. Empezar por la [entrega 7c](165-la-fiesta-del-valle-de-la-cicuta.md), probar la ruta alternativa de esa noche y continuar con el tercer día y las resoluciones.
2. **Revisar las campañas por recorrido.** Para cada una, distinguir escenarios jugables, transiciones, interludios, finales y revisión manual. Conservar como regresión las siete victorias de [La Gala](18-auditoria-cierre-la-gala.md). Mantener separadas la aceptación visual, la escucha de [Confines](106-confines-de-la-tierra.md) y la revisión en teléfono físico.
3. **Historias secundarias.** Extraer el coste y la disponibilidad de Carnevale a un cálculo compartido por selector, validación y cobro. Probar que cada investigador activo paga los tres puntos una sola vez y que una ruta que prohíbe historias secundarias no las ofrece.
4. **Continuidad online.** Sobre la [mesa compartida existente](74-campanas-online-y-mejoras.md), simular una desconexión durante una reacción y otra durante una compra. Tras reconectar, ambos jugadores deben ver el mismo resultado público, mantener sus manos privadas y recuperar una sola decisión válida.

## 5 · Ideas para probar después

- **Mesa de práctica.** Ensayar una mano inicial, una ronda o una interacción en una copia local aislada. Salir del ensayo debe dejar intactos la campaña, la bolsa, el historial y la experiencia. Empezar por una situación guiada de cooperación.
- **Planificador de mejoras para el grupo.** Probar rutas de gasto de experiencia sin comprar todavía. Comparar dos planes y avisar si una retirada invalida otro requisito del mazo. Validar de nuevo al confirmar.
- **Informe de compatibilidad de mazos.** Llevar a la pantalla de importación los resultados del [comprobador de listas](59-guia-importar-lista-arkhamdb.md). Separar cartas jugables, impresiones equivalentes, exclusivas ya incluidas y reglas pendientes. Mostrar alternativas legales sin sustituir cartas por cuenta propia.
- **Modo de lectura tranquila.** Ofrecer texto ampliado, símbolos acompañados de palabras, menos movimiento y foco visible. Poder resolver una prueba completa con teclado y sin depender solo del color.

## Seguimiento

Medir códigos pendientes, perfiles completos, rutas reproducibles, tiempo de verificación por lote y errores reproducibles aún abiertos. Tomar la primera medición de duración antes de fijar un objetivo de rendimiento. Si el mismo error aparece en varias cartas, priorizar la regla común y conservar un caso de regresión.

Las comprobaciones de publicación y operación se mantienen en la [guía de despliegue](23-despliegue-plesk.md). El estado local de esta hoja no acredita un despliegue.
