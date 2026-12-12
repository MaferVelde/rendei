# Cálculos de referencia

Los importes son ficticios, en MXN y antes de impuestos. La compra corresponde al **primer lote** en Los Mochis, con inventario inicial cero y $800 para insumos, empaques y entrega. La proyección de rentabilidad es **mensual**. Se supone que se vende todo lo producido y que el costo variable por pieza se mantiene constante.

## 1. Datos del lote

Cuatro cheesecakes enteros de 10 cm, con un juego de empaque por pieza. Los precios de A y B corresponden a la presentación completa, antes del envío. Solo la base de A tiene precio propio en el ejemplo.

| Insumo | Presentación | Uso por lote | Uso por pieza | A referencia | A aplicado | B aplicado | Consumo A por lote |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Base de brownie | 1 kg | 500 g | 125 g | $250 | $240 | $230 | $120 |
| Mezcla de cheesecake | 800 g | 800 g | 200 g | $160 | $160 | $150 | $160 |
| Crema para batir | 100 ml | 80 ml | 20 ml | $25 | $25 | $24 | $20 |
| Fresas | 250 g | 200 g | 50 g | $50 | $50 | $47 | $40 |
| Chocolate | 100 g | 80 g | 20 g | $25 | $25 | $24 | $20 |
| Caja, cordón y etiqueta | 10 juegos | 4 juegos | 1 juego | $100 | $100 | $95 | $40 |
| **Subtotal** | | | | **$610** | **$600** | **$570** | **$400** |

Crema, fresas y chocolate forman la cobertura. Con A se compran por $100 y se consumen $80. El desglose ya está incluido en la tabla.

## 2. Unidades y precios aplicados

- Convertir masa a gramos (1 kg = 1,000 g) y volumen a mililitros (1 L = 1,000 ml). Contar piezas y juegos en su propia unidad. Solo se pueden dividir o comparar cantidades compatibles. No convertir gramos en mililitros por suposición.
- Exigir contenido de paquete positivo, rendimiento entero positivo, ventas enteras no negativas y cantidades, costos y tiempos no negativos. Para empaques indivisibles usar juegos enteros.
- Identificar el precio por insumo, presentación y proveedor. Conservar la referencia y su fuente. Si hay precio propio, usarlo, incluso si es cero. Si está vacío, usar la referencia. Si faltan ambos, marcar el precio como **pendiente** y evitar totales concluyentes para esa opción.
- Al cambiar de presentación, calcular la referencia equivalente como `referencia anterior × contenido nuevo / contenido anterior` en la misma unidad. Por ejemplo, $250 por 1 kg equivalen a $125 por 500 g. Pedir confirmación del precio propio para el nuevo paquete. Mantener intactos los otros proveedores y presentaciones.
- Conservar la precisión interna con `Decimal`. Redondear el dinero al centavo y mostrar hasta dos decimales de porcentaje al presentar resultados. Aplicar los redondeos de cantidades enteras sobre el cociente completo, antes de formatear.

## 3. Paquetes, consumo e inventario

La comparación parte de las mismas necesidades y existencias iniciales para ambos proveedores. Las cantidades se calculan por insumo para el número de lotes elegido.

1. La **cantidad requerida** es el uso por lote multiplicado por los lotes. El faltante es `máximo(0, requerido − existencia inicial)`.
2. Los **paquetes a comprar** son `techo(faltante / contenido del paquete)`. El techo es el menor entero mayor o igual al resultado. El importe de la fila es el número de paquetes por el precio aplicado.
3. La **compra entregada** suma las filas y el envío de un solo pedido. Si no se necesita comprar, no se carga un envío. Comparar este desembolso con el presupuesto y mostrar el saldo o faltante.
4. El **inventario final en unidades** es `existencia inicial + paquetes × contenido − cantidad requerida`. El costo del consumo corresponde solo a la cantidad usada. En el ejemplo, con existencias iniciales en cero, el valor sobrante es la compra entregada menos el consumo.

### Cómo se distribuye el envío

Para cada fila con compra, repartir el envío en proporción al importe de esa fila antes del envío. El costo por unidad normalizada es `(importe de fila + envío asignado) / cantidad comprada`. Multiplicar ese costo por el uso del lote para valorar lo consumido. La parte del envío de lo que sobra queda en inventario. Evitar contabilizar el envío dos veces.

Si todo el pedido es gratuito y el envío es cero, el costo de adquisición es cero. Si el subtotal es cero y hay envío de pago, se conoce el desembolso, pero queda pendiente definir su reparto. No dividir entre cero. Para incorporar existencias previas al costo se necesitará su valoración. El ejemplo parte de cero.

| Primer pedido | A con precio propio | B |
| --- | ---: | ---: |
| Paquetes antes del envío | $600 | $570 |
| Envío | $0 | $50 |
| **Compra entregada** | **$600** | **$620** |
| Saldo de los $800 | $200 | $180 |
| Consumo del primer lote con envío asignado | $400 | $412.25 |
| Inventario final con envío asignado | $200 | $207.75 |

A ahorra $20 en la compra entregada. En B, el consumo antes de envío es $379. Con el prorrateo resulta `379 × 620 / 570 ≈ 412.25`.

Con A quedan 500 g de base ($120), 20 ml de crema ($5), 50 g de fresas ($10), 20 g de chocolate ($5) y seis juegos ($60). La mezcla se agota. Esos $200 en insumos se pueden aprovechar en producciones futuras. Quedan además $200 en efectivo. Esta primera compra no cubre por sí sola las necesidades del mes.

## 4. Rendimiento y tamaño

Cada tamaño conserva su receta y sus piezas vendibles por lote. Un cambio de diámetro exige confirmar el rendimiento. El tamaño por sí mismo no se usa para deducir porciones.

- **Uso por pieza** = uso por lote / piezas vendibles. Para la base, `500 g / 4 = 125 g`. A $240 por 1,000 g, la base cuesta $30 por pieza.
- **Piezas posibles por insumo** = parte entera de `cantidad disponible / uso por pieza`. Se consideran solo los insumos requeridos con uso positivo, incluido el empaque.
- **Capacidad de la receta** = mínimo de esas capacidades. Con una presentación de cada fila se obtienen capacidades de 8, 4, 5, 5, 5 y 10 piezas, en el orden de la tabla. La mezcla limita el conjunto a cuatro.
- **Lotes enteros posibles** = parte entera de `capacidad de la receta / piezas por lote`. En el ejemplo se puede hacer un lote completo.

## 5. Costo, margen y punto de equilibrio

El margen deseado se expresa sobre el precio de venta. Aceptar valores desde 0 % inclusive hasta menos de 100 % y dividir el porcentaje entre 100 antes de usarlo en la fórmula. Para distribuir los fijos se usan las ventas previstas del mes.

| Concepto | Operación con A | Resultado |
| --- | --- | ---: |
| Trabajo por lote | 2 horas × $80 por hora | $160 |
| Variable por lote | $400 de consumo + $160 de trabajo + $40 de energía y refrigeración | $600 |
| Variable por pieza | $600 / 4 | $150 |
| Fijos por pieza a 20 ventas | $200 mensuales / 20 | $10 |
| Costo completo por pieza | $150 + $10 | $160 |
| Precio sugerido | costo completo / (1 − margen deseado) = $160 / 0.80 | $200 |
| Contribución por pieza | precio − variable unitario = $200 − $150 | $50 |
| Punto de equilibrio mensual | techo(fijos / contribución por pieza) = techo(200 / 50) | 4 piezas |

Aunque la compra y el costo variable por lote suman $600 cada uno, representan conceptos distintos. El variable incluye los $400 consumidos, el pago del trabajo y la energía. La contribución de $50 por pieza cubre primero los fijos. A 20 ventas, la ganancia por pieza es $40.

- **Ingresos** = precio de venta × piezas vendidas.
- **Costo mensual** = variable por pieza × piezas vendidas + gastos fijos.
- **Ganancia mensual** = ingresos − costo mensual = contribución por pieza × ventas − fijos.
- **Margen efectivo sobre ventas** = ganancia mensual / ingresos × 100, solo con ingresos positivos.

Con cero ventas y sin producción, la pérdida equivale a los gastos fijos. El margen, el costo completo unitario a ese volumen y el precio derivado de él quedan indefinidos. Con fijos positivos y contribución nula o negativa, ningún volumen cubre los gastos. Si el precio cubre el variable pero queda por debajo del costo completo, puede haber pérdida al volumen elegido y equilibrio a un volumen mayor.

## 6. Simular un descuento

El simulador conserva el precio original y aplica `precio original × (1 − descuento / 100)`. Al variar el volumen mantiene fijos el precio resultante, el costo variable por pieza y los gastos fijos mensuales. Se supone que la producción se ajusta a las ventas. No se modelan productos terminados sin vender.

| Escenario mensual | Ventas | Precio | Ingresos | Costo mensual | Ganancia | Margen |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original, 0 % | 20 | $200 | $4,000 | $3,200 | $800 | 20 % |
| Descuento del 10 %, mismo volumen | 20 | $180 | $3,600 | $3,200 | $400 | 11.11 % |
| Descuento del 10 %, producción ajustable | 34 | $180 | $6,120 | $5,300 | $820 | 13.40 % |
| Descuento del 10 %, lotes completos | 36 | $180 | $6,480 | $5,600 | $880 | 13.58 % |

Para alcanzar al menos $800 se necesita una contribución positiva. A $180 quedan $30 por pieza.

1. **Producción ajustable.** Las ventas mínimas son `techo((meta + fijos) / contribución)`. Con `techo((800 + 200) / 30)` resultan 34 piezas. Con 33 solo se ganan $790.
2. **Lotes completos.** Se necesitan `techo(34 / 4) = 9` lotes de cuatro, es decir, producir y vender 36 piezas. Ocho lotes dan 32 ventas y $760 de ganancia.

El objetivo es recuperar la **ganancia mensual**. Incluso con 36 ventas, el margen del 13.58 % sigue por debajo del 20 % original. Antes de ofrecer el descuento habría que validar pedidos y capacidad. Los cálculos no anticipan demanda.

## 7. Cambios que obligan a recalcular

| Cambio respecto al ejemplo | Resultado esperado |
| --- | --- |
| Borrar el precio propio de $240 de A | Se aplican $250/kg. La compra sube a $610, el consumo a $405, el variable por pieza a $151.25 y el costo completo a $161.25 con 20 ventas. B sigue en $620. |
| Volver a introducir $240 | Se recuperan la compra de $600 y el costo completo de $160. La referencia sigue siendo $250/kg. |
| Confirmar cinco piezas por lote con los mismos 500 g de base | Se usan 100 g de base por pieza a $24. Se necesitan cinco juegos de empaque. Revisar los demás insumos y confirmar el volumen mensual. |

Si en el último caso se conservan las demás cantidades, las horas y la energía, el empaque cuesta $50 por lote. El consumo sube a $410 y el variable por pieza queda en `(410 + 160 + 40) / 5 = $122`. Con cuatro lotes y 20 ventas, el costo completo es $132. Con cinco lotes y 25 ventas, es $130. Estos dos supuestos se distinguen para evitar cambiar las ventas sin confirmación.

Cada edición válida actualiza el comparador, los resultados, la base del simulador y los consejos. Si quedan datos pendientes, no presentar cifras ni recomendaciones de la versión anterior.
