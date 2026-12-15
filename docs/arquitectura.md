# Arquitectura local y propuesta para AWS

## Implementación local de la fase 3.3

[Rendei](../README.md) funciona con ocho vistas locales, un adaptador HTTP de desarrollo y el motor financiero Python. La responsable confirmó el despliegue de la Lambda de IA v3. La fase 6.4.2 prepara v4 localmente.

1. [El formulario](../frontend/src/validation.ts) conserva los textos de edición y detecta entradas vacías, incompletas e inválidas. [El hook de simulación](../frontend/src/hooks/useSimulation.ts) espera 500 ms y envía solo formularios válidos. Conserva la versión si los datos del cálculo son idénticos, incluso al editar negocio, ciudad o descripción. Cancela solicitudes obsoletas y descarta respuestas de versiones antiguas. Ante 429 permite reintento manual. La causa de los fallos de red observados en producción sigue sin confirmarse.
2. [Las plantillas de interfaz](../frontend/src/templates.ts) construyen un formulario independiente a partir del ejemplo y los [datos versionados](../data/templates_v1.json). El formulario controla las filas incluso sin resultados. Cada alta recibe un identificador estable y cada oferta se identifica por proveedor y material. Al eliminar una fila se descartan ambas ofertas. Cambiar de plantilla invalida la solicitud anterior. Durante la sincronización de otro proveedor se deshabilitan su presentación, precio y envío. Los resultados económicos requieren una respuesta de la versión actual y el rendimiento confirmado.
3. [El cliente HTTP](../frontend/src/api/calculations.ts) usa el mismo origen por defecto o la base pública configurada en Vite. Valida el estado HTTP, el JSON, la envoltura de Simulation v1, el proveedor y los campos utilizados de ambos escenarios. Distingue valores nulos y cero. Ante errores presenta mensajes locales y ofrece reintento manual. El tiempo de espera predeterminado es de diez segundos.
4. [El servidor de desarrollo](../frontend/local.py) sirve la compilación en la interfaz de bucle local, acepta JSON de menos de 32 KiB por `POST /api/simular` y traduce errores a respuestas HTTP. [El adaptador](../frontend/adapter.py) valida las entradas, adapta el proyecto y llama a `simulate` y `to_payload`. No depende del servidor ni modifica el proyecto base.

### Entrada de la simulación

El formulario anterior sigue siendo válido. Sin categoría ni lista de materiales se utiliza el ejemplo de repostería. Una lista vacía se edita en React y no se envía al motor. La descripción, el negocio y la ciudad se conservan en la interfaz.

| Entrada de `POST /api/simular` | Uso |
| --- | --- |
| `category`, `product`, `size`, `weight`, `variant` | Plantilla y producto con diámetro en cm, peso en g, talla o variante. |
| `materials` | Lista ordenada de identificadores únicos. Por cada identificador se envían `name_`, `use_`, `unit_`, `basis_` (`batch` o `piece`), `stock_` y `value_` seguidos del identificador. |
| `pack_A_base`, `packUnit_A_base`, `price_A_base` | Ejemplo de presentación, unidad y precio por proveedor y material. El adaptador recupera las referencias por categoría e identificador. Un material nuevo carece de referencia. |
| `energy`, `gas`, `water`, `refrigeration`, `transport`, `other`, `fixed` | Electricidad y otros variables por lote. Solo `fixed` es mensual. |
| `sales`, `priceMode`, `commercial` | Ventas mensuales del plan, modalidad `suggested` o `commercial` y precio definido en esta última. |
| `scenarioPrice`, `scenarioSales`, `discount` | Sustituciones opcionales y descuento del escenario. El motor conserva el original. |

## Lambda y HTTP API v2

El [handler](../backend/lambda_function.py) usa **Python 3.11** (`python3.11`) y conserva el punto de entrada **`backend.lambda_function.lambda_handler`**. La integración de referencias de la fase 6.1 ya está desplegada.

`lambda_handler(event, context)` recibe eventos con `version: "2.0"`, método en `requestContext.http.method` y ruta en `rawPath` o, si falta, `requestContext.http.path`. Las rutas deben llegar sin prefijo de etapa. La respuesta proxy incluye `statusCode`, `headers`, `body` como texto JSON y `isBase64Encoded: false`.

| Solicitud o condición | Respuesta del handler |
| --- | --- |
| `GET /api/health` | 200 con `{"status":"ok"}`. No calcula ni consulta servicios externos. |
| `POST /api/simular` | 200 con Simulation v1. Acepta el formulario descrito arriba con `Content-Type: application/json` y cuerpo UTF-8. |
| Evento inválido, tipo incorrecto, cuerpo ausente, JSON, UTF-8 o Base64 inválidos, o tamaño excesivo | 400 con `error`. Igual que el servidor local, admite de 1 a 32 767 bytes, medidos después de decodificar Base64 si `isBase64Encoded` es verdadero. |
| Ruta desconocida o método incorrecto en una ruta conocida | 404 o 405 respectivamente. El 405 incluye `Allow`. |
| Datos inválidos para el cálculo | 422 con `error` y, para `FieldError`, `field`. |
| Excepción inesperada | 500 con un mensaje genérico. |

El handler lee las fracciones JSON con `Decimal` y llama a `frontend.adapter.evaluate`. El motor conserva las fórmulas y el redondeo de Simulation v1. El registro JSON contiene solo el identificador de solicitud disponible, método, ruta conocida, estado, duración en milisegundos y categoría de error cuando corresponde. Los valores desconocidos de ruta y método se sustituyen por etiquetas fijas.

### Paquete y configuración

Desde la raíz del repositorio en PowerShell, con el entorno Python preparado, ejecutar

```powershell
.\.venv\Scripts\python.exe scripts/package_lambda.py
```

El [empaquetador](../scripts/package_lambda.py) genera **`build/rendei-lambda.zip`**. La carpeta `build/` ya está ignorada por Git. El ZIP conserva las rutas de importación del handler, `frontend/adapter.py`, los diez módulos de `backend/rendei/` y los tres JSON de `data/` (catálogo, plantillas y ejemplo de cheesecake). El modo local funciona sin SDK. Para S3 se usa boto3 del runtime administrado. Al añadir módulos o datos, actualizar la lista explícita de archivos y las [pruebas del paquete](pruebas.md#fases-41-y-42).

En desarrollo, dejar `VITE_API_BASE_URL` vacío y usar el [servidor local](../frontend/README.md), que conserva su ruta de simulación. El endpoint de salud pertenece al handler. Para una futura publicación, configurar en Vite la base HTTPS pública de la API sin `/api/simular` y recompilar. Nunca colocar credenciales en `VITE_*`.

En producción, **API Gateway será responsable de CORS**. Configurar el origen autorizado de la interfaz, los métodos GET y POST, la cabecera Content-Type y las solicitudes previas OPTIONS. El handler no emite cabeceras CORS. Si API Gateway rechaza una solicitud antes de invocar la función, la respuesta puede diferir de la tabla.

### Referencias privadas de la fase 6.1

El primer POST con cuerpo válido importa el adaptador y construye `BASE` mediante `load_project()`. Salud no importa el adaptador. Una ruta explícita de catálogo sigue leyendo el archivo indicado. La Lambda financiera conserva las plantillas y el ejemplo locales. React compila los mismos JSON.

El [cargador](../backend/rendei/references.py) valida primero la copia empaquetada. En [modo S3](despliegue-aws.md#10-activación-manual-de-s3) limita el tamaño declarado y leído a 64 KiB y exige UTF-8, JSON sin claves duplicadas, versión entera 1 y datos simulados. Comprueba los campos de cada esquema, identificadores, unidades, presentaciones y precios finitos no negativos. Usa `Decimal` para las fracciones. Exige igualdad de los documentos, incluido el orden de las listas. El formato, el orden de claves y LF/CRLF pueden variar. Los cambios de precios requieren sincronizar frontend, paquete y referencias.

La caché en memoria distingue referencia, fuente, bucket y clave. Con configuración estable hace un intento por objeto y entorno (conexión de 1 s, lectura de 2 s, sin reintentos). Una configuración incompleta, falla del SDK, descarga inválida o divergencia deja el respaldo local en caché hasta renovar el entorno. El evento JSON `reference_cached` registra una vez la fuente y validación de la copia elegida, versión y motivo general del respaldo.

La Lambda de IA usa `load_reference("prices")` para los [precios v1](../data/price_references_v1.json) y el adaptador usa `load_reference("catalog")`. Se conserva la validación contra la copia empaquetada y el respaldo local. Las plantillas permanecen en el ZIP.

## Proyectos y cuotas

Las fases 6.1 y 6.2 ya están desplegadas. Los cálculos y salud siguen siendo públicos. Las [rutas privadas](despliegue-aws.md#fase-62--proyectos-privados) usan una función distinta.

### Identidad y privacidad

El acceso administrado de Cognito usa Authorization Code con PKCE. `oidc-client-ts` crea el estado, gestiona el verificador y valida el nonce generado con `State`. `react-oidc-context` procesa el retorno. El navegador elimina los parámetros del callback y conserva la sesión en `sessionStorage`. Antes del vencimiento renueva si hay refresh token. Al expirar, recibir 401 o cerrar sesión se descarta la vista privada. El cierre explícito también redirige al logout de Cognito. Solo el cliente de proyectos añade el access token. Las URL de retorno y salida requieren un origen autorizado.

El borrador temporal es opcional, con vigencia de 15 minutos y eliminación al restaurar o descartar. Guardar en DynamoDB siempre exige una acción del usuario. Evitar datos personales en formularios. Eliminar un proyecto elimina sus consultas del elemento. **La eliminación de cuenta no está implementada**. Para atenderla, verificar al solicitante, bloquear el acceso, identificar su `sub`, borrar sus proyectos y contador, tratar los contadores diarios según retención y eliminar la identidad en Cognito mediante un proceso administrativo separado. Borrar solo la identidad dejaría datos huérfanos.

### Datos y concurrencia

- `rendei-projects` usa `pk=USER#{sub}` y `sk=PROJECT#{uuid4}`. El [handler](../backend/projects_lambda.py) obtiene el propietario exclusivamente de `requestContext.authorizer.jwt.claims.sub` y comprueba token de acceso, scope, emisor y cliente. No interpreta JWT enviados por el navegador. Las lecturas por clave ajena o inexistente dan el mismo 404.
- Cada proyecto guarda ID, título, categoría, estado, fechas UTC, `schemaVersion=1`, `catalogVersion=1` y `revision`. Los atributos `formData`, `simulation`, `summary` y `savedQueries` contienen JSON compacto en cadenas para conservar orden e importes decimales. El borrador admite entradas incompletas. Para completar, la Lambda ejecuta el adaptador con las referencias empaquetadas. Solo el servidor genera Simulation v1.
- Hasta 10 consultas explícitas con tipo `simulation`, versión, fecha, catálogo, entradas y resumen comprobado. Recuperarlas recalcula el escenario. No se admite contenido de IA. Límites de 32 KiB por solicitud, 40 materiales y 192 KiB por elemento serializado.
- La creación y eliminación incluyen `sk=META#PROJECTS` en la misma transacción, con incremento condicionado a menos de 20 o decremento condicionado a saldo positivo. PUT y DELETE requieren la revisión vigente. Un conflicto requiere reabrir el proyecto. El listado usa Query por propietario y prefijo, con proyección de resúmenes y hasta cinco por página. El cursor solo contiene el UUID. No hay TTL en proyectos.

### Reserva previa a IA

El [cliente Bedrock](../backend/bedrock.py) llama a [`reserve`](../backend/ai_usage.py) inmediatamente antes de una única invocación. Solo un retorno normal autoriza esa llamada. Una transacción escribe la reserva e incrementa tres contadores en `rendei-ai-usage`, cada uno condicionado a estar por debajo del límite.

| pk | sk | Límite predeterminado |
| --- | --- | --- |
| `USER#{sub}` | `DAY#{AAAA-MM-DD}#{operación}` | materiales 5, precios 10, consejo 5 |
| `GLOBAL` | `DAY#{AAAA-MM-DD}` | 200 |
| `GLOBAL` | `HACKATHON` | 1000 acumuladas, sin TTL |

El día cambia a las 00:00 UTC mediante claves nuevas. `expiresAt` marca en segundos Unix el inicio del segundo día siguiente para limpieza de los diarios. Un límite de cero bloquea la operación. La cuarta escritura es un Put condicional con `pk=USER#{sub}`, `sk=REQUEST#{operación}#{requestId}`, huella SHA-256 del JSON canónico y expiración a 24 horas. La clave bloquea incluso una carga distinta con el mismo ID. Se compara la expiración en la condición sin esperar al borrado físico. El token interno de transacción es independiente del ID del navegador. No se reutilizan reservas ni se devuelven cuotas.

| Caso | Respuesta |
| --- | --- |
| ID reservado, incluso con entradas distintas | 409, sin inferencia ni nuevos incrementos |
| Cuota agotada | 429, sin inferencia |
| Reserva incierta, conflicto no clasificado o DynamoDB indisponible | 503, sin inferencia ni reintento automático |
| IA desactivada, configuración inválida o ninguna opción compatible | 200 con reglas, sin reserva |
| Timeout de Converse o respuesta inválida o truncada | 200 con reglas si la función puede responder. Se conserva la reserva |
| Timeout de navegador o Gateway | Resultado incierto. No repetir automáticamente. Una consulta nueva con otro UUID puede consumir otra cuota |

### Asistentes privados de la fase 6.3

La [Lambda independiente](../backend/ai_lambda.py) reutiliza el contexto JWT y el lector de JSON de proyectos. Requiere POST v2, cuerpo UTF-8 de hasta 32 KiB y `requestId` UUID v4. La respuesta contiene `version=1`, `operation`, `source` (bedrock o rules), `data` y motivo opcional. El [contrato de salida](../backend/assistants.py) admite identificadores permitidos y nombres de insumos validados. Se rechazan claves extra, identificadores repetidos, índices ajenos, prosa libre, llamadas a herramientas, números no admitidos y respuestas sin fin de turno. Solo se registra estado operativo, duración, validación, respaldo, error controlado y tokens disponibles.

| POST | Entradas además de requestId | Salida en data |
| --- | --- | --- |
| `/api/ia/materiales` | `category`, `product`, `description` y `materials` opcional con nombres existentes | `summary`, `items` con tipo, nombre, unidad, motivo y revisión, y `observations` |
| `/api/ia/precios` | `category` e `items` con nombre `name`, presentación `quantity` en texto, `unit` y booleano `confirmed` | Filas por índice con procedencia, precio y rango cuando aplica, moneda, método e incertidumbre |
| `/api/ia/consejo` | `formData` financiero, `compareRanges` booleano y `costVariationPct` entero de 1 a 50, ambos opcionales | Métricas recalculadas, recomendaciones vinculadas, `ranges` y `sensitivity` independientes |

### Validación y revisión en la fase 6.4

Se conservan el modelo fijo, el contexto de hasta 16 KiB y una llamada por reserva. El sistema pide JSON puro. El analizador acepta también un único bloque completo con tres acentos graves, etiqueta opcional `json` y saltos LF o CRLF. El límite de 8192 bytes se aplica antes de retirar delimitadores. Se exige `end_turn`, rol de asistente y un único contenido de texto. Tras validar el JSON estricto y sus claves únicas, cada asistente valida su esquema.

El registro operativo distingue `unexpected_response_shape`, `unexpected_stop_reason`, `response_too_large`, `invalid_json`, `invalid_schema`, `unknown_reference` e `invalid_selection`. El cliente sigue recibiendo el respaldo con `reason=invalid_output`. Se omiten cuerpos, prompts, identificadores privados y cifras de usuario. Evitar datos personales al describir un producto, pues el filtrado de contactos no es exhaustivo.

Para materiales se conservan `ids` y `checks`. El modelo puede añadir `new` con objetos de cuatro campos exactos. El nombre `name` admite de 2 a 48 caracteres tras normalización y hasta cinco palabras. Se restringen caracteres y expresiones de riesgo. El campo `type` admite principal, consumible, empaque o herramienta. La unidad `unit` admite g, kg, ml, l, cm, m, pieza o juego. Solo las dos últimas son válidas para equipo. Se exige `requiresReview=true`. Se admiten hasta ocho sugerencias combinadas y de una a tres observaciones conocidas. Se omiten nombres repetidos o ya presentes. Python proporciona la justificación. Las herramientas se muestran aparte y los insumos se agregan solo por confirmación, con consumo y precios en blanco. La validación léxica no certifica la pertinencia, clasificación o denominación comercial de un nombre nuevo.

Desde v3, si faltan observaciones en una lista vacía se usan unidad y equipo. Se validan las propuestas nuevas por separado tras comprobar el esquema y el límite combinado. Una respuesta sin propuestas es válida. Si todas fallan, se usa el respaldo.

### Precios y consejo en v4

Las 18 presentaciones en MXN se derivan de los JSON de catálogo y plantillas. La base corresponde a A y los extremos al menor y mayor precio simulado entre A y B, sin envío. Se convierten únicamente unidades compatibles con Decimal. Se conserva todo precio propio.

1. Una coincidencia única por categoría, nombre normalizado y presentación compatible se calcula directamente. Las filas ambiguas, incompatibles, sin evidencia o con texto censurado quedan pendientes. Si no hay parejas por revisar, la API responde con `source=rules` y `reason=catalog` o `no_candidates`. El registro indica `validation=deterministic`, sin respaldo, reserva ni invocación.
2. Para una equivalencia lingüística revisada, el servidor asocia una clave efímera con una sola fila y referencia compatible. Nova recibe solo esas parejas, sin precios ni índices del formulario. Puede aceptar claves mediante `{"matches":["p1"]}` o abstenerse con `{"matches":[]}`. Se ignoran claves repetidas, desconocidas y entradas malformadas en listas de hasta 40 elementos. Una lista no vacía sin ninguna selección válida activa el respaldo con `invalid_price_selection`. Las coincidencias exactas se conservan. Todos los importes provienen del catálogo.
3. El asesor recibe métricas verificadas y un diccionario de acciones disponibles. El contrato interno sigue siendo un objeto mínimo, por ejemplo `{"priorities":["cost"]}`. Se exigen de una a tres claves distintas, ordenadas y aplicables. Una clave desconocida activa el respaldo con `invalid_advice_id`. Las frases y resultados provienen del servidor.

El registro `validation=partial` incluye solo recuentos de selecciones aceptadas y descartadas junto a la telemetría operativa habitual. En precios esos recuentos corresponden exclusivamente a la selección del modelo. Se conserva la respuesta pública v1. Una reserva generativa sigue autorizando un solo intento. Las consultas puramente deterministas no reservan identificador ni consumen cuota.

### Comparaciones independientes

- `compareRanges` vuelve a ejecutar el motor con mínimo, base y máximo a precio de venta y volumen fijos. Respeta precios propios, requiere una referencia exacta por cada importe pendiente y omite la comparación si no puede calcularla. En las 18 referencias la base coincide con el máximo.
- `costVariationPct` solicita un supuesto hipotético de compra. La interfaz propone 10 %. Python adapta una copia del formulario y ejecuta `simulate` con precios de paquete del proveedor activo multiplicados por 1 ± el porcentaje, incluidos precios propios y empaques. El motor consume primero existencias al valor histórico. Solo varía el costo de la compra nueva que se consume en el lote. Se conserva el prorrateo del envío y la proyección del costo por pieza del motor. No se revalúan existencias ni se modela una reposición mensual adicional.
- Se mantienen precio y ventas originales, rendimiento, mano de obra, energía, envío y gastos fijos. El descuento y el volumen alternativo del simulador siguen en su escenario independiente. El modelo no calcula ni recibe estas variantes. El formulario y las referencias permanecen intactos.
- `data.sensitivity` es nulo si no se pide. Incluye `percent` y filas `favorable`, `base` y `adverse` con utilidad mensual `profit`, diferencia `difference` en MXN y `percentChange` sobre el valor absoluto de la utilidad base. Si la base a centavos es cero, el porcentaje es nulo. Se usa Decimal y se redondea la salida a dos decimales. También está disponible en el respaldo por reglas.

El HTTP 429 por cuota reservada en DynamoDB incluye `code=ai_quota_exceeded`. El navegador distingue señales explícitas de limitación de frecuencia si están disponibles por CORS. Sin ellas muestra un límite temporal de origen incierto. No se reintenta. El cambio de identidad desmonta el estado privado, aborta solicitudes e invalida respuestas tardías. Cancelar no revierte una reserva ya efectuada. Solo se guardan las ediciones aceptadas cuando el usuario guarda su proyecto. La persistencia de respuestas generativas queda pendiente.

## Flujo propuesto para AWS

| Paso | Componente previsto | Responsabilidad |
| --- | --- | --- |
| 1. Captura | React y TypeScript, compilados con Vite y publicados en AWS Amplify | Guiar las ocho vistas, conservar los datos durante la sesión y validar los campos antes de enviarlos. |
| 2. Solicitud | Amazon API Gateway con HTTP API | Recibir por HTTPS una solicitud acotada de cálculo o consejo y dirigirla a Lambda. |
| 3. Referencias | AWS Lambda y Amazon S3 privado | Leer el catálogo simulado con su versión, moneda, localidad, unidades, presentaciones, proveedores y precios estimados. El navegador no accede al bucket. |
| 4. Cálculo | Python en Lambda con `Decimal` | Validar las entradas, resolver precios propios, normalizar unidades, comparar compras y aplicar las [fórmulas](calculos.md). Devolver el desglose, los supuestos y los avisos. |
| 5. Presentación | Interfaz web | Mostrar el resultado vigente, comparar escenarios y distinguir precios estimados de los capturados. |
| 6. Explicación opcional | Lambda, Amazon Bedrock con Nova Lite o reglas de cálculo | Al pedir un consejo, verificar el escenario y explicar solo sus cifras. Indicar la fuente real de la respuesta. |

CloudWatch recibiría métricas de operación y errores depurados a lo largo de este flujo.

### Consistencia de los resultados

- La interfaz propone valores. Lambda valida tipos, cantidades, unidades compatibles, rangos y combinaciones de proveedor y presentación. El precio propio se aplica a la solicitud y conserva intacto el catálogo.
- El motor determina los importes y las metas. Al pedir consejos se vuelven a comprobar los datos de origen del escenario. Se descartan totales enviados por el navegador que no se puedan verificar.
- Una edición invalida los resultados dependientes y cualquier explicación anterior. Si llega una respuesta tardía para otra versión de la receta o de la simulación, se descarta. Una acción de restablecer vuelve al escenario original vigente.
- Si falta una referencia imprescindible o falla la lectura del catálogo, identificar los datos pendientes y permitir reintentar sin perder las entradas. No inventar valores para completar una compra.

## Consejos y recuperación ante fallos

El cálculo, la comparación de proveedores y la simulación funcionan sin invocar el modelo. La interfaz solicita IA únicamente por acción explícita en Materiales o Consejos.

1. Preparar desde el motor un resumen mínimo de cifras comprobadas y supuestos. Omitir texto libre de la idea, datos de contacto, domicilio, receta y precios privados por fila.
2. Pedir a Nova Lite que priorice acciones con esas cifras. El servidor valida cada identificador y selecciona los textos y las métricas correspondientes.
3. Si la respuesta es válida, identificarla como **IA**. Ante indisponibilidad, tiempo agotado, límite de uso o una respuesta inválida, usar **Reglas de cálculo** con los mismos resultados verificados. Si faltan datos para calcular, pedir que se completen.

| Condición | Ejemplo de consejo por reglas |
| --- | --- |
| El presupuesto es menor que la compra entregada | Mostrar cuánto falta y sugerir revisar cantidades o proveedores. |
| El precio no cubre el variable y hay fijos | Indicar que vender más a ese precio no cubre los gastos. Revisar precio y costos antes de fijar una meta. |
| El descuento reduce la ganancia a igual volumen | Comparar $800 con $400 en el caso base. Explicar las 34 ventas ajustables o 36 en lotes y sugerir validar pedidos y capacidad. |

Una caída de la API de cálculo impediría obtener nuevos resultados verificados. En ese caso se debe informar del fallo y permitir reintentar. El respaldo por reglas requiere cálculos válidos. Una versión con cálculo local sería una contingencia posterior, sujeta a las mismas pruebas.

## Seguridad y privacidad propuestas

- Mantener el catálogo de prueba en S3 con acceso público bloqueado. El rol financiero conserva lectura del catálogo y escritura de logs. Separar los permisos de proyectos y del futuro consumidor de IA.
- Mantener credenciales de AWS, perfiles y secretos fuera del repositorio y del navegador. Solo la configuración pública se incorpora a la compilación de Vite.
- Limitar los orígenes web permitidos al entorno correspondiente y validar las solicitudes en el servidor. Usar el catálogo simulado para la demo y evitar capturar información personal o domicilios.
- Guardar solo por solicitud explícita del propietario. Registrar en CloudWatch solo datos operativos como duración, estado y uso del respaldo. Omitir cuerpos, cabeceras sensibles, instrucciones y respuestas del modelo.

## Límites de uso y gasto previstos

| Recurso | Control antes de abrir la demo |
| --- | --- |
| HTTP API | Acotar frecuencia y ráfagas de solicitudes, tamaño del cuerpo, longitud de campos y número de filas. Dar un aviso claro si se alcanza un límite. |
| Lambda | Definir concurrencia y tiempo máximo. Evitar reintentos sin límite y descartar entradas inválidas antes de llamar a otros servicios. |
| Nova Lite | Limitar solicitudes y tokens de entrada y salida. No invocar al escribir, cambiar de tema o mover el descuento. Conservar el respaldo por reglas. |
| Monitoreo y gasto | Revisar consumo y retención de registros. Evaluar alertas de $1, $5 y $10 USD antes de créditos. Son avisos y el gasto puede seguir creciendo. |

El presupuesto mensual configurado es de 10 USD. Verificar límites y alertas de la nueva función al activarla. El ejemplo de producto se calcula en MXN. Al finalizar la evaluación se prevé revisar el consumo y retirar los recursos de demo que dejen de usarse.
