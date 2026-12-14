# Arquitectura local y propuesta para AWS

## Implementación local de la fase 3.3

[Rendei](../README.md) funciona con ocho vistas locales, un adaptador HTTP de desarrollo y el motor financiero Python. La aplicación pública ofrece consejos por reglas. La integración web de Bedrock sigue pendiente.

1. [El formulario](../frontend/src/validation.ts) conserva los textos de edición y detecta entradas vacías, incompletas e inválidas. [El hook de simulación](../frontend/src/hooks/useSimulation.ts) asigna una versión a cada edición, reintento o restablecimiento. Tras 160 ms sin cambios, envía solo formularios válidos. Cancela la solicitud anterior y descarta respuestas de versiones antiguas, incluidos sus errores.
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

Una futura Lambda para el asistente de materiales, el estimador de precios y el asesor de rentabilidad podrá usar `load_reference("catalog")` y `load_reference("templates")`. Bedrock y el esquema de `price_references_v1.json` (procedencia, unidad, presentación, moneda, rangos y calidad de evidencia) quedan pendientes.

## Proyectos y cuotas

Fase 6.2 implementada en local. El MVP público ya dispone de la fase 6.1 de S3. Los cálculos y salud siguen siendo públicos. Las [rutas privadas](despliegue-aws.md#fase-62--proyectos-privados) usan una función distinta.

### Identidad y privacidad

El acceso administrado de Cognito usa Authorization Code con PKCE. `oidc-client-ts` crea el estado, gestiona el verificador y valida el nonce generado con `State`. `react-oidc-context` procesa el retorno. El navegador elimina los parámetros del callback y conserva la sesión en `sessionStorage`. Antes del vencimiento renueva si hay refresh token. Al expirar, recibir 401 o cerrar sesión se descarta la vista privada. El cierre explícito también redirige al logout de Cognito. Solo el cliente de proyectos añade el access token. Las URL de retorno y salida requieren un origen autorizado.

El borrador temporal es opcional, con vigencia de 15 minutos y eliminación al restaurar o descartar. Guardar en DynamoDB siempre exige una acción del usuario. Evitar datos personales en formularios. Eliminar un proyecto elimina sus consultas del elemento. **La eliminación de cuenta no está implementada**. Para atenderla, verificar al solicitante, bloquear el acceso, identificar su `sub`, borrar sus proyectos y contador, tratar los contadores diarios según retención y eliminar la identidad en Cognito mediante un proceso administrativo separado. Borrar solo la identidad dejaría datos huérfanos.

### Datos y concurrencia

- `rendei-projects` usa `pk=USER#{sub}` y `sk=PROJECT#{uuid4}`. El [handler](../backend/projects_lambda.py) obtiene el propietario exclusivamente de `requestContext.authorizer.jwt.claims.sub` y comprueba token de acceso, scope, emisor y cliente. No interpreta JWT enviados por el navegador. Las lecturas por clave ajena o inexistente dan el mismo 404.
- Cada proyecto guarda ID, título, categoría, estado, fechas UTC, `schemaVersion=1`, `catalogVersion=1` y `revision`. Los atributos `formData`, `simulation`, `summary` y `savedQueries` contienen JSON compacto en cadenas para conservar orden e importes decimales. El borrador admite entradas incompletas. Para completar, la Lambda ejecuta el adaptador con las referencias empaquetadas. Solo el servidor genera Simulation v1.
- Hasta 10 consultas explícitas con tipo `simulation`, versión, fecha, catálogo, entradas y resumen comprobado. Recuperarlas recalcula el escenario. No se admite contenido de IA. Límites de 32 KiB por solicitud, 40 materiales y 192 KiB por elemento serializado.
- La creación y eliminación incluyen `sk=META#PROJECTS` en la misma transacción, con incremento condicionado a menos de 20 o decremento condicionado a saldo positivo. PUT y DELETE requieren la revisión vigente. Un conflicto requiere reabrir el proyecto. El listado usa Query por propietario y prefijo, con proyección de resúmenes y hasta cinco por página. El cursor solo contiene el UUID. No hay TTL en proyectos.

### Reserva previa a IA

El futuro consumidor llamará a [`reserve(sub, operation)`](../backend/ai_usage.py) inmediatamente antes de una única invocación. Solo un retorno normal autoriza esa llamada. Una transacción incrementa tres contadores en `rendei-ai-usage`, cada uno condicionado a estar por debajo del límite.

| pk | sk | Límite predeterminado |
| --- | --- | --- |
| `USER#{sub}` | `DAY#{AAAA-MM-DD}#{operación}` | materiales 5, precios 10, consejo 5 |
| `GLOBAL` | `DAY#{AAAA-MM-DD}` | 200 |
| `GLOBAL` | `HACKATHON` | 1000 acumuladas, sin TTL |

El día cambia a las 00:00 UTC mediante claves nuevas. `expiresAt` marca en segundos Unix el inicio del segundo día siguiente para limpieza. Un límite de cero bloquea la operación. `QuotaExceeded` corresponde a 429. Una respuesta incierta, un fallo de configuración o indisponibilidad implican 503 y ninguna invocación. Cada transacción tiene un `ClientRequestToken` único. El SDK usa un solo intento. No repetir una reserva incierta ni devolver cuotas automáticamente. Otra llamada a `reserve` representa una reserva nueva. La futura API deberá deduplicar solicitudes externas antes de reservar. No existen rutas ni llamadas a Bedrock en esta fase.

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

El cálculo, la comparación y la simulación deben funcionar sin invocar el modelo. La interfaz solicitará IA únicamente por acción explícita en Consejos.

1. Preparar desde el motor un resumen mínimo de cifras comprobadas y supuestos. Omitir texto libre de la idea, datos de contacto, domicilio, receta y precios privados por fila.
2. Pedir a Nova Lite que explique la decisión con esas cifras. Validar que importes, unidades, porcentajes y metas coincidan con el escenario. Rechazar cifras inventadas, promesas de demanda o recomendaciones que contradigan el cálculo.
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

Los valores operativos y las alertas están pendientes de configuración y verificación. Los importes en USD corresponden al uso de infraestructura. El ejemplo de producto se calcula en MXN. Al finalizar la evaluación se prevé revisar el consumo y retirar los recursos de demo que dejen de usarse.
