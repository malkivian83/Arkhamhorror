# Documentación del proyecto propio

Plataforma web propia para jugar a **Arkham Horror: El Juego de Cartas (LCG)**,
tomando como referencia de estudio el proyecto `halogenandtoast/ArkhamHorror`
(código público en GitHub pero **sin licencia**; copia local actual en `D:\referencia\ArkhamHorror-main`, fuera de este repositorio).

## Por dónde empezar

- **Plan de producto.** La [hoja de ruta de diciembre](05-hoja-de-ruta.md) ordena el trabajo de cartas, investigadores, mesa, campañas y juego online. El [plan de octubre](05-hoja-de-ruta-2026-10-20.md) conserva los hitos iniciales.
- **Trabajo en curso.** Consultar el [último lote y sus bloqueos](continuacion-importacion.md) y el [índice de la referencia por código](15-referencia-2026-12-16.csv).
- **Campañas.** Ver el [cierre local de Brethren of Ash](17-version-estable-brethren-of-ash.md), las [siete victorias reproducibles de La Gala](18-auditoria-cierre-la-gala.md) y la [ruta del Valle de la Cicuta](165-la-fiesta-del-valle-de-la-cicuta.md).
- **Plataforma.** Consultar [cuentas y biblioteca](22-implementacion-cuentas-mysql.md), [campañas online](74-campanas-online-y-mejoras.md) y [despliegue en Plesk](23-despliegue-plesk.md).

| # | Documento | Contenido |
|---|---|---|
| 01 | [Informe técnico del programa original](01-informe-tecnico.md) | Qué es, cómo está construido, cifras, puntos fuertes y débiles |
| 02 | [Aspectos legales y de propiedad intelectual](02-aspectos-legales.md) | **Leer antes de nada.** Licencia, Fantasy Flight Games, imágenes |
| 03 | [Cambios necesarios para una versión propia](03-cambios-necesarios.md) | Inventario de todo lo que hay que quitar, sustituir o regenerar |
| 04 | [Arquitectura propuesta](04-arquitectura-propuesta.md) | Cómo construir nuestro propio programa |
| 05 | [Hoja de ruta](05-hoja-de-ruta.md) | Prioridades de producto, nueve grupos de cartas, dependencias y criterios de cierre |
| 06 | [Convenciones de desarrollo](06-convenciones.md) | Repositorio, ramas, estilo, tests, idiomas (solo EN/ES) |
| 07 | [Decisiones y cuestiones abiertas](07-dudas-abiertas.md) | Registro actualizado de decisiones, estado observado y cuestiones aún abiertas |
| 08 | [El motor de reglas](08-motor.md) | Cómo funciona, qué reglas están implementadas y qué falta |
| 09 | [Spreading Flames](09-spreading-flames.md) | Análisis del primer escenario: cartas, mecánicas necesarias y datos que faltan |
| 10 | [Funcionalidades de la mesa](10-funcionalidades-mesa.md) | Comparación con el proyecto de referencia y orden de trabajo |
| 11 | [Smoke and Mirrors](11-smoke-and-mirrors.md) | Escenario II: preparación, sospechosos y códex, reglas nuevas y resoluciones |
| 12 | [Queen of Ash](12-queen-of-ash.md) | Escenario III: alcantarillas, Elokoss, conexiones que cambian y resoluciones |
| 13 | [Añadir campañas](13-anadir-campanas.md) | Piezas genéricas para nuevas campañas, escenarios y cartas |
| 14 | [La gala del ecuador del invierno](14-la-gala.md) | Escenario independiente: facciones, Invitados, Joya y puntuación |
| 14 | [Propuesta de mesa móvil](diseno-movil/README.md) | Mano visible, navegación inferior y paneles sobre el mapa |
| 15 | [Auditoría funcional de la referencia — 17/10/2026](15-auditoria-referencia-2026-10-17.md) | Ingeniería inversa, 110 oportunidades, inventario de contenido y prioridades para juego local; [backlog CSV](15-backlog-referencia-2026-10-17.csv) |
| 15 | [Revisión de la referencia de diciembre](15-referencia-2026-12-16.md) | [Índice de 98 códigos](15-referencia-2026-12-16.csv), pruebas, discrepancias y funciones aprovechables |
| 16 | [Auditoría de cierre de Brethren of Ash](16-auditoria-cierre-brethren-of-ash.md) | Cierre local y aceptación ampliada: dos campañas en normal, Smoke completo, Queen R1/R2/R3, Masivo, costes y recorrido de interfaz; prueba en teléfono físico pendiente. [Matriz de cartas](16-matriz-cartas-cierre.csv). |
| 17 | [Base estable de Brethren of Ash](17-version-estable-brethren-of-ash.md) | Evidencia conservada, etiqueta de versión y protocolo pendiente para teléfono físico. |
| 18 | [Auditoría de cierre de La Gala](18-auditoria-cierre-la-gala.md) | Fases 1–3 completadas: 20 de 21 trabajos; contratos principales de 62 códigos, respaldo EN/ES y persistencia especial. Pendientes victorias completas, interfaz y publicación. [Matriz](18-matriz-la-gala.csv). |
| 19 | [Avance visual de actos y planes](19-avance-visual-actos.md) | Cartas y efectos automáticos por pasos, aceptación obligatoria, guardado de la lectura y comprobación en Brethren y La Gala. |
| 20 | [Miniaturas nítidas de la mano](20-miniaturas-mano.md) | Miniaturas locales a tamaño estable, ampliación con el original y generación reproducible. |
| 21 | [Cuentas y guardado en servidor](21-cuentas-y-guardado-en-servidor.md) | Informe histórico de diseño previo a la implementación del documento 22. |
| 22 | [Implementación de cuentas y MySQL](22-implementacion-cuentas-mysql.md) | Registro, Google, bibliotecas privadas, sincronización, desarrollo local, despliegue y límites pendientes. |
| 23 | [Despliegue completo desde Plesk](23-despliegue-plesk.md) | Web y API, pnpm automático, migraciones, administrador y reinicio desde el panel, sin SSH. |
| 24 | [Importación masiva de cartas de jugador](24-importacion-masiva-cartas-jugador.md) | Comparación de fuentes, estudio de la referencia y ArkhamDB, proceso reproducible, límites del motor y plan de activación por lotes verificados. |
| 25 | [Primera importación del inventario de jugador](25-primer-inventario-cartas-jugador.md) | 1.983 registros, 86 paquetes, piloto de 104 cartas sin diferencias, herramienta reproducible y matriz de bloqueos; activación jugable pendiente. |
| 26 | [Primer lote jugable de cartas de jugador](26-primer-lote-jugable-cartas-jugador.md) | Siete cartas con comportamiento y pruebas, presentación EN/ES y mazos importados completos; [matriz de las 24 preseleccionadas](26-matriz-piloto-jugador.csv). |
| 27 | [Cierre del piloto de cartas de jugador](27-cierre-piloto-cartas-jugador.md) | 24 cartas verificadas; 17 añadidas, mecánicas nuevas y 1.855 registros restantes. |
| 28 | [Segundo lote de cartas de jugador](28-segundo-lote-cartas-jugador.md) | Tres incorporaciones, mejoras con experiencia y manifiesto separado; 1.852 registros restantes. |
| 29 | [Tercer lote de cartas de jugador](29-tercer-lote-cartas-jugador.md) | Cinco cartas de robo, recursos, pistas y curación; 32 incorporadas y 1.847 registros restantes. |
| 30 | [Cuarto lote: reediciones verificadas](30-cuarto-lote-reediciones.md) | 30 códigos, equivalencia mecánica auditada, 62 incorporados y 1.817 pendientes. |
| 31 | [Quinto lote: reacciones y permanentes](31-quinto-lote-reacciones-permanentes.md) | 25 reediciones con usos, identidad de eventos y permanentes; 87 incorporados y 1.792 pendientes. |
| 32 | [Sexto lote: fundamentos clásicos](32-sexto-lote-fundamentos-clasicos.md) | 34 registros, talentos y herramientas, Meat Cleaver completo y máximos por título; 1.758 pendientes. |
| 33 | [Asesinato en el hotel Excelsior](33-asesinato-excelsior.md) | Escenario independiente: Indicios, La verdad, las diez versiones de El verdadero culpable y lo nuevo del motor |
| 34 | [Séptimo lote: equipo y efectos directos](34-septimo-lote-equipo-y-efectos-directos.md) | 32 registros, armas y curación, búsquedas y corrección del daño al fallar; 1.726 pendientes. |
| 35 | [Octavo lote: reacciones y protección](35-octavo-lote-reacciones-y-proteccion.md) | Diez cartas o mejoras nuevas, cero reediciones; 82 novedades distintas acumuladas. |
| 36 | [Noveno lote: herramientas de combate](36-noveno-lote-herramientas-de-combate.md) | Ocho cartas o mejoras distintas, Represalia, munición y recarga; 90 novedades acumuladas. |
| 37 | [Décimo lote: compromiso condicionado](37-decimo-lote-compromiso-condicionado.md) | Seis habilidades distintas, restricciones propias y compartidas; 96 novedades acumuladas. |
| 38 | [Undécimo lote: iconos variables](38-undecimo-lote-iconos-variables.md) | Diez cartas o niveles distintos, iconos según el estado y presentación coherente; 106 novedades acumuladas. |
| 39 | [Duodécimo lote: habilidades de contexto](39-duodecimo-lote-habilidades-de-contexto.md) | Nueve cartas o niveles distintos, origen, enfrentamiento, resultado e interacción con Isabelle; 115 novedades acumuladas. |
| 40 | [Decimotercer lote: efectos de resultado](40-decimotercer-lote-efectos-de-resultado.md) | Seis cartas o niveles distintos, búsqueda, preparación, curación, evasión y compromiso sin iconos; 121 novedades acumuladas. |
| 41 | [Decimocuarto lote: modificadores de pruebas](41-decimocuarto-lote-modificadores-de-pruebas.md) | Cinco cartas o niveles distintos, dificultad, Alerta y Represalia temporales; 126 novedades acumuladas. |
| 42 | [Decimoquinto lote: resultados distribuidos](42-decimoquinto-lote-resultados-distribuidos.md) | Dos cartas o niveles distintos, distribución opcional de usos y evasión adicional; 128 novedades acumuladas. |
| 43 | [Decimosexto lote: habilidades de acciones básicas](43-decimosexto-lote-habilidades-de-acciones-basicas.md) | Tres cartas distintas, iconos y resultados adicionales solo en acciones básicas; 131 novedades acumuladas. |
| 44 | [Pete, Duke y su debilidad](44-investigador-ashcan-pete.md) | Sexto investigador, mazo inicial, reglas completas y recursos oficiales EN/ES de la referencia. |
| 45 | [Habilidades de evasión y movimiento](45-habilidades-de-movimiento.md) | Instinto de supervivencia 0/2 y Ágil; tres niveles distintos, movimiento opcional y momento de cierre de prueba. |
| 57 | [Bonos hasta el final de fase](57-bonos-hasta-final-de-fase.md) | Encyclopedia 0/2 y Keen Eye 0; duración por fase y ronda, acumulación y ventanas rápidas compartidas. |
| 58 | [Talentos permanentes](58-talentos-permanentes.md) | Cinco niveles nuevos con costes y límites revisados, compra y preparación de permanentes. |
| 59 | [Guía: importar una lista de ArkhamDB](59-guia-importar-lista-arkhamdb.md) | Diagnóstico con check-decklist, alcance, datos, motor, presentación, imágenes y pruebas para subir un investigador y sus cartas. |
| 60 | [Jenny Barnes y la lista Campaign-Breaker](60-investigador-jenny-barnes.md) | Lista 1179 jugable: seis códigos nuevos, coste X, ranuras restringidas por rasgo y daño simultáneo. |
| 61 | [Eventos encadenados](61-eventos-encadenados.md) | Drawn to the Flame, Emergency Cache 3 y Glory; encuentro y luego pistas, reparto de suministros y reacción tras derrotar. |
| 62 | [Ranuras restringidas por rasgo](62-ranuras-restringidas.md) | Bandolier 2, Sign Magick, Arcane Enlightenment, Familiar Spirit y Scientific Studies Grant; ranuras con varios rasgos. |
| 63 | [Eventos de acción básica de inicio](63-eventos-de-accion-basica-de-inicio.md) | 19 eventos distintos y 2 reediciones: combate, investigación y evasión con bono, reacciones rápidas y curación repartida. |
| 64 | [Apoyos sencillos](64-apoyos-sencillos-de-nivel.md) | 12 apoyos distintos y 4 reediciones: herramientas y armas con usos, aliados con bonos y capacidades rápidas. |
| 65 | [Aliados y objetos de apoyo](65-aliados-y-objetos-de-apoyo.md) | 9 apoyos distintos y 1 reedición con reacciones y bonos; daño al entrar en juego y enfrentarse sin ataques de oportunidad. |
| 66 | [Habilidades con trucos](66-habilidades-con-trucos.md) | 11 habilidades distintas y 2 reediciones: iconos según tus habilidades, acciones o ataques y retorno a la mano. |
| 67 | [Eventos de efecto directo](67-eventos-de-efecto-directo.md) | 13 eventos distintos y 1 reedición: fichas, daño, recursos, curación y perdición retirada de apoyos o investigadores. |
| — | [reglas/](reglas/README.md) | Dónde y cómo guardar los PDF de reglas |
| 84 | [El camino a Carcosa](84-camino-a-carcosa.md) | Base de campaña, bolsas y orden oficial; continuación con Se cierra el telón y dependencias pendientes. |
| 85 | [Pasos automáticos](85-pasos-automaticos.md) | Modal que muestra, paso a paso y con su motivo, lo que el juego resuelve solo tras cada decisión. |
| 86 | [Lola Hayes](86-investigadora-lola-hayes.md) | Investigadora de Carcosa: papel que restringe las cartas, Improvisación, Crisis de identidad y construcción por clases. |
| 87 | [Fortuna e insensatez](87-fortuna-e-insensatez.md) | Historia secundaria en dos partes: plan por entregas, mecánicas nuevas, datos, imágenes y narración. |

Documentos posteriores, por número:

- [46 · Eventos reactivos: Dodge y Lucky](46-eventos-reactivos-dodge-lucky.md)
- [47 · Eventos de recursos, combate y descubrimiento](47-eventos-de-recursos-combate-y-descubrimiento.md)
- [48 · Protective Vest: búsqueda por rasgo entre tipos](48-protective-vest-y-busqueda-de-mejoras.md)
- [49 · Trusted y Reliable: eventos vinculados a apoyos](49-trusted-reliable-mejoras-vinculadas.md)
- [50 · Lista de Pete: Unstoppable Survivor](50-lista-pete-superviviente.md)
- [51 · Custom Ammunition y Extended Barrel: mejoras vinculadas a armas de fuego](51-municion-canon-vinculados-a-armas.md)
- [52 · Iron Sights y Custom Grip: habilidades de mejoras vinculadas](52-mira-empunadora-habilidades-vinculadas.md)
- [53 · Well-Maintained, Tinker y Fine Tuning: reacciones y ranuras de vinculadas](53-reacciones-y-ranuras-de-vinculadas.md)
- [54 · Apoyos con acciones básicas: Combatir, Investigar y Evitar](54-apoyos-con-acciones-basicas.md)
- [55 · Eventos con acciones básicas: Combatir, Investigar y Evitar](55-eventos-con-acciones-basicas.md)
- [56 · Apoyos con capacidades sencillas: bonos, aliados y utilidades](56-apoyos-con-capacidades-sencillas.md)
- [68 · Bonificaciones hasta el final de la ronda](68-bonificaciones-hasta-final-de-ronda.md)
- [68 · Revisión de reglas y propuesta de partidas online con amigos](68-revision-reglas-y-online-amigos.md)
- [69 · Correcciones de reglas e inicio de mesas online](69-inicio-online-amigos.md)
- [69 · Sustitución opcional de la habilidad](69-sustitucion-de-habilidad.md)
- [70 · Lobby, mazos e inicio compartido](70-lobby-mazos-inicio-compartido.md)
- [71 · Habilidades de apoyo y búsqueda](71-habilidades-de-apoyo-y-busqueda.md)
- [71 · Sincronización de decisiones online](71-sincronizacion-decisiones-online.md)
- [72 · Última oportunidad](72-ultima-oportunidad.md)
- [73 · Razonamiento lógico](73-razonamiento-logico.md)
- [74 · Transición de escenarios y mejoras online](74-campanas-online-y-mejoras.md)
- [75 · Sinergia y ventanas rápidas](75-sinergia-y-ventanas-rapidas.md)
- [76 · Ataques de Sinergia](76-ataques-de-sinergia.md)
- [77 · Ímpetu y la siguiente prueba](77-impetu-y-siguiente-prueba.md)
- [78 · Historial de ataques](78-historial-de-ataques.md)
- [79 · No va más y robo protegido](79-no-va-mas-y-robo-protegido.md)
- [80 · Acciones completadas y Tomar la iniciativa](80-acciones-completadas-e-iniciativa.md)
- [81 · Reacción rápida y acciones inmediatas](81-reaccion-rapida-y-acciones-inmediatas.md)
- [82 · Reflejos rápidos](82-reflejos-rapidos.md)
- [83 · Petición de apoyo](83-peticion-de-apoyo.md)
- [88 · La noche de la fanática](88-noche-de-la-fanatica.md): El encuentro, reglas compartidas, Grimorio y continuación.
- [89 · Wendy, Mateo, Marie y André](89-investigadores-wendy-mateo-marie-andre.md): cuatro investigadores y sus exclusivas; cancelar y sellar fichas, éxito automático, acción por rasgo y construcción por rasgos.
- [89 · El legado de Dunwich](89-legado-de-dunwich.md)
- [90 · Stella Clark](90-investigadora-stella-clark.md): su caja y las listas 25117 y 39832; exiliar, ventana de fracaso inminente, cancelar efectos de la prueba fracasada y pruebas sin fichas.
- [91 · Banquillo de Stella](91-banquillo-stella-personalizables.md): cinco cartas y hojas de mejoras personalizables, con compra, persistencia y juego local/online.
- [92 · Nathaniel Cho y Harvey Walters](92-nathaniel-cho-harvey-walters.md): dos mazos completos, investigadores y exclusivas, mejoras, reglas por fase y tamaño de mano, e Investigado.
- [128 · Miguel de la Cruz](128-miguel-de-la-cruz.md): mazo completo, Trampas vinculadas a Lugares, jugar Eventos «como si» estuvieras en un Lugar conectado e inmunidad a efectos de cartas de Jugador.
- [93 · Rex Murphy](93-rex-murphy.md): investigador original, exclusivas, Viejo libro de conocimiento y lista 21596 completa.
- [93 · Variantes de encuentros](93-variantes-conjuntos-encuentros.md): elección original/capítulo 2 en Dunwich, Carcosa y Fanática; preparación, excepciones y persistencia local/online.
- [94 · La llamada del Portador de la Plaga](94-portador-de-la-plaga.md): campaña fanmade; inventario de cartas EN/ES, bolsa, reglas nuevas, registro, errata, diferencias entre guías y decisiones pendientes.
- [95 · Variantes mejoradas](95-variantes-mejoradas.md): 44 niveles de cartas con base jugable; talentos que se reponen, Solución extraña (4), Linterna (3) y reducción de dificultad en curso.
- [96 · Mecánicas reutilizadas](96-mecanicas-reutilizadas.md): 36 cartas sobre mecánicas existentes (parlamento, ventanas de éxito, ataques remotos, búsquedas) y 15 bloqueadas por ventanas o efectos de turno pendientes en el motor.
- [97 · Apoyos y pruebas](97-apoyos-y-pruebas.md): 19 cartas/niveles nuevos, Compostura, búsqueda, recursos y pruebas de Hechizo.
- [98 · Ventanas de daño y turno](98-ventanas-de-dano-y-turno.md)
- [99 · Herramientas y Parlamento](99-herramientas-y-parlamento.md)
- [100 · Revisión general de la aplicación — 31/10/2026](100-revision-general-2026-10-31.md)
- [101 · Cargas, perdición y Parlamento](101-cargas-perdicion-y-parlamento.md)
- [102 · Recursos, reacciones y herramientas investigadas](102-recursos-y-reacciones.md)
- [103 · Protección y herramientas](103-proteccion-y-herramientas.md)
- [104 · Pruebas y recuperación](104-pruebas-y-recuperacion.md)
- [105 · Servicios y Negociar](105-servicios-y-negociacion.md)

- [106 · Los confines de la Tierra](106-confines-de-la-tierra.md): preparación inicial, inventario EN/ES y entregas para Helada, compañeros, ¡Tekeli-li! y recorrido de campaña.
- [125 · Tommy Muldoon](125-tommy-muldoon.md): mazo inicial completo, investigador y exclusivas, Becky, Retenido, Subfusil Thompson y reedición de Golpe brutal (2).
- [126 · Carolyn Fern](126-carolyn-fern.md): caja completa y mazo inicial; curación de horror atribuida a quien controla el efecto, ventana de «cuando fueses a descubrir pistas», usos prestados (Máquina de escribir) y Palabras de Bast.
- [127 · Marie Lambeau (mazo de inicio)](127-marie-lambeau-mazo-de-inicio.md): investigadora 60451, distinta de 05006; su caja completa, Desquite, Sacrificio definitivo y Muñeca sacrificial.
- [129 · Revelaciones de fichas y ataques de área](129-revelaciones-de-fichas.md): 16 códigos (14 cartas/niveles nuevos, 2 reediciones); sustitución «cuando fueses a revelar una ficha de Caos» dentro y fuera de pruebas, revelar hasta parar, Estatua grotesca, Profecía oscura, Tormenta de espíritus, Granadas Mk 1, Viejo fusil de caza y Lanzallamas.
- [130 · Bendiciones y maldiciones](130-bendiciones-y-maldiciones.md): 27 códigos (27 cartas/niveles nuevos, 0 reediciones); fichas de Bendición y Maldición en el motor (reserva de 10, vuelta a la reserva tras la prueba, modificadores de cartas comprometidas), eventos, apoyos y habilidades que las añaden, retiran o aprovechan.
- [131 · Fichas del caos selladas](131-fichas-selladas.md): 19 códigos (19 cartas/niveles nuevos, 0 reediciones); liberar fichas selladas a la bolsa o a la reserva, resolver una ficha sellada agotando la carta, palabra clave Sellar (fija o «hasta N» Bendiciones/Maldiciones), cancelación de ataques, Consagrar y Mareas del destino.
- [132 · Inventario de bloqueos del motor](132-inventario-bloqueos-motor.md): análisis de las 409 estándar pendientes con impresión por capacidad del motor que les falta (36 reimpresiones, 40 candidatas sin motor nuevo, 76 con varias capacidades) y orden recomendado.
- [133 · Reimpresiones de cartas jugables](133-reimpresiones-de-cartas-jugables.md): 35 códigos (0 cartas/niveles nuevos, 35 reediciones); equivalencia EN/ES con huella y comportamiento del original enlazado a su código (`reprints-wave-3`).
- [134 · Candidatas sin motor nuevo](134-candidatas-sin-motor-nuevo.md): 7 códigos (7 cartas/niveles nuevos, 0 reediciones); La llave de Salomon, Rito de equilibrio, «¡Te lo devolveré!», Reliquia arcana perdida, El reloj rojo (2), Yaotl y Martillo ciclópeo; 33 candidatas del inventario 132 quedan bloqueadas con su causa.
- [135 · Reacciones a fichas reveladas](135-reacciones-a-fichas-reveladas.md): 21 códigos (21 cartas/niveles nuevos, 0 reediciones); sustituir efectos o modificador de la ficha revelada, cancelarla hacia la reserva, ignorar modificadores tras ST.3, mantener Bendiciones/Maldiciones en la bolsa, buscar una ficha, moneda y Acuerdos (1 por mazo); 20 de la capacidad quedan bloqueadas con su causa.
- [136 · Adjuntos y modificadores con duración](136-adjuntos-con-duracion.md): 24 códigos (23 cartas/niveles nuevos, 1 reedición); modificadores de Enemigo hasta el final del turno, fase o ronda o para el siguiente ataque, cartas de jugador vinculadas a Enemigos (desde la mano, la zona de juego o un Lugar) y adjuntos de Lugar con velo, dificultad, palabras clave, veto y Cebo; 38 códigos de `ENEMY_MODS`/`LOC_ATTACH` quedan bloqueados con su causa.
- [143 · Revisión de reglas de los lotes 129–136](143-revision-reglas-lotes-129-136.md): correcciones de la revisión de reglas y FAQ (fichas reveladas e ignoradas, sellar sin ficha, ventana previa a revelar, palabras clave ganadas o perdidas) y limitaciones que quedan.
- [144 · Cartas vinculadas](144-cartas-vinculadas.md): 17 códigos (11 cartas/niveles nuevos, 6 vinculadas, 0 reediciones); cartas apartadas fuera del juego por investigador, vinculadas preparadas con el mazo y excluidas de mazos y tienda, búsqueda, intercambio y regreso al abandonar el juego; Espejo sagrado, Repertorio ocultista, Diarios oníricos, Micónido voraz, Segmento de ónice y Receptáculo vacío.

- [162 · Minh Thi Phan](162-investigadora-minh-thi-phan.md): investigadora y dos exclusivas, mazo oficial FFG, aportación a distancia y grupos de cartas contra El Rey de Amarillo.

- [163 · Sefina Rousseau](163-investigadora-sefina-rousseau.md): mazo oficial FFG, preparación de trece cartas, eventos bajo la investigadora, copias con identidad física y Estrellas de las Híades.

- [164 · Revisión de la referencia — 21/11/2026](164-revision-referencia-2026-11-21.md): recuentos frente a la auditoría 15, corpus de reglas `mcp/references` (Grimorio, FAQ v2.5, resoluciones fechadas, notas del motor), campañas completas y mapa de The Feast of Hemlock Vale.
- [165 · La fiesta del Valle de la Cicuta](165-la-fiesta-del-valle-de-la-cicuta.md): hoja de ruta de la campaña; estructura de tres días, bolsa, reglas nuevas, registro, erratas, entregas, narración (voz `Nh2zY9kknu6z4pZy6FhD`) y expansión de investigadores.

- [166 · William Yorick y Rita Young](166-investigadores-yorick-rita.md): dos investigadores, exclusivas, mazos FFG exactos, descarte protegido y sustitución de evasiones.
- [167 · Finn Edwards y Calvin Wright](167-investigadores-finn-calvin.md): dos investigadores, mazos FFG exactos, búsqueda de Ilícitas, habilidades constantes y asignación de daño directo.
- [168 · Trish Scarborough y Dexter Drake](168-investigadores-trish-dexter.md): versiones originales de Innsmouth, pistas, investigaciones remotas, intercambio de apoyos y debilidades.

## Decisiones ya tomadas

- Repositorio propio: `github.com/malkivian83/Arkhamhorror` (privado).
- La referencia se consulta desde una copia externa al repositorio, siguiendo
  las [convenciones vigentes](06-convenciones.md).
  La aplicación sirve sus propias imágenes y usa su propia API, cuentas y base de datos.
- Idiomas soportados: **solo inglés y español**.

- [169 · Silas Marsh y Winifred Habbamock](169-investigadores-silas-winifred.md): recuperación de habilidades, compromiso obligatorio, costes por iconos y mazos completos.

- [170 · Daniela Reyes y Monterey Jack originales de Confines](170-investigadores-daniela-monterey.md): ataques cancelados/redirigidos, desplazamientos y mazos publicados completos.

- [171 · Amanda Sharpe](171-investigadora-amanda-sharpe.md): mazo oficial, cartas bajo la investigadora y compromisos obligatorios revisados.

- [172 · Tommy Muldoon original](172-investigador-tommy-original.md): derrota de apoyos, Becky, Voto solemne y mazo oficial completo.

- [173 · Protección y sacrificio](173-proteccion-y-sacrificio.md): recuperación de aliados, asignación de Traiciones y movimiento simultáneo de daño/horror.
- [174 · Notas de investigación y Teoría órfica](174-notas-y-teoria-orfica.md): pruebas propias, colocación de pistas y texto de Traiciones en blanco.
- [175 · Último recurso](175-ultimo-recurso.md): Perseverancia y Talismán de protección, cancelación de asignaciones letales.
- [184 · Navaja multiusos de bolsillo y Refinar](184-navaja-refinar.md)
- [185 · El libro de la guerra](185-libro-guerra.md)
- [186 y 187 · Primera guardia y Observar las estrellas](186-187-guardia-estrellas.md)
- [188 y 189 · Llave de Ys, La sangre trae sangre y Aquinnah](188-189-ys-sangre.md)
- [190 y 191 · Dilemas de Superviviente](190-191-dilemas.md)
- [192 · Victoria personal](192-victoria-personal.md)
- [193 · Espejo astral](193-espejo-astral.md)
- [194 · Juramentos y protecciones](194-juramentos.md)
- [195 · Pruebas de habilidad](195-pruebas-habilidad.md)
- [196 · Avezado y los rasgos elegidos](196-avezado.md)
- [197 · Efectos al revelar fichas](197-efectos-revelacion.md)
- [198 · Eventos que se juegan de nuevo](198-eventos-repetidos.md)
- [199 · Cartas con debilidades enlazadas](199-debilidades-enlazadas.md)
- [200 · Protección, curación y cancelaciones](200-proteccion-curacion.md)
- [201 · Control de enemigos y lugares](201-control-enemigos.md)
- [202 · Búsqueda, préstamos y juego desde otras zonas](202-jugadas-prestadas.md)
- [203 · Ataques, costes y apoyos que cambian de zona](203-apoyo-ataque.md)
- [204 · Fases, pagos alternativos y fichas selladas](204-fases-pagos-fichas.md)
- [205 · Decisiones de campaña e identidad](205-decisiones-campana.md)
- [206 · Cartas personalizables](206-cartas-personalizables.md)
- [207 · Observado y el mazo de Tarot](207-observado-tarot.md)
- [208 · Hermana Mary, Darrell, Lucius y Michael McGlen](208-mary-lucius-mcglen-darrell.md)
- [209 · Tony Morgan, Alessandra Zorzi, Bob Jenkins y Carson Sinclair](209-tony-alessandra-bob-carson.md)
- [210 · Todas las debilidades básicas](210-debilidades-basicas.md)
- [212 · Wilson Richards, Marion Tavares, Kōhaku Narukami y Kymani Jones](212-wilson-marion-kohaku-kymani.md)
- [213 · Amina Zidane, Charlie Kane, George Barnaby y Patrice Hathaway](213-amina-charlie-george-patrice.md)
- [182 y 183 · Interpretar las señales e Influencia hipnótica](182-183-senales-influencia.md)
- [179–181 · Pruebas, acciones y trauma](179-181-pruebas-acciones-trauma.md)
- [177 y 178 · Memoria eidética y Fortuna o destino](177-178-memoria-fortuna.md)
- [176 · Efecto mariposa](176-efecto-mariposa.md): aportaciones y devoluciones tras revelar un símbolo.
