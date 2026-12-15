# Plan de pruebas

## Fase 6.4.2 · precios y rentabilidad

El 14 de diciembre de 2026 se ejecutaron 146 pruebas focalizadas de IA. La ejecución final completa de Python pasó 431 de 431 en 5.47 s. Chrome pasó 41 de 41 en 117.37 s. TypeScript y Vite compilaron con avisos sobre directivas de `lucide-react`. Todos los servicios externos se simularon.

- Las 18 presentaciones exactas se comprobaron individualmente sin crear un cliente de Bedrock ni reservar. Se probaron equivalencias, incompatibilidades, pares parcialmente válidos, precios propios, abstención, rechazos y datos privados. El asesor conserva cifras y recomendaciones verificadas incluso con JSON inválido. El ejemplo de sensibilidad mantiene 1000, 800 y 600 MXN para ±10 %.
- Chrome verificó los mensajes de procedencia, las filas completas de título y explicación, tres escenarios alineados a 1366 px en ambos temas y la disposición apilada a 360 px en modo oscuro.
- La [actualización manual](despliegue-aws.md#fase-64--actualizar-solo-el-código-de-ia) usa `build/rendei-lambda-ai-v4.zip`, reproducido byte por byte con 22 archivos y 39 147 bytes. SHA-256 `CD3221097937BF5721450712E2ACC6C9DEACA90A75F65C07AF3014D579E5E46C`. Frente a v3 cambian únicamente `backend/assistants.py` y `backend/bedrock.py`.

### Diagnóstico sintético de Nova Lite

Los registros de v3 indican `invalid_selection` en precios e `invalid_json` en consejo. Sin las respuestas originales no se conoce la causa específica de cada rechazo. Las solicitudes siguientes prueban el contrato v4. No reconstruyen esas inferencias.

Desde la raíz, en PowerShell, el [generador local](../scripts/ai_diagnostic.py) usa los catálogos del repositorio y los mismos parámetros de Converse que la Lambda. No utiliza credenciales, reservas ni red. El ejemplo de precios incluye una coincidencia exacta y dos equivalencias. Solo las últimas llegan al modelo.

```powershell
.\.venv\Scripts\python.exe -m scripts.ai_diagnostic precios
.\.venv\Scripts\python.exe -m scripts.ai_diagnostic consejo
```

**Paso opcional para la responsable en AWS.** Cada ejecución del comando siguiente invoca Nova Lite directamente y puede generar costos fuera de los contadores de la aplicación. Solo usar datos sintéticos. Para probar las reservas e idempotencia, usar las rutas autenticadas de Rendei. Elegir una operación por vez, `precios` o `consejo`. Este paso no se ejecutó durante el desarrollo local.

```powershell
$op = "precios"
aws bedrock-runtime converse --region us-east-2 --cli-input-json "file://build/ai-v4-$op-request.json" --output json --no-cli-pager |
    Set-Content -Encoding utf8 -LiteralPath "build/ai-v4-$op-response.json"
```

Para reproducir localmente una salida completa de Converse con la misma operación y versión del código, ejecutar la línea que corresponda. No editar el texto generado. El informe solo incluye metadatos seguros. El código de salida es 0 para validación completa o parcial y 1 para rechazo. Mantener las capturas en `build`, fuera de Git.

```powershell
.\.venv\Scripts\python.exe -m scripts.ai_diagnostic precios --response build/ai-v4-precios-response.json
.\.venv\Scripts\python.exe -m scripts.ai_diagnostic consejo --response build/ai-v4-consejo-response.json
```

## Fase 6.4 · estabilización de IA

El 14 de diciembre de 2026 pasaron 391 pruebas Python en 5.11 s en una sola ejecución completa. TypeScript y Vite terminaron correctamente, con avisos de directivas de `lucide-react`. La primera ejecución de Chrome detectó que la prueba nueva intentaba usar la navegación de escritorio oculta en móvil. Tras abrir Consejos antes de cambiar el ancho y ampliar la prueba de cambio de identidad, la ejecución final pasó 40 de 40 en 117.90 s. Servicios AWS simulados.

- Se procesaron localmente la solicitud y respuesta originales de `build/ai-diagnostic-*.json`. Antes, `JSONDecodeError` al comienzo del texto. Después, 442 tokens de entrada y 79 de salida leídos de la captura, ocho sugerencias y tres observaciones validadas. Solo se diagnosticó uno de los cinco rechazos. La [fixture sanitizada](../tests/fixtures/nova_materials.json) permite probar ambas etapas sin archivos privados.
- [Pruebas de IA](../tests/test_ai.py) con JSON puro, bloques completos, formatos rechazados, motivos acotados, esquemas, deduplicación, herramientas, referencias, cuotas e idempotencia. Los casos de materiales incluyen cheesecake, vestido, velas, cerámica y cuaderno. La equivalencia de cremallera con cierre se valida contra el catálogo. La arcilla sin evidencia queda pendiente.
- En el ejemplo de cheesecake de A con precio propio de 240 MXN por kg de base, el plan vende 20 piezas a 200 MXN. Las referencias producen 880, 800 y 800 MXN de utilidad mensual. La sensibilidad de ±10 % produce 1000, 800 y 600 MXN. Se cubren pérdidas, utilidad nula e inventario histórico completo y parcial.
- [Chrome](../frontend/tests/projects.test.mjs) cubre cancelación, expiración, respuesta tardía, cuentas distintas, ausencia de persistencia de las respuestas, avisos de privacidad, tres variantes de 429 y sensibilidad a 360 px en modo oscuro.
- El paquete histórico `build/rendei-lambda-ai-v2.zip` contiene 22 archivos y 38 327 bytes. SHA-256 `3494EB619DBA67FB2E3ED091504E5835F7CAD553BC9EAE1AC958AD68AD321AF6`. Se verificaron los hashes de los cinco ZIP anteriores.

## Fase 6.3 · asistentes y cuotas

El 14 de diciembre de 2026 pasaron las 327 pruebas Python en una sola ejecución completa (4.57 s) y las 34 pruebas de Chrome (116.05 s). Se añadieron 42 casos Python y cuatro de navegador. TypeScript y el build de Vite terminaron correctamente, con los avisos de directivas de lucide-react. Los servicios de AWS se simularon.

```powershell
.\.venv\Scripts\python.exe -m pytest -q tests/test_ai.py tests/test_projects.py tests/test_references.py
Set-Location frontend
npm.cmd run build
npm.cmd test
Set-Location ..
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe scripts/package_lambda.py --ai
Get-FileHash build/rendei-lambda-ai-v4.zip -Algorithm SHA256
```

- [Backend](../tests/test_ai.py) cubre identidad, entradas, reserva previa, repeticiones concurrentes, expiración, cuotas, fallos, validación de Converse, instrucciones dentro de los datos, cuatro categorías, compatibilidad de unidades, precios pendientes y propios, origen de las 18 referencias y recálculo financiero. Se comprobaron los resultados de A y B y la comparación de rangos.
- [Chrome](../frontend/tests/projects.test.mjs) comprueba acceso de invitado, autenticación simulada, acciones explícitas, bloqueo durante consultas, revisión y alta individual en móvil, herramientas separadas, precios, cuota y respaldo. La [regresión de plantillas](../frontend/tests/simulation.test.mjs) cambia el presupuesto para generar una petición, ya que editar textos descriptivos no recalcula.
- ZIP reproducible, importado desde una extracción limpia sin SDK. El artefacto generado tiene 22 archivos y 36 071 bytes. SHA-256 `769C7F369174F6700CC254CDE0F05DAB11EFDD23F621B92E2E5DA086FCC6004B`.

Después de esta fase el responsable confirmó inferencias de Nova Lite, reservas en DynamoDB y recuperación de referencias desde S3. La comprobación local de 6.4 no mide latencia ni confirma todos los controles de consumo en producción.

## Fase 6.2 · cuentas, proyectos y reservas

El 14 de diciembre de 2026 pasaron 24 pruebas focalizadas del backend y las 285 de la suite completa en una única ejecución. Pasaron también 30 pruebas en Chrome, incluidas las 23 históricas. La compilación ejecutó TypeScript y Vite con las cuentas desactivadas por defecto. El aviso de directivas de `lucide-react` no impidió generar `dist`.

```powershell
.\.venv\Scripts\python.exe -m pytest -q tests/test_projects.py
Set-Location frontend
npm.cmd run build
npm.cmd test
Set-Location ..
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe scripts/package_lambda.py --projects
```

[Backend](../tests/test_projects.py) cubre autorización v2, aislamiento, revisión, manipulación de entradas, límites, cálculos y transacciones con un doble de DynamoDB en memoria. Comprueba concurrencia, cambio de día UTC, TTL, fallo cerrado y ZIP reproducible con importación aislada. El paquete de proyectos generado contiene 17 archivos y 24 716 bytes. Su SHA-256 es `B90164FF3A2F963D0ECC52BB58B5A0F66F322BE07D82E2998DB1F32096315032`.

[Chrome](../frontend/tests/projects.test.mjs) compila una variante en memoria y simula el proveedor y la API. Comprueba PKCE, nonce erróneo, limpieza de URL y borrador, renovación, expiración, cierre, guardado, consulta, confirmación, teclado y ancho de 360 px. La [regresión local](../frontend/tests/simulation.test.mjs) cubre invitado, ocho etapas y ambos temas. Quedan pendientes OAuth y recuperación reales, IAM, el autorizador, CORS, transacciones y concurrencia reales de DynamoDB, y la verificación del despliegue con dos cuentas.

## Fase 6.1 · referencias privadas

El 13 de diciembre de 2026 pasaron 141 pruebas focalizadas y las 261 de la suite completa en Python 3.11.9. Se ejecutaron desde la raíz con S3 simulado, sin credenciales, navegador ni compilación de React.

```powershell
.\.venv\Scripts\python.exe -m pytest -q tests/test_references.py tests/test_catalog.py tests/test_adapter.py tests/test_lambda.py tests/test_lambda_package.py
.\.venv\Scripts\python.exe -m pytest -q
```

[Las pruebas de referencias](../tests/test_references.py) cubren lectura local sin SDK, rutas explícitas, caché, configuración, límites, UTF-8, esquema, precisión, equivalencia y respaldo ante errores. El [ZIP extraído](../tests/test_lambda_package.py) conserva salud sin lecturas remotas y reproduce Simulation v1 en modo local, S3 simulado y timeout. Con precio de 200 MXN, A conserva costo unitario de 160 y utilidad mensual de 800 (400 con 10 % de descuento). B conserva utilidad mensual de 738.77. Quedan pendientes las [comprobaciones en AWS](despliegue-aws.md#10-activación-manual-de-s3).

## Fases 4.1 y 4.2

El 13 de diciembre de 2026 pasaron las 219 pruebas de Python en Windows con Python 3.11.9. Se conservaron las 177 anteriores y se añadieron 40 del handler y dos del paquete. No se modificó el frontend ni se repitieron las pruebas de navegador.

Con el entorno de desarrollo preparado, ejecutar desde la raíz en PowerShell. La primera línea selecciona las pruebas de Lambda y la segunda incluye toda la suite Python.

```powershell
.\.venv\Scripts\python.exe -m pytest -q tests/test_lambda.py tests/test_lambda_package.py
.\.venv\Scripts\python.exe -m pytest -q
```

[Las pruebas del handler](../tests/test_lambda.py) construyen eventos HTTP API v2 y comparan Simulation v1 con el adaptador para las cuatro categorías. Verifican salud, rutas, métodos, formatos, errores y privacidad de los registros. Comprueban el límite de 32 KiB con caracteres multibyte tanto en texto como en Base64.

[Las pruebas del ZIP](../tests/test_lambda_package.py) generan archivos temporales con el [empaquetador](arquitectura.md#paquete-y-configuración), comparan los bytes de dos compilaciones y revisan la lista de archivos y su integridad. Un proceso Python con `-I -S -B` carga únicamente la biblioteca estándar y la extracción limpia desde otro directorio de trabajo. Ejecuta salud, la regresión del cheesecake con descuento y el precio comercial de $200 para ambos proveedores.

Estas pruebas locales no verifican el runtime administrado de Linux, el arranque en frío, el enrutamiento y CORS reales de API Gateway, los permisos ni la entrega de registros a CloudWatch.

## Fase 3.3 · personalización del MVP

El 13 de diciembre de 2026 pasaron las 177 pruebas de Python y las 23 pruebas en Chrome. La fase añade 21 casos Python y seis de navegador a las suites de la fase 3.2. También finalizaron correctamente la comprobación de TypeScript y la compilación de Vite. Los comandos de reproducción siguen en la sección de la fase 3.2.

| Regresión | Resultado verificado |
| --- | --- |
| Plantillas y restablecimiento | Cancelar conserva la edición. Cambiar de plantilla durante una solicitud descarta los resultados anteriores. Vestido y vela cargan seis materiales cada uno. Restaurar recupera el ejemplo de A por $600. |
| Proyecto vacío y existencias | Crear una pulsera, agregar cordón, validar piezas enteras, cambiar a cm y m, probar precio cero y eliminar la última fila. Para 100 cm históricos valorados en $80 se consumen $20 y quedan $60. Sin valoración el costo queda pendiente. |
| M10–M14 · vainilla | Agregar 100 ml por $50 y consumir 10 ml por lote. Se suman $5 por lote y $1.25 por pieza. El variable unitario es $151.25, el completo $161.25, el pedido $650 y el inventario $245. B queda incompleto. Eliminar la fila recupera los resultados originales. |
| C01 · precio y gastos | Con $200 y 20 ventas se obtienen ingresos de $4,000, utilidad de $800 con A y $738.77 con B. Se verifican precio sugerido, margen, avisos y suma de los gastos variables. |
| S01–S04 · escenario | Proyectar 25 ventas a $220 antes del 10 % de descuento arroja $198 por pieza y $1,000 de utilidad. Se requieren dos lotes adicionales sobre la capacidad de 20. Restablecer recupera el plan original. |
| V05 · adaptación de pantalla | Las ocho vistas de artesanías se recorrieron a 1366 y 360 px sin desbordamiento horizontal. Se conserva el recorrido del ejemplo en los seis anchos y ambos temas. |

Ver [pruebas de personalización](../tests/test_personalization.py) y [pruebas en Chrome](../frontend/tests/simulation.test.mjs). Los recuentos corresponden a las suites ejecutadas localmente. Las tablas de fases anteriores conservan su alcance histórico.

## Fase 3.2 · estabilización local

El 12 de diciembre de 2026 se verificó el frontend compilado contra el servidor local en Windows con Python 3.11.9, pytest 8.4.2, Node.js 26 y Chrome. Pasaron las 156 pruebas de Python (108 originales del motor y 48 del adaptador y de HTTP) y las 17 pruebas de integración en Chrome. TypeScript y la compilación de Vite finalizaron correctamente. Los recuentos de las suites son distintos de los 39 casos de aceptación, algunos de los cuales incluyen tareas de fases posteriores.

Con las [dependencias locales](../frontend/README.md) preparadas, se pueden repetir ambas suites en PowerShell desde la raíz.

```powershell
.\.venv\Scripts\python.exe -m pytest -q
Set-Location frontend
npm.cmd run build
npm.cmd test
```

| Regresión | Acción y resultado comprobado |
| --- | --- |
| P0.1 · proveedor | Retener la respuesta al pasar de A a B y de B a A. La edición de presentación, envío y precio queda bloqueada durante el cambio. Al editar la base de B a $215, A conserva $600 y B pasa de $620 a $605 con envío. |
| P0.1 · orden de respuesta | Hacer varias ediciones seguidas y volver de B a A. Entregar la respuesta más antigua al final, incluso simulando un transporte que ignora la cancelación. Se conserva el último proveedor y el último precio. |
| P0.2 · recuperación | Probar margen de 100 % y 105 %, rendimiento cero y cantidad negativa. Corregir o restablecer durante una solicitud. Los errores se limpian, la navegación vuelve a funcionar y el ejemplo restablecido usa A, cuatro piezas y descuento cero. |
| P0.2 · reintento | Interrumpir la conexión o devolver HTTP 500. Los resultados previos se ocultan y el reintento recupera la edición sin recargar la página. También se puede cambiar de proveedor después del error. |
| P0.3 · contrato | Simular cuerpo vacío, JSON inválido, versión o tipo incompatibles, otro proveedor, campos faltantes y tipos incorrectos. La interfaz sigue disponible. Los estados HTTP 400, 422, 429 y 500 y el tiempo agotado permiten reintentar sin exponer diagnósticos internos. |
| M10, M12, M14 | Borrar precio, escribir cero, editar con coma decimal y cambiar presentación. Un signo aislado, una entrada incompleta o un formato mixto no activan la referencia ni envían solicitudes. |
| C04, C07 | Con cero lotes y $200 fijos, el mes arroja una pérdida de $200. El precio queda sin definir y el descuento se desactiva. Los errores de campo se identifican individualmente. |
| C01, S01, S03 | Verificar A con utilidad de $800, descuento de 10 % mediante teclado, utilidad de $400 y metas de 34 o 36 piezas. En B se comprueban consumo $412.25, inventario $207.75, variable por lote $612.25, costo completo $163.06, precio $203.83 y utilidad $815.31. |
| V04, V05 | Localizar el campo con error por teclado. Comprobar el paso activo y la ausencia de desbordamiento horizontal del ejemplo en las ocho vistas, dos temas y anchos de 1440, 1280, 1024, 768, 390 y 360 px. |

Las regresiones están en [test_adapter.py](../tests/test_adapter.py) y [simulation.test.mjs](../frontend/tests/simulation.test.mjs). Las comprobaciones de accesibilidad incluyen nombres, foco, asociación del error y teclado. Se usaron ventanas de Chrome con tamaños simulados. Quedan pendientes dispositivos físicos, lector de pantalla, pruebas contra AWS y la integración de consejos con IA.

En verificaciones adicionales fuera de las suites se repitieron 20 entradas al simulador con uso inmediato del teclado. El control conservó el foco al alternar entre 0 % y 10 % de descuento. También se probó una compilación en memoria con el prefijo local `/prueba/` y un límite de 600 ms. Se retuvo la primera solicitud y se redirigió el reintento manual al servidor local.

## Registro de referencia de la fase 2

**Fase 2 · motor local.** El 12 de diciembre de 2026 se ejecutó la suite con Python 3.11.9 y pytest 8.4.2 en Windows. Pasaron 108 pruebas y fallaron 0. Algunas funciones se ejecutan con varias entradas y otras cubren validaciones adicionales. Este recuento es distinto de los 39 casos de aceptación. No se midió cobertura de líneas.

| Alcance comprobado | Casos | Identificadores |
| --- | ---: | --- |
| Motor aprobado | 19 | M01–M05, M07, M09, M11–M13, M16, C01–C06, S01–S02 |
| Parcial | 10 | V06, M06, M08, M10, M14, M15, C07, S03, S04, S09 |
| Pendiente | 10 | V01–V05, S05–S08, S10 |

**Motor aprobado** indica que pytest verificó los resultados esperados del cálculo. **Parcial** identifica comprobaciones del motor con acciones de interfaz, consejos o integración aún pendientes. **Pendiente** indica que no se ejecutó ese caso. Ningún estado acredita una prueba de extremo a extremo de la aplicación.

## Reproducir y localizar las pruebas

Desde la raíz, con el [entorno local](../README.md) preparado, ejecutar `.\.venv\Scripts\python.exe -m pytest -q`. Para filtrar por identificador agregar, por ejemplo, `-k M03`. Los nombres de las funciones incluyen los identificadores. Algunas verifican más de uno.

| Archivo | Casos relacionados |
| --- | --- |
| [Catálogo y contrato JSON](../tests/test_catalog.py) | V06, carga de datos simulados, precisión y serialización |
| [Unidades](../tests/test_units.py) | M06 y conversiones en ambos sentidos |
| [Materiales](../tests/test_materials.py) | M01–M14 y S09, valoración inicial, envíos y empates |
| [Producción](../tests/test_production.py) | M15–M16, C01 y C07 |
| [Rentabilidad](../tests/test_profitability.py) | C01–C06 y precisión del punto de equilibrio |
| [Escenarios](../tests/test_scenarios.py) | S01–S04, cambios de costos e inmutabilidad |

La [especificación de producto](producto.md), los [cálculos de referencia](calculos.md) y la [arquitectura prevista](arquitectura.md) siguen siendo la base de aceptación. La prueba previa de Nova Lite por CLI fue independiente. Esta suite no llama a servicios externos.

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
| V06 | Cambiar de 10 a 12 cm y después volver a 10 cm. | Se pide revisar cantidades y confirmar el rendimiento por tamaño. No se inventan porciones. El tamaño original conserva su configuración. | 12 cm conserva cuatro piezas y deja intacto el original. Falta confirmar en pantalla. | 2026-12-12 | Parcial |

## Materiales, unidades y proveedores

| ID | Entrada o acción | Resultado esperado | Observado | Fecha | Estado |
| --- | --- | --- | --- | --- | --- |
| M01 | Comparar el primer lote con A y B. | A cuesta $600 con envío cero. B cuesta $570 más $50 de envío, total $620. A ahorra $20. Quedan $200 de efectivo con A. | A $600, B $620, ahorro $20 y efectivo libre $200. | 2026-12-12 | Motor aprobado |
| M02 | Revisar consumo y sobrantes de A. | Base $120, mezcla $160, crema $20, fresas $40, chocolate $20 y empaque $40. Consumo $400 e inventario $200. La mezcla se agota. | Consumo $400 e inventario $200. Mezcla restante 0 g. | 2026-12-12 | Motor aprobado |
| M03 | Seleccionar B y prorratear la entrega por importe. | El consumo de $379 antes del envío pasa a $412.25. Quedan $207.75 en inventario. La suma es $620. | $379 antes del envío, $412.25 con envío y $207.75 en inventario. | 2026-12-12 | Motor aprobado |
| M04 | Usar 500 g de una base de 1 kg a $240. Repetir con uso de 0.5 kg. | Ambas entradas dan un paquete, 125 g y $30 de base por pieza. Hay base para ocho piezas, pero la receta completa rinde cuatro, un lote entero. | Ambas unidades dan 125 g y $30 por pieza. La mezcla limita a cuatro. | 2026-12-12 | Motor aprobado |
| M05 | Registrar 0.1 L de crema por paquete y usar 80 ml a $25 el paquete. | La presentación equivale a 100 ml. Se consumen $20 por lote y 20 ml por pieza. | 100 ml de contenido, 20 ml por pieza y $20 consumidos. | 2026-12-12 | Motor aprobado |
| M06 | Intentar usar 500 ml de una base en kg o comparar juegos con gramos. | Se identifica la incompatibilidad. Se detiene el cálculo afectado y se solicita corregir la unidad. | Se rechaza la cotización incompatible. Falta la indicación en pantalla. | 2026-12-12 | Parcial |
| M07 | Requerir 1,001 g de base con paquetes de 1 kg. Repetir con 1 g disponible y luego con 1,001 g disponibles. | Se compran dos paquetes, uno y cero respectivamente. El faltante nunca es negativo. | Dos, uno y cero paquetes para las tres entradas. | 2026-12-12 | Motor aprobado |
| M08 | Reducir el presupuesto a $590. | Faltan $10 para A y $30 para B. Se advierte que ninguno cabe en el presupuesto aunque el consumo de A sea menor. | Faltan $10 con A y $30 con B. Falta el aviso visual. | 2026-12-12 | Parcial |
| M09 | Agregar un insumo de 100 g a $10 en A, usar 50 g, editar el uso a 100 g y quitar la fila. | La compra pasa a $610 y el consumo a $405, luego a $410. Al quitar la fila vuelven a $600 y $400. | Se recuperan los $600 de compra y $400 de consumo al quitar la fila. | 2026-12-12 | Motor aprobado |
| M10 | Borrar los $240 propios de A. Revisar también el simulador sin descuento y los consejos. | Se usa la referencia de $250. Compra A $610, B $620, ahorro $10, consumo A $405, variable $151.25 y costo completo $161.25 a 20 ventas. Precio sugerido $201.56. Se invalidan los consejos anteriores. | A $610, consumo $405, variable $151.25, completo $161.25 y precio $201.56. Faltan consejos. | 2026-12-12 | Parcial |
| M11 | Después de M10, volver a ingresar $240 en A. | Se conserva la referencia de $250 y B sigue en $230/kg. A vuelve a $600 de compra, $400 de consumo, $160 de costo completo y $200 de precio sugerido. | A $600 y B sin cambios. Costo $160 y precio $200. | 2026-12-12 | Motor aprobado |
| M12 | Escribir cero como precio propio de la base de A y después restaurar la referencia. | Cero se aplica como gratuito. Compra $360 y consumo $280. Al restaurar se aplican $250/kg y la compra es de $610. | El cero da compra de $360 y consumo de $280. Restaurar da $610. | 2026-12-12 | Motor aprobado |
| M13 | Dejar un insumo necesario de A sin precio propio ni referencia. | El precio queda pendiente. A no tiene total válido ni se declara ganador. No se arrastran resultados anteriores. | Precio pendiente, total y rentabilidad sin determinar. No se elige ganador. | 2026-12-12 | Motor aprobado |
| M14 | Cambiar la presentación de base de A de 1 kg a 500 g. | La referencia equivalente es $125 por paquete. Se solicita confirmar el precio propio. No se heredan $240 para el nuevo paquete ni se cambia B. | Referencia de $125 y precio propio ausente. Falta pedir confirmación en la interfaz. | 2026-12-12 | Parcial |
| M15 | Pasar a cinco piezas con 500 g de base. Confirmar los demás ingredientes sin cambios y usar cuatro lotes para 20 ventas. | Base de 100 g y $24 por pieza. Se consumen cinco juegos de empaque por $50. Consumo total $410, variable $122 y costo completo $132. Se actualizan comparador, simulador y consejos. | 100 g y $24 por pieza, cinco juegos, consumo $410, variable $122 y completo $132. Faltan consejos. | 2026-12-12 | Parcial |
| M16 | Repetir M15 conservando cinco lotes y confirmar 25 ventas. | Se proyectan 25 piezas. El costo completo es $130. El plan de empaques requiere 25 juegos, tres paquetes de diez para comprar el mes desde cero. | 25 piezas, tres paquetes de empaque al mes y costo completo de $130. | 2026-12-12 | Motor aprobado |

## Producción, rentabilidad y validaciones

| ID | Entrada o acción | Resultado esperado | Observado | Fecha | Estado |
| --- | --- | --- | --- | --- | --- |
| C01 | Revisar Producción y Resultados con A. | Trabajo $160 y energía $40 por lote. Variable $600 por lote y $150 por pieza. Costo completo $160, precio $200, ingresos $4,000, costos $3,200, ganancia $800 y margen 20 %. | Variable $150, completo $160, precio $200, utilidad $800 y margen 20 %. | 2026-12-12 | Motor aprobado |
| C02 | Mantener el precio en $200 y comparar tres y cuatro ventas con producción ajustable. | Tres ventas dejan una pérdida de $50. Cuatro cubren los gastos con ganancia cero. Equilibrio en cuatro piezas. | Con tres ventas se pierden $50 y con cuatro se alcanza el equilibrio. | 2026-12-12 | Motor aprobado |
| C03 | Probar márgenes de −1 %, 100 % y 105 %. Luego probar 0 %. | Los tres primeros se rechazan sin dividir entre cero. Al 0 % el precio sugerido es $160 con ganancia cero a 20 ventas. | Se rechazan los márgenes inválidos. Al 0 % el precio es $160. | 2026-12-12 | Motor aprobado |
| C04 | Indicar cero ventas y cero producción, con $200 fijos. | Ingresos cero, pérdida de $200 y margen indefinido. No se distribuyen fijos entre cero piezas ni se deriva un precio de ese volumen. | Ingresos cero, pérdida de $200, margen y costo completo indefinidos. | 2026-12-12 | Motor aprobado |
| C05 | Fijar precio de $155 a 20 ventas, por debajo del costo completo de $160. | La contribución es positiva, $5 por pieza. Hay pérdida de $100 a 20 ventas y equilibrio a 40 ventas. | Contribución $5, pérdida $100 y equilibrio a 40 ventas. | 2026-12-12 | Motor aprobado |
| C06 | Usar precios de $140 y $150 con variable de $150 y fijos de $200. | Con 20 ventas se pierden $400 y $200 respectivamente. No existe equilibrio ni meta alcanzable de $800 con esos costos. | Pérdidas de $400 y $200. Sin equilibrio ni meta alcanzable. | 2026-12-12 | Motor aprobado |
| C07 | Probar rendimiento cero, contenido de paquete cero, cantidad o tarifa negativa y ventas de 2.5 piezas. | Cada entrada se rechaza en su campo. Se conserva lo demás y no se generan cifras inválidas. | Se rechazan los valores inválidos. Falta verificar la corrección en el formulario. | 2026-12-12 | Parcial |

## Simulación, consejos y recuperación

| ID | Entrada o acción | Resultado esperado | Observado | Fecha | Estado |
| --- | --- | --- | --- | --- | --- |
| S01 | Abrir el simulador y cambiar de 0 % a 10 % con 20 ventas. | El original conserva $800 de ganancia. El escenario muestra precio $180, ingresos $3,600, costos $3,200, ganancia $400 y margen 11.11 %. | Precio $180, ingresos $3,600, costo $3,200, utilidad $400 y margen 11.11 %. | 2026-12-12 | Motor aprobado |
| S02 | Con descuento del 10 %, comparar 33 y 34 piezas con producción ajustable. | Se ganan $790 y $820. La primera cantidad entera que alcanza al menos $800 es 34. | 33 ventas dan $790 y 34 dan $820. La meta es 34. | 2026-12-12 | Motor aprobado |
| S03 | Con el mismo descuento vender ocho y nueve lotes completos. | Con 32 piezas se ganan $760. Con 36 se ganan $880. Se necesitan nueve lotes y se aclara que la demanda es incierta. | Ocho lotes dan $760 y nueve dan $880. Falta verificar el aviso de demanda. | 2026-12-12 | Parcial |
| S04 | Cambiar ventas y descuento y usar Restablecer. | El simulador vuelve a 0 %, 20 ventas, precio de $200 y ganancia de $800. El escenario original permanece intacto. | Repetir sin cambios recupera el original. Falta probar el control Restablecer. | 2026-12-12 | Parcial |
| S05 | Calcular y simular sin pedir IA. Luego solicitar un consejo y recibir una explicación válida. | Solo se invoca el modelo al solicitarlo. La respuesta identificada como IA explica las cifras comprobadas y sus límites. | — | — | Pendiente |
| S06 | Simular caída, tiempo agotado o límite de uso de Nova Lite. | Se conservan los cálculos. Aparece Reglas de cálculo con las metas de 34 o 36 ventas para el ejemplo descontado y se puede volver a revisar costos. | — | — | Pendiente |
| S07 | Recibir una respuesta que afirma que bastan 33 ventas o que garantiza demanda. | Se descarta la explicación y se muestran consejos identificados como Reglas de cálculo. | — | — | Pendiente |
| S08 | Cambiar el precio o el rendimiento antes de que llegue un consejo solicitado. | La respuesta anterior se descarta. Las cifras de comparación, simulación y consejos corresponden a la última edición confirmada. | — | — | Pendiente |
| S09 | Simular una falla de la API de cálculo o la ausencia de un precio imprescindible del catálogo. | Se identifican los datos que no se pueden validar. Se conservan las entradas y se permite reintentar o completarlas sin fabricar resultados. | La ausencia de precio deja el costo pendiente. Falta la recuperación ante falla de API. | 2026-12-12 | Parcial |
| S10 | En pruebas con datos ficticios, revisar el resumen enviado al modelo y los registros de operación. | El modelo recibe solo cifras y contexto mínimo. Los registros omiten cuerpos, recetas, datos de contacto, credenciales y respuestas del modelo. | — | — | Pendiente |
