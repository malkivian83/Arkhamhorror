# 195 · Pruebas de habilidad

Primera parte del grupo A. Cinco códigos estándar nuevos, cuatro títulos, cinco variantes jugables y ninguna reedición.

## El dinero habla (05029 y 08054)

- Al iniciarse la prueba, el evento sustituye la habilidad por recursos. La base sigue la mitad de la reserva de quien juega el evento, redondeada hacia abajo. Si la reserva cambia, se recalcula. Los iconos de las habilidades ordinarias dejan de contribuir y los comodines siguen contando.
- El nivel 0 exige una prueba propia. El nivel 2 permite ayudar a cualquier investigador, incluso a distancia. Roba quien juega el evento. Con siete recursos de quien ayuda y dos del ejecutor, la base es tres.
- La fuente española de 08054 restringe el alcance al mismo Lugar. La presentación sigue el alcance de la fuente inglesa. Se conservan las dos fuentes originales, sus huellas, la presentación bilingüe y las [imágenes del lote](evidencias/lote195-imagenes.json).
- El guardado registra de quién es la reserva durante la prueba. Se comprueba que el investigador exista. La carta no modifica las cuatro habilidades impresas.

## Abnegación (06157)

Solo se asigna a la prueba de otro investigador en el mismo Lugar. Si fracasa, quien asignó Abnegación asume las consecuencias de la prueba y las fichas, sin cambiar al ejecutor ni los destinatarios ajenos al fallo. Después elige quién roba dos cartas entre ambos investigadores. Se probaron las dos opciones, los efectos anidados y el éxito sin robo.

## El ojo de la verdad (06325)

Al superar una prueba de una Traición se mueve esa copia a victoria y se vincula la habilidad asignada. El motor conserva el identificador de la Traición, su posición entre copias del mismo código y el propietario de la habilidad. Otras copias del mismo título reciben los cuatro comodines, incluso con otro código. Si la carta sale de victoria, se descarta la habilidad y se rompe el vínculo.

## Escrito en las estrellas (08034)

Evento rápido del turno propio. La Debilidad se devuelve al mazo y se baraja. La carta ordinaria se identifica entre las copias del mismo código en el descarte. Se asigna en cada prueba válida, vuelve a quedar disponible al descartarse normalmente al terminar la prueba y pierde el permiso al salir por otro efecto o al finalizar el turno. Se comprobaron los iconos incompatibles, dos pruebas consecutivas y la presencia de una segunda copia.

## Regresiones del lote 194

Barricada se descarta también cuando sale un compañero. Juramento sagrado permite pagar con otra copia y conservar preparada la que reacciona. Los textos inglés y español exigen descartar una copia. No se encontró una errata de agotamiento en el Grimorio 1.2.

La mesa muestra qué apoyo ocupa el espacio de mano o accesorio de Bolsillo oculto, o indica que está libre. La asignación procede del mismo cálculo del motor que valida los espacios y puede cambiar al entrar o salir apoyos.

Se probaron reglas, compra, registro, duplicados, guardados y presentación. El inventario pasó de 98 a 93 códigos estándar pendientes.
