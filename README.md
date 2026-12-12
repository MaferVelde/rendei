# Rendei

**Rendimiento y decisiones inteligentes** · Haz que tus ideas rindan.

Proyecto individual del **Hackathon AWS desde Cero** · Reto 2, **Inteligencia de Datos**.

Rendei ayudará a quienes venden productos por lote a decidir qué comprar, cuánto cobrar y qué volumen de ventas necesitarían para ofrecer un descuento. Separará el dinero necesario para comprar paquetes completos del costo de los insumos que realmente se usan. Incluirá el pago del propio trabajo.

## Estado del proyecto

Esta primera etapa contiene la especificación y los casos de aceptación. La interfaz, el motor de cálculo, el catálogo ejecutable, la API y el despliegue están pendientes. Se reportó una prueba local satisfactoria de Nova Lite por CLI. La integración web sigue pendiente.

| Recurso | Estado |
| --- | --- |
| Instalación y ejecución local | Pendiente. Aún no hay aplicación, dependencias ni comandos de arranque. |
| Demo | pendiente |
| Video | pendiente |
| Pruebas de la aplicación | Pendientes de implementación y ejecución. |

## Una decisión en Los Mochis, Sinaloa

**Si vendo 20 cheesecakes al mes, ¿cuántos tendría que vender con un descuento del 10 % para conservar mi ganancia?**

El ejemplo usa pesos mexicanos (MXN), inventario inicial cero y un presupuesto de $800 para la primera compra de insumos y empaques. Cada lote rinde cuatro cheesecakes enteros con base de brownie, crema batida, fresas y chocolate.

1. **Comparar la compra.** Con el precio propio de $240 por kilo de base, el pedido entregado cuesta $600 con A y $620 con B. Al elegir A quedan $200 en efectivo. Del pedido se consumen $400 y quedan otros $200 en inventario.
2. **Poner precio.** El trabajo y la energía suman $200 por lote. El costo variable es de $150 por pieza. Al vender 20 al mes, los gastos fijos elevan el costo completo a $160. Un margen del 20 % sobre la venta da un precio de $200. El equilibrio se alcanza con cuatro ventas.
3. **Probar el descuento.** A $180 por pieza, vender las mismas 20 reduce la ganancia mensual de $800 a $400 y el margen a 11.11 %.

Para ganar al menos $800 antes de impuestos se necesitarían **34 ventas** si la producción se ajusta por pieza, o **36 ventas** si se preparan y venden nueve lotes completos. Es una meta condicionada a los costos y a la capacidad de producción. La demanda se tendría que validar con pedidos.

## Recorrido previsto

Inicio → Tu idea → Producto → Materiales → Producción → Resultados → Simulador → Consejos.

La opción **Probar el ejemplo** llevará directamente al producto de repostería. Para reproducir la decisión, se podrá revisar el precio propio de la base, comprobar los costos, pasar del 0 % al 10 % de descuento y comparar los dos objetivos de ventas.

## Arquitectura prevista

La interfaz en React, TypeScript y Vite se publicaría en AWS Amplify. Una HTTP API de Amazon API Gateway conectaría la interfaz con AWS Lambda. El motor en Python usaría `Decimal` y un catálogo de prueba privado en Amazon S3. Al solicitar un consejo, Nova Lite en Amazon Bedrock explicaría cifras verificadas. Si falla, se mostrarían reglas de cálculo identificadas. CloudWatch recibiría métricas y errores sin contenido privado.

## Fuentes y límites

- Las presentaciones, precios, envíos, cantidades, gastos y ventas son ficticios. La [tabla de insumos](docs/calculos.md) distingue el valor de referencia de A ($250/kg) del precio propio del ejemplo ($240/kg).
- El presupuesto corresponde a la compra inicial. El capital para operar todo el mes dependerá de las reposiciones, los demás gastos y el momento de cobro.
- La proyección supone que se vende todo lo producido, con costos unitarios constantes. Excluye impuestos, cotizaciones en vivo y pronósticos de demanda.
- Repostería es la prioridad. Se prevén plantillas extensibles para confección y artesanías. Las categorías personalizadas quedan para una etapa posterior.

## Documentación y pruebas

| Documento | Qué permite revisar |
| --- | --- |
| [Producto](docs/producto.md) | Ocho vistas, marca, navegación, accesibilidad y criterios de aceptación. |
| [Cálculos](docs/calculos.md) | Datos de prueba, unidades, compras, consumos, rentabilidad y escenarios. |
| [Arquitectura](docs/arquitectura.md) | Flujo previsto, seguridad, control de uso y respaldo por reglas. |
| [Pruebas](docs/pruebas.md) | Entradas, resultados esperados y registro pendiente de cada caso. |

Los importes anteriores son resultados esperados para evaluar la futura aplicación. Aún no existe una suite que se pueda ejecutar.
