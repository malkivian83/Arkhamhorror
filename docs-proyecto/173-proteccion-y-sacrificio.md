# 173 · Protección y sacrificio

Lote `asset-rescue`: tres códigos y tres diseños nuevos, cero reediciones: 08102 Proteger el anirniq (2), 09024 Pulsera de obsidiana (0) y 10115 Lugar equivocado, momento adecuado (0). Sin perfiles ni exclusivas nuevos. Fuentes EN/ES y huellas SHA-256 en el módulo; no se modifica el inventario histórico 3c8ee4b5d8100766. Total vigente: 43 perfiles habilitados, 25 pendientes y 129 cartas estándar pendientes.

## Reglas revisadas

- **Proteger el anirniq:** ventana tras la derrota de un Aliado o su descarte por efecto de carta en tu Lugar. Se conserva el propietario original al cambiar de controlador. Permite devolver la copia descartada o que su propietario robe tres cartas; dos copias del evento pueden jugarse en esa misma ventana, incluso si la segunda se roba al resolver la primera. No se activa durante la preparación, al pagar un coste ni al liberar ranuras. La ventana de derrota registra si esa instancia acabó realmente en descartes: una copia antigua no sustituye al apoyo recuperado por Tommy, y no puede devolverse dos veces el mismo apoyo.
- **Pulsera de obsidiana:** tres puntos de salud y cordura, ocupa una mano. Solo recibe asignaciones de daño/horror de efectos de Traición, también de investigadores en su Lugar. No recibe daño directo ni ataques de Enemigos. La asignación completa termina antes de comprobar derrota, tanto para su controlador como para otros investigadores. Mover fichas no es asignar daño.
- **Lugar equivocado, momento adecuado:** paga dos acciones. Primero se elige la distribución de hasta cinco puntos de daño/horror; después se mueven simultáneamente y se comprueba la derrota. Cada tipo necesita el valor de salud/cordura correspondiente; el movimiento puede superar ese valor. Los apoyos pueden pertenecer a otros investigadores de tu Lugar. Roba una carta por apoyo derrotado, incluso si Tommy lo recupera o su destino es el exilio; no por cada ficha. El evento se retira de la partida. No usa curación ni dispara daño infligido.

Referencias: [08102](https://arkhamdb.com/card/08102), [09024](https://arkhamdb.com/card/09024), [10115 y aclaración oficial de movimiento](https://arkhamdb.com/card/10115); [costes y efectos](https://arkhamdb.com/rules#Costs).

## Integración y validación

Registro temprano, catálogo y compra sin duplicados, presentación oficial EN/ES, changelog, caché v25, seis escaneos y seis miniaturas nuevos. Fuentes con huellas y generador reproducible. Revisados directamente los escaneos ES de 08102/09024/10115, sin navegador.

Pruebas de reglas, descartes por costes/ranuras, propiedad y derrota, asignaciones simultáneas, límites de movimiento, interacción con Tommy, compra/inicio de campaña, fuentes y guardados de una distribución pendiente. Suite del motor y consumidores de daño/descarte; tipos de engine/cards/server y bundle web. Huellas de los 8048 originales y 8048 miniaturas. Resultados y alcance vigentes en el resumen de continuación; registros locales en tmp/lot170-worktree/tmp/lot173/.

## Siguiente trabajo

Amina necesita resolver habilidades ignorando todos sus costes y perdición al jugar apoyos; Preston necesita una reserva adicional válida para todos los costes y distinguir recursos de efectos de carta. Charlie/Carson necesitan conservar elecciones de clase al crear y mejorar sus mazos. No se habilitan perfiles parciales. Se mantienen los bloqueos anteriores de Darrell, Patrice, Jacqueline, Mary y Tony.
