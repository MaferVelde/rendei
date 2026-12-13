# Producto y criterios de aceptación

[Rendei](../README.md) busca responder tres preguntas de un negocio pequeño. ¿Me alcanza para comprar los insumos? ¿Qué precio cubre mis costos y mi trabajo? ¿Cuánto tendría que vender si bajo el precio?

Esta es la especificación de las ocho vistas. Los criterios se verificarán con los [casos de prueba](pruebas.md) y los [cálculos de referencia](calculos.md). La primera experiencia completa será la de repostería en Los Mochis.

## Identidad y navegación

| Elemento | Criterio |
| --- | --- |
| Marca aprobada D | Rendei. Símbolo de una R con tres barras ascendentes. |
| Descriptor y lema | «Rendimiento y decisiones inteligentes» y «Haz que tus ideas rindan». |
| Tipografía | Manrope para títulos e Inter para texto, etiquetas y cifras. |
| Tema claro predeterminado | Marfil `#FCF7EF`, verde `#00875A` y petróleo `#003D42`. |
| Tema oscuro | Fondo `#0B182E` y turquesa `#38E1D0`. |

Se conserva el verde aprobado como referencia de marca. Los verdes más oscuros de las maquetas claras se podrán usar como variantes de contraste. Los dos temas deben conservar los mismos datos y acciones.

- Mostrar el paso actual, la moneda MXN y el aviso de datos simulados en el ejemplo. Permitir avanzar, retroceder y revisar pasos desde la navegación superior. Si faltan datos, señalar qué campo requiere atención antes de mostrar resultados.
- Conservar los valores al volver o cambiar de tema. Si cambia un dato de origen, actualizar todas las vistas dependientes o marcarlas como pendientes hasta que se confirme la información necesaria.
- Desde 360 px, usar una columna, paso actual, botones anterior y siguiente y tarjetas de precio con etiquetas visibles. Se deben poder leer y editar todas las filas sin desplazamiento horizontal de la página.
- Con teclado, permitir recorrer controles en orden, ver el foco y operar el selector de tema, los formularios, las filas y el descuento. Explicar errores junto a su campo y acompañar colores y gráficas con texto y cifras.

## 1. Inicio

- **Crear mi emprendimiento** abre Tu idea con la selección de plantilla. **Producto personalizado** comienza con una lista vacía.
- **Probar el ejemplo** precarga los datos ficticios de Los Mochis, incluido el precio propio de la base, y abre Producto. Al volver a Tu idea se pueden editar los datos precargados.

## 2. Tu idea

- Permitir editar nombre del producto, descripción y presupuesto. El nombre del emprendimiento y la ciudad o región son opcionales. Avisar antes de reemplazar una plantilla modificada y permitir cancelar.
- Permitir revisar y editar las sugerencias de materiales. Aclarar que el trabajo, la energía y los gastos fijos se incorporan en Producción.
- En el ejemplo aparecen Los Mochis, Sinaloa, $800 MXN y la idea de vender cheesecakes enteros con base de brownie, crema batida, fresas y chocolate.

## 3. Producto

- Usar la categoría de Tu idea. Las plantillas incluyen cheesecake, vestido casual y vela aromática. El producto personalizado admite una variante libre.
- Registrar por tamaño sus propias cantidades, piezas vendibles por lote y lotes previstos al mes. El ejemplo propone cuatro piezas enteras de 10 cm por lote y cinco lotes al mes, equivalentes a 20 piezas si se vende toda la producción.
- Al cambiar el diámetro, pedir que se revisen las cantidades y se confirme el rendimiento. Los 10 cm son ilustrativos. El diámetro por sí solo no determina cuántas piezas ni porciones se obtienen. Admitir peso, volumen o talla cuando corresponda.

## 4. Materiales

- Permitir agregar, editar y quitar insumos. Cada fila identifica insumo, proveedor, contenido y unidad de la presentación, uso por lote con unidad, referencia estimada y precio propio opcional por paquete. Mostrar fuente, precio aplicado, uso por pieza y costo consumido.
- Permitir reemplazar el precio para esa presentación y proveedor y restaurar la referencia conservada. Un campo vacío usa la referencia, un cero indica gratuidad y la ausencia de ambos precios deja la fila pendiente. Un cambio de presentación exige convertir la referencia por unidad compatible y confirmar el precio propio antes de reutilizarlo.
- Mantener crema, fresas y chocolate en filas independientes. Ajustar los juegos de caja, cordón y etiqueta al número de piezas. Al modificar el rendimiento, pedir que se revisen los demás insumos.
- Indicar qué insumo limita la producción. Una presentación de base alcanza para ocho piezas, pero con una de cada fila se obtiene un lote completo de cuatro por la mezcla de cheesecake.
- Comparar los mismos requerimientos con paquetes completos y envío. Para el primer lote, A cuesta $600 y B $620. Mostrar el ahorro de $20, el consumo de $400 con A, el inventario restante de $200 y el saldo de efectivo de $200 por separado. Si falta presupuesto, cuantificar el faltante.

## 5. Producción

- Editar horas, tarifa, electricidad, gas, agua, refrigeración, transporte y otros variables por lote. Separar los fijos mensuales. Elegir margen objetivo y modalidad de precio. En Producto se definen la capacidad y las ventas mensuales por separado.
- Considerar disponibles el horno y la batidora del ejemplo. Al sumar $400 de materiales y empaque, dos horas a $80 y $40 de energía, mostrar $600 variables por lote, $150 por pieza y $10 adicionales por pieza por los $200 fijos a 20 ventas.

## 6. Resultados

- Distinguir el precio aplicado y el sugerido. Al usar precio comercial, comparar proveedores al mismo precio y señalar pérdidas, margen insuficiente y ventas que exigen más lotes.

- Identificar las ventas supuestas y el periodo mensual antes de impuestos. Desglosar por pieza $100 de materiales y empaque, $40 de trabajo, $10 de energía y $10 de fijos.
- Mostrar costo completo de $160, precio sugerido de $200, margen del 20 %, ganancia de $40 por pieza a ese volumen y equilibrio de cuatro ventas al precio sugerido.
- Para 20 ventas mostrar $4,000 de ingresos, $3,200 de costos y $800 de ganancia. Explicar pérdidas, márgenes indefinidos y situaciones sin equilibrio cuando correspondan.

## 7. Simulador

- Permitir sustituir el precio comercial antes de aplicar el descuento y modificar las ventas proyectadas sin alterar el plan. Indicar los lotes adicionales necesarios cuando se rebase la capacidad.

- Abrir con 0 % de descuento y las ventas del escenario original. La maqueta ilustra el paso de la demo al 10 % con 20 ventas. Permitir ajustar descuento y piezas vendidas sin sobrescribir el original. **Restablecer** debe recuperar el escenario de partida vigente.
- Al 10 % y con 20 ventas, comparar las ganancias de $800 y $400. Mostrar el nuevo precio de $180, ingresos de $3,600 y margen del 11.11 %.
- Distinguir las 34 ventas con producción ajustable de las 36 ventas en nueve lotes completos para alcanzar al menos $800. Hacer visibles los supuestos de costos constantes y venta de todo lo producido.

## 8. Consejos

- Mostrar para cada consejo una acción, las cifras que la sustentan y sus límites. Por ejemplo, validar pedidos antes de bajar el precio y comprobar la capacidad para preparar nueve lotes. Evitar prometer ventas.
- Etiquetar la fuente efectiva como **IA** o **Reglas de cálculo**. Si la IA falla o contradice al motor, conservar los resultados y ofrecer la explicación por reglas.
- Permitir volver al simulador, revisar los costos y regresar a Inicio. Si cambia un insumo, el tamaño, el rendimiento o la simulación, descartar las explicaciones anteriores y usar únicamente las cifras vigentes.
