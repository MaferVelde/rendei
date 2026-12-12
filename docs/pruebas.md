# Plan de pruebas

**Todos los casos están pendientes de ejecución.** Los resultados esperados provienen de la [especificación de producto](producto.md), los [cálculos de referencia](calculos.md) y la [arquitectura prevista](arquitectura.md). No hay una aplicación ejecutable. La prueba local previa de Nova Lite por CLI no valida la integración web.

## Preparación y registro

- Salvo indicación distinta, reiniciar cada caso con **Probar el ejemplo**. Usar la tabla de seis insumos de Los Mochis, sin existencias iniciales, con $800 MXN para la compra y $240/kg como precio propio de la base de A.
- Partir de cuatro piezas por lote, cinco lotes y 20 ventas al mes, dos horas a $80 por lote, $40 de energía por lote, $200 fijos al mes y margen objetivo del 20 %. Comparar importes al centavo, antes de impuestos.
- En cada ejecución futura, anotar lo observado, la fecha y el estado. Los guiones indican que aún no hay observación ni fecha. Usar solo evidencia anonimizada. Registrar el entorno y la versión al informar una diferencia.

## Recorrido, teclado y móvil

| ID | Entrada o acción | Resultado esperado | Observado | Fecha | Estado |
| --- | --- | --- | --- | --- | --- |
| V01 | Elegir Crear mi proyecto. Capturar idea, localidad y presupuesto. | Tu idea abre vacía, sin solicitar domicilio. Se pueden revisar las sugerencias y avanzar a Producto. | — | — | Pendiente |
| V02 | Elegir Probar el ejemplo y volver a Tu idea. | Se abre Producto con repostería, 10 cm, cuatro piezas y cinco lotes. Al volver aparecen Los Mochis y $800. | — | — | Pendiente |
| V03 | Editar un precio, retroceder, alternar los dos temas y avanzar. | El tema inicial es claro. Los valores y el paso se conservan al cambiar de tema. Al navegar se mantienen las ediciones. | — | — | Pendiente |
| V04 | Recorrer las ocho vistas solo con teclado, incluidas filas, descuento y restablecimiento. | Orden lógico, foco visible, etiquetas y errores legibles. Se puede completar el recorrido sin ratón. | — | — | Pendiente |
| V05 | Recorrer las ocho vistas a 360 px en ambos temas. | Una columna, paso actual, controles táctiles etiquetados y precios en tarjetas. Se ven las cifras y se puede navegar sin recortes ni desplazamiento horizontal. | — | — | Pendiente |
| V06 | Cambiar de 10 a 12 cm y después volver a 10 cm. | Se pide revisar cantidades y confirmar el rendimiento por tamaño. No se inventan porciones. El tamaño original conserva su configuración. | — | — | Pendiente |

## Materiales, unidades y proveedores

| ID | Entrada o acción | Resultado esperado | Observado | Fecha | Estado |
| --- | --- | --- | --- | --- | --- |
| M01 | Comparar el primer lote con A y B. | A cuesta $600 con envío cero. B cuesta $570 más $50 de envío, total $620. A ahorra $20. Quedan $200 de efectivo con A. | — | — | Pendiente |
| M02 | Revisar consumo y sobrantes de A. | Base $120, mezcla $160, crema $20, fresas $40, chocolate $20 y empaque $40. Consumo $400 e inventario $200. La mezcla se agota. | — | — | Pendiente |
| M03 | Seleccionar B y prorratear la entrega por importe. | El consumo de $379 antes del envío pasa a $412.25. Quedan $207.75 en inventario. La suma es $620. | — | — | Pendiente |
| M04 | Usar 500 g de una base de 1 kg a $240. Repetir con uso de 0.5 kg. | Ambas entradas dan un paquete, 125 g y $30 de base por pieza. Hay base para ocho piezas, pero la receta completa rinde cuatro, un lote entero. | — | — | Pendiente |
| M05 | Registrar 0.1 L de crema por paquete y usar 80 ml a $25 el paquete. | La presentación equivale a 100 ml. Se consumen $20 por lote y 20 ml por pieza. | — | — | Pendiente |
| M06 | Intentar usar 500 ml de una base en kg o comparar juegos con gramos. | Se identifica la incompatibilidad. Se detiene el cálculo afectado y se solicita corregir la unidad. | — | — | Pendiente |
| M07 | Requerir 1,001 g de base con paquetes de 1 kg. Repetir con 1 g disponible y luego con 1,001 g disponibles. | Se compran dos paquetes, uno y cero respectivamente. El faltante nunca es negativo. | — | — | Pendiente |
| M08 | Reducir el presupuesto a $590. | Faltan $10 para A y $30 para B. Se advierte que ninguno cabe en el presupuesto aunque el consumo de A sea menor. | — | — | Pendiente |
| M09 | Agregar un insumo de 100 g a $10 en A, usar 50 g, editar el uso a 100 g y quitar la fila. | La compra pasa a $610 y el consumo a $405, luego a $410. Al quitar la fila vuelven a $600 y $400. | — | — | Pendiente |
| M10 | Borrar los $240 propios de A. Revisar también el simulador sin descuento y los consejos. | Se usa la referencia de $250. Compra A $610, B $620, ahorro $10, consumo A $405, variable $151.25 y costo completo $161.25 a 20 ventas. Precio sugerido $201.56. Se invalidan los consejos anteriores. | — | — | Pendiente |
| M11 | Después de M10, volver a ingresar $240 en A. | Se conserva la referencia de $250 y B sigue en $230/kg. A vuelve a $600 de compra, $400 de consumo, $160 de costo completo y $200 de precio sugerido. | — | — | Pendiente |
| M12 | Escribir cero como precio propio de la base de A y después restaurar la referencia. | Cero se aplica como gratuito. Compra $360 y consumo $280. Al restaurar se aplican $250/kg y la compra es de $610. | — | — | Pendiente |
| M13 | Dejar un insumo necesario de A sin precio propio ni referencia. | El precio queda pendiente. A no tiene total válido ni se declara ganador. No se arrastran resultados anteriores. | — | — | Pendiente |
| M14 | Cambiar la presentación de base de A de 1 kg a 500 g. | La referencia equivalente es $125 por paquete. Se solicita confirmar el precio propio. No se heredan $240 para el nuevo paquete ni se cambia B. | — | — | Pendiente |
| M15 | Pasar a cinco piezas con 500 g de base. Confirmar los demás ingredientes sin cambios y usar cuatro lotes para 20 ventas. | Base de 100 g y $24 por pieza. Se consumen cinco juegos de empaque por $50. Consumo total $410, variable $122 y costo completo $132. Se actualizan comparador, simulador y consejos. | — | — | Pendiente |
| M16 | Repetir M15 conservando cinco lotes y confirmar 25 ventas. | Se proyectan 25 piezas. El costo completo es $130. El plan de empaques requiere 25 juegos, tres paquetes de diez para comprar el mes desde cero. | — | — | Pendiente |

## Producción, rentabilidad y validaciones

| ID | Entrada o acción | Resultado esperado | Observado | Fecha | Estado |
| --- | --- | --- | --- | --- | --- |
| C01 | Revisar Producción y Resultados con A. | Trabajo $160 y energía $40 por lote. Variable $600 por lote y $150 por pieza. Costo completo $160, precio $200, ingresos $4,000, costos $3,200, ganancia $800 y margen 20 %. | — | — | Pendiente |
| C02 | Mantener el precio en $200 y comparar tres y cuatro ventas con producción ajustable. | Tres ventas dejan una pérdida de $50. Cuatro cubren los gastos con ganancia cero. Equilibrio en cuatro piezas. | — | — | Pendiente |
| C03 | Probar márgenes de −1 %, 100 % y 105 %. Luego probar 0 %. | Los tres primeros se rechazan sin dividir entre cero. Al 0 % el precio sugerido es $160 con ganancia cero a 20 ventas. | — | — | Pendiente |
| C04 | Indicar cero ventas y cero producción, con $200 fijos. | Ingresos cero, pérdida de $200 y margen indefinido. No se distribuyen fijos entre cero piezas ni se deriva un precio de ese volumen. | — | — | Pendiente |
| C05 | Fijar precio de $155 a 20 ventas, por debajo del costo completo de $160. | La contribución es positiva, $5 por pieza. Hay pérdida de $100 a 20 ventas y equilibrio a 40 ventas. | — | — | Pendiente |
| C06 | Usar precios de $140 y $150 con variable de $150 y fijos de $200. | Con 20 ventas se pierden $400 y $200 respectivamente. No existe equilibrio ni meta alcanzable de $800 con esos costos. | — | — | Pendiente |
| C07 | Probar rendimiento cero, contenido de paquete cero, cantidad o tarifa negativa y ventas de 2.5 piezas. | Cada entrada se rechaza en su campo. Se conserva lo demás y no se generan cifras inválidas. | — | — | Pendiente |

## Simulación, consejos y recuperación

| ID | Entrada o acción | Resultado esperado | Observado | Fecha | Estado |
| --- | --- | --- | --- | --- | --- |
| S01 | Abrir el simulador y cambiar de 0 % a 10 % con 20 ventas. | El original conserva $800 de ganancia. El escenario muestra precio $180, ingresos $3,600, costos $3,200, ganancia $400 y margen 11.11 %. | — | — | Pendiente |
| S02 | Con descuento del 10 %, comparar 33 y 34 piezas con producción ajustable. | Se ganan $790 y $820. La primera cantidad entera que alcanza al menos $800 es 34. | — | — | Pendiente |
| S03 | Con el mismo descuento vender ocho y nueve lotes completos. | Con 32 piezas se ganan $760. Con 36 se ganan $880. Se necesitan nueve lotes y se aclara que la demanda es incierta. | — | — | Pendiente |
| S04 | Cambiar ventas y descuento y usar Restablecer. | El simulador vuelve a 0 %, 20 ventas, precio de $200 y ganancia de $800. El escenario original permanece intacto. | — | — | Pendiente |
| S05 | Calcular y simular sin pedir IA. Luego solicitar un consejo y recibir una explicación válida. | Solo se invoca el modelo al solicitarlo. La respuesta identificada como IA explica las cifras comprobadas y sus límites. | — | — | Pendiente |
| S06 | Simular caída, tiempo agotado o límite de uso de Nova Lite. | Se conservan los cálculos. Aparece Reglas de cálculo con las metas de 34 o 36 ventas para el ejemplo descontado y se puede volver a revisar costos. | — | — | Pendiente |
| S07 | Recibir una respuesta que afirma que bastan 33 ventas o que garantiza demanda. | Se descarta la explicación y se muestran consejos identificados como Reglas de cálculo. | — | — | Pendiente |
| S08 | Cambiar el precio o el rendimiento antes de que llegue un consejo solicitado. | La respuesta anterior se descarta. Las cifras de comparación, simulación y consejos corresponden a la última edición confirmada. | — | — | Pendiente |
| S09 | Simular una falla de la API de cálculo o la ausencia de un precio imprescindible del catálogo. | Se identifican los datos que no se pueden validar. Se conservan las entradas y se permite reintentar o completarlas sin fabricar resultados. | — | — | Pendiente |
| S10 | En pruebas con datos ficticios, revisar el resumen enviado al modelo y los registros de operación. | El modelo recibe solo cifras y contexto mínimo. Los registros omiten cuerpos, recetas, datos de contacto, credenciales y respuestas del modelo. | — | — | Pendiente |
