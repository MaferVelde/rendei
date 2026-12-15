# Rendei

**Rendimiento y decisiones inteligentes** · Haz que tus ideas rindan.

Proyecto individual del **Hackathon AWS desde Cero** · Reto 2, **Inteligencia de Datos**.

Rendei ayuda a quienes venden productos por lote a decidir qué comprar, cuánto cobrar y qué volumen de ventas necesitarían para ofrecer un descuento. Separa el dinero necesario para comprar paquetes completos del costo de los insumos que realmente se usan. Incluye el pago del propio trabajo.

## Estado del proyecto

Rendei permite configurar un emprendimiento en la [interfaz local de ocho vistas](frontend/README.md) con React, TypeScript y Vite. Un servidor de desarrollo conecta el [motor en Python](backend/rendei/), el [catálogo simulado](data/catalog_v1.json), las [plantillas](data/templates_v1.json) y el [ejemplo de cheesecake](data/examples/cheesecake_brownie.json). El motor funciona sin red, credenciales ni dependencias externas. Los consejos actuales se basan en reglas.

El MVP público usa Amplify, API Gateway, Lambda y referencias privadas de S3. **Mis emprendimientos**, Cognito y DynamoDB ya están desplegados. Se verificó el aislamiento entre dos cuentas en la fase 6.2. El autorregistro público sigue desactivado. El cálculo como invitado permanece disponible.

La Lambda de IA v3 está desplegada según la responsable del proyecto. La **fase 6.4.2** prepara localmente v4. El catálogo resuelve las coincidencias exactas sin inferencia. Nova Lite revisa equivalencias de nombres y prioriza recomendaciones calculadas por el motor. Consulta la [configuración de React](frontend/README.md#asistentes) y la [actualización manual de IA](docs/despliegue-aws.md#fase-64--actualizar-solo-el-código-de-ia).

| Recurso | Estado |
| --- | --- |
| Ejecución local | Motor con Python 3.11 e interfaz compilada con Node.js y npm. |
| Demo | [Rendei](https://rendei.amplify.app/) · Fase 6.3 |
| Video | pendiente |
| Pruebas | Pytest para motor, adaptador, HTTP local, handler y paquete extraído. Chrome con Playwright para la interfaz. |

Para recorrer la aplicación, sigue las [instrucciones del frontend](frontend/README.md). La configuración predeterminada usa `POST /api/simular` en el mismo origen. Se puede reintentar sin perder las ediciones o restablecer el ejemplo completo.

## Ejecutar el ejemplo y las pruebas

En PowerShell, crear el entorno una vez con Python 3.11. Si ya existe `.venv`, omitir la primera línea. Solo las pruebas requieren [dependencias de desarrollo](requirements-dev.txt).

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest -q
```

Para consultar el resultado mensual y comparar un descuento del 10 % desde la raíz del repositorio, ejecutar este ejemplo en PowerShell.

```powershell
@'
import json
from decimal import Decimal
from backend.rendei import calculate, load_project, simulate, to_payload

project = load_project()
result = to_payload(calculate(project))
print(json.dumps(result["data"]["monthly"], indent=2))
comparison = simulate(project, discount=Decimal("10"))
print(comparison.required_units, comparison.required_units_full_batches)
'@ | .\.venv\Scripts\python.exe -
```

El primer bloque de salida contiene la ganancia mensual de $800. La última línea muestra `34 36`. El [contrato de salida](docs/calculos.md) también permite serializar el cálculo o la simulación completos con `json.dumps(to_payload(resultado))`.

## Una decisión en Los Mochis, Sinaloa

**Si vendo 20 cheesecakes al mes, ¿cuántos tendría que vender con un descuento del 10 % para conservar mi ganancia?**

El ejemplo usa pesos mexicanos (MXN), inventario inicial cero y un presupuesto de $800 para la primera compra de insumos y empaques. Cada lote rinde cuatro cheesecakes enteros con base de brownie, crema batida, fresas y chocolate.

1. **Comparar la compra.** Con el precio propio de $240 por kilo de base, el pedido entregado cuesta $600 con A y $620 con B. Al elegir A quedan $200 en efectivo. Del pedido se consumen $400 y quedan otros $200 en inventario.
2. **Poner precio.** El trabajo y la energía suman $200 por lote. El costo variable es de $150 por pieza. Al vender 20 al mes, los gastos fijos elevan el costo completo a $160. Un margen del 20 % sobre la venta da un precio de $200. El equilibrio se alcanza con cuatro ventas.
3. **Probar el descuento.** A $180 por pieza, vender las mismas 20 reduce la ganancia mensual de $800 a $400 y el margen a 11.11 %.

Para ganar al menos $800 antes de impuestos se necesitarían **34 ventas** si la producción se ajusta por pieza, o **36 ventas** si se preparan y venden nueve lotes completos. Es una meta condicionada a los costos y a la capacidad de producción. La demanda se tendría que validar con pedidos.

## Recorrido local

Inicio → Tu idea → Producto → Materiales → Producción → Resultados → Simulador → Consejos.

En **Crear mi emprendimiento**, elige repostería, corte y confección, artesanías o **Producto personalizado** para comenzar con una lista vacía. Ajusta el rendimiento, los consumos, las existencias y las cotizaciones de A y B. En Producción puedes fijar un precio comercial y comparar la ganancia con cada proveedor en Resultados. El simulador permite cambiar precio, ventas y descuento sin sobrescribir el plan.

La opción **Probar el ejemplo** lleva directamente al producto de repostería. Para reproducir la decisión, revisa el precio propio de la base, comprueba los costos, pasa del 0 % al 10 % de descuento y compara los dos objetivos de ventas.

## Arquitectura prevista

El motor financiero sigue usando `Decimal` y Simulation v1. Los proyectos se guardan solo por acción explícita, con un máximo de 20 por cuenta y 10 consultas financieras por proyecto. El [diseño de almacenamiento y cuotas](docs/arquitectura.md#proyectos-y-cuotas) separa las responsabilidades de cada función. Las respuestas de IA son temporales. Los [rangos de precios](data/price_references_v1.json) proceden de los proveedores simulados A y B y carecen de verificación comercial.

## Fuentes y límites

- Las presentaciones, precios, envíos, cantidades, gastos y ventas son ficticios. La [tabla de insumos](docs/calculos.md) distingue el valor de referencia de A ($250/kg) del precio propio del ejemplo ($240/kg).
- El presupuesto corresponde a la compra inicial. El capital para operar todo el mes dependerá de las reposiciones, los demás gastos y el momento de cobro.
- La proyección supone producción ajustada a las ventas y costos unitarios constantes. Si las ventas superan la capacidad, se indican los lotes adicionales necesarios. No se valora producto terminado sin vender ni se garantiza demanda.

## Documentación y pruebas

| Documento | Qué permite revisar |
| --- | --- |
| [Producto](docs/producto.md) | Ocho vistas, marca, navegación, accesibilidad y criterios de aceptación. |
| [Cálculos](docs/calculos.md) | Datos de prueba, unidades, compras, consumos, rentabilidad y escenarios. |
| [Arquitectura](docs/arquitectura.md) | Flujo previsto, seguridad, control de uso y respaldo por reglas. |
| [Pruebas](docs/pruebas.md) | Trazabilidad de los 39 casos originales, resultados del motor y verificaciones pendientes. |

Las pruebas locales contrastan estos importes con cálculos dinámicos y verifican la personalización y la recuperación de la interfaz. La validación en la nube del paquete v4 queda pendiente.
