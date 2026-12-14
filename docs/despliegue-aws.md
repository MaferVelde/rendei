# Rendei - Despliegue en AWS

## 1. Estado del despliegue

- Fecha de validacion: 2026-12-13.
- Region: us-east-2 (Ohio).
- Commit del backend desplegado: 906d596.
- Arquitectura serverless.
- Autenticacion administrativa mediante sesiones temporales AWS CLI.
- Cuenta AWS Free Plan activa.

## 2. Arquitectura implementada

React + TypeScript + Vite
    -> Amazon API Gateway HTTP API
    -> AWS Lambda
    -> Motor financiero Python + Decimal

Servicios de soporte:

- AWS IAM: permisos de ejecucion de minimo privilegio.
- Amazon CloudWatch: registros y observabilidad.
- Catalogos JSON incluidos en el paquete Lambda.

El frontend está publicado en https://rendei.amplify.app. La fase 6.1 de S3
ya está activa con 256 MB. Los datos del artefacto siguiente corresponden
al despliegue anterior a S3.

## 3. AWS Lambda

| Parametro | Valor |
|---|---|
| Funcion | rendei-calculation-engine |
| Runtime | Python 3.11 |
| Arquitectura | x86_64 |
| Memoria | 128 MB |
| Timeout | 10 segundos |
| Almacenamiento temporal | 512 MB |
| Handler | backend.lambda_function.lambda_handler |
| Paquete | build/rendei-lambda.zip |
| Tamano | 18218 bytes |

### Integridad del artefacto

SHA-256 hexadecimal:

B59F2BD7076238D9E008547BE86E0706895DD391D8E58B35396F2EF46A0747F7

SHA-256 Base64:

tZ8r1wdiONngCFR76G4HBold05HY5Ys1OW8u9GoHR/c=

La huella coincidió con la registrada por AWS al validar ese despliegue.

## 4. Amazon API Gateway

- Nombre: rendei-http-api.
- Protocolo: HTTP.
- Integracion: AWS_PROXY.
- Payload format: 2.0.
- Stage: $default.
- Despliegue automatico habilitado.
- Timeout de integracion: 10000 ms.
- Tasa de solicitudes por ruta: 2 por segundo.
- Limite de rafaga por ruta: 5.

### Endpoint base

https://3qdhst1j06.execute-api.us-east-2.amazonaws.com

### Rutas

| Metodo | Ruta | Proposito |
|---|---|---|
| GET | /api/health | Estado del backend |
| POST | /api/simular | Simulacion financiera |

### CORS

Origenes autorizados durante el desarrollo:

- http://localhost:5173
- http://127.0.0.1:5173

Metodos autorizados: GET, POST y OPTIONS.

Encabezados autorizados: content-type y accept.

Credenciales deshabilitadas.

Cache de preflight: 300 segundos.

## 5. IAM y seguridad

Rol de ejecucion:

rendei-lambda-execution-role

Politica personalizada:

RendeiCloudWatchLogsPolicy

Permisos de ejecucion:

- logs:CreateLogStream
- logs:PutLogEvents

Los permisos se restringen al grupo de registros de la funcion.

API Gateway dispone de permisos de invocacion restringidos
a la API, stage, metodo y ruta correspondientes.

No se utilizan credenciales permanentes en el frontend.

No existe Function URL publica habilitada en Lambda.

## 6. Amazon CloudWatch

Grupo de registros:

/aws/lambda/rendei-calculation-engine

Retencion: 7 dias.

Registro estructurado de metodo, ruta, estado HTTP,
duracion e identificador de solicitud.

## 7. Validacion tecnica

### Pruebas automatizadas previas

- Python: 219 pruebas aprobadas.
- Navegador: 23 pruebas aprobadas.

### Pruebas reales en AWS

- Invocacion directa de salud: HTTP 200.
- Endpoint publico de salud mediante HTTPS: HTTP 200.
- Regresion financiera directa: 2 de 2 casos.
- Regresion financiera HTTPS: 2 de 2 casos.
- Coincidencia completa de los objetos JSON locales y remotos.
- CORS autorizado y no autorizado: comportamiento correcto.
- Conexion desde React mediante HTTPS: HTTP 200.
- Pruebas manuales de aceptacion: 5 de 5 reportadas.

### Rendimiento observado

| Prueba | Duracion Lambda | Memoria utilizada |
|---|---:|---:|
| Health | 1.77 ms | 34 MB |
| Proveedor A | 93.58 ms | 35 MB |
| Proveedor B | 68.25 ms | 35 MB |

Inicializacion en frio observada: 147.63 ms.

Tiempo HTTPS observado para proveedor B: 482.04 ms.

Solicitud desde navegador observada: 175 ms.

Estas mediciones corresponden a solicitudes individuales,
no a pruebas de carga ni garantias de rendimiento.

## 8. Regresion financiera

Importes expresados en MXN.

| Indicador | Proveedor A | Proveedor B |
|---|---:|---:|
| Compra inicial | 600.00 | 620.00 |
| Materiales consumidos | 400.00 | 412.25 |
| Inventario restante | 200.00 | 207.75 |
| Costo completo unitario | 160.00 | 163.06 |
| Precio aplicado | 180.00 | 200.00 |
| Utilidad mensual | 400.00 | 738.77 |

El escenario A aplica un descuento del 10 por ciento.
El escenario B conserva un precio comercial de 200 MXN.

Los datos corresponden a ejemplos simulados.

## 9. Limitaciones y controles

- API financiera publica sin autenticacion para el MVP.
- CORS no constituye autenticacion.
- Throttling no constituye un limite absoluto de gasto.
- Pendiente verificar los umbrales presupuestarios.
- No se realizan pruebas de carga en esta fase.
- No existe persistencia remota de proyectos de usuarios.
- Los precios de referencia son simulados.
- Advertencias menores de formularios pendientes de revision.
- Origen de advertencia CSP pendiente de identificar.
- Proyectos privados desplegados en la fase 6.2. Activación de Bedrock pendiente.

## 10. Activación manual de S3

Procedimiento de referencia de la fase 6.1 ya completada en `us-east-2`. No repetir al desplegar proyectos.

1. Subir las copias originales de `data/catalog_v1.json` y `data/templates_v1.json` al bucket privado existente, con las claves indicadas abajo. Mantener bloqueo de acceso público, SSE-S3 y versionado.
2. Agregar al rol de ejecución financiero únicamente `s3:GetObject` para `arn:aws:s3:::rendei-catalog-2e9af9624849/references/v1/catalog_v1.json`. Conservar los permisos de logs. No se requieren listado, escritura ni lectura de versiones. Reservar la lectura de `references/v1/templates_v1.json` para el futuro rol que la necesite.
3. Conservar la versión anterior y desplegar el [ZIP actualizado](arquitectura.md#paquete-y-configuración) con el mismo handler y fuente local. El archivo de esta fase se llama `build/rendei-lambda-s3.zip` para conservar el ZIP anterior. Configurar en Lambda las variables de la tabla y activar `s3`. El SDK utiliza el rol de ejecución.

| Variable | Valor para activar |
| --- | --- |
| `RENDEI_CATALOG_SOURCE` | `s3` (predeterminado `local`) |
| `RENDEI_CATALOG_BUCKET` | `rendei-catalog-2e9af9624849` |
| `RENDEI_CATALOG_KEY` | `references/v1/catalog_v1.json` |
| `RENDEI_TEMPLATES_KEY` | `references/v1/templates_v1.json` (opcional, sin uso en la Lambda financiera) |

4. Comprobar salud y los escenarios A y B del apartado 8. En un entorno nuevo, confirmar tras el primer POST que `reference_cached` indica `source=s3`, `validation=ok`, versión 1 y `fallback=null`. Un HTTP 200 también puede proceder del respaldo local.

Para revertir, cambiar `RENDEI_CATALOG_SOURCE` a `local`, verificar las mismas simulaciones en un entorno nuevo y retirar el permiso S3 si deja de utilizarse. Si es necesario, restaurar la versión anterior de la función.


## Validacion S3 en produccion y optimizacion de Lambda

Fecha: 13 de diciembre de 2026 (hora de Mexico, UTC-7).

### Integracion S3

- Bucket privado en us-east-2.
- Block Public Access completamente habilitado.
- Cifrado SSE-S3 AES256 y versionado activo.
- Catalogo y plantillas verificados mediante SHA-256.
- Permiso IAM limitado a s3:GetObject sobre catalog_v1.json.
- Lectura real desde S3 confirmada en CloudWatch.
- Evento reference_cached: source=s3, validation=ok, version=1.
- Fallback no utilizado durante la validacion exitosa.
- Endpoint publico de salud: HTTP 200.
- Escenarios financieros A y B: equivalencia completa.

### Optimizacion de memoria

| Indicador | 128 MB | 256 MB |
|---|---:|---:|
| Primera simulacion | 7202.90 ms | 3581.94 ms |
| Simulacion posterior | 47.29 ms | 26.37 ms |
| Memoria maxima utilizada | 91 MB | 91 MB |

Configuracion final:
- Memoria: 256 MB.
- Timeout: 10 segundos.
- Runtime: Python 3.11.
- Fuente de catalogo: S3.
- Respaldo local disponible.

Reduccion observada del tiempo de la primera simulacion: 50.27%.

Los resultados corresponden a una muestra reducida y no
constituyen una prueba estadistica de rendimiento.

El comportamiento de fallback fue probado mediante mocks.
No se provoco una interrupcion deliberada de S3 en produccion.

Suite Python local: 261 pruebas aprobadas.
Regresion financiera con S3: aprobada.

## Fase 6.2 · proyectos privados

**Desplegado en la fase 6.2.** Cognito, cliente SPA, autorizador, CORS, ambas tablas en `us-east-2`, Lambda de proyectos y rutas privadas están operativos. El procedimiento siguiente queda como referencia histórica.

### Preparación y permisos

Desde la raíz, ejecutar `.\.venv\Scripts\python.exe scripts/package_lambda.py --projects`. El resultado independiente es `build/rendei-lambda-projects.zip`. Verificar con `Get-FileHash build/rendei-lambda-projects.zip -Algorithm SHA256`. Conservar las versiones publicadas para la reversión.

1. Preparar `rendei-projects-engine` con Python 3.11, handler `backend.projects_lambda.lambda_handler`, 256 MB y 10 segundos como punto de partida. Usar boto3 del runtime. Mantener `RENDEI_CATALOG_SOURCE=local` con el catálogo v1 del ZIP, equivalente al aprobado. No requiere acceso a S3.
2. Configurar `RENDEI_PROJECTS_TABLE=rendei-projects`, `RENDEI_COGNITO_ISSUER=https://cognito-idp.us-east-2.amazonaws.com/us-east-2_Je2Uas8oc` y `RENDEI_COGNITO_CLIENT_ID=46fgkaoubi9vuu3g9ksj8frm3c`. Los dos últimos son obligatorios. Sin ellos el servicio privado falla cerrado.
3. Crear previamente el grupo de logs. Conceder al rol exclusivo de proyectos `logs:CreateLogStream` y `logs:PutLogEvents` sobre `arn:aws:logs:us-east-2:<cuenta>:log-group:/aws/lambda/rendei-projects-engine:log-stream:*`. Limitar `dynamodb:GetItem`, `dynamodb:Query`, `dynamodb:PutItem`, `dynamodb:UpdateItem` y `dynamodb:DeleteItem` a `arn:aws:dynamodb:us-east-2:<cuenta>:table/rendei-projects`. Las condiciones forman parte de esas escrituras. No hay operaciones ConditionCheck independientes. Mantener sin cambios el rol financiero.
4. Integrar solo las cinco rutas siguientes con HTTP API `3qdhst1j06` y payload 2.0. Exigir en cada una el autorizador JWT `rendei-jwt-authorizer` (`2ak1k2`), emisor y audiencia anteriores, origen `$request.header.Authorization` y scope `rendei-api/access`. Aplicar a la política de invocación de Lambda el principal `apigateway.amazonaws.com`, acción `lambda:InvokeFunction`, cuenta de origen y un SourceArn por método y ruta `arn:aws:execute-api:us-east-2:<cuenta>:3qdhst1j06/<stage>/<método>/api/proyectos`, añadiendo `/*` solo para los tres métodos de detalle. Sustituir cuenta y stage por sus valores reales. Sin Function URL ni permisos de invocación directa para usuarios.

| Método y ruta | Solicitud y respuesta |
| --- | --- |
| GET /api/proyectos | `cursor` UUID opcional. 200 con `items` y `nextCursor` |
| POST /api/proyectos | JSON con `title`, `status` (draft o completed), `formData` y `saveQuery` booleano opcional. 201 con proyecto y revisión |
| GET /api/proyectos/{id} | 200 con proyecto, simulación y consultas |
| PUT /api/proyectos/{id} | Mismos campos que al crear más `revision`. 200 con la nueva revisión |
| DELETE /api/proyectos/{id} | Parámetro `?revision=N`. 200 con `deleted=true` |

`formData` contiene los campos planos de texto de React, incluida `category`. Los materiales se identifican por `name_{id}` y sus campos asociados. El servidor genera el UUID y la simulación. Los errores cubren formato (400), sesión (401), alcance (403), recurso (404), conflicto (409), validación (422), cuota (429) e indisponibilidad (503). Ante una escritura incierta, volver a listar antes de repetirla.

### Activación, verificación y reversión

Mantener públicas las rutas de salud y simulación. Conservar CORS en Gateway con los orígenes de Amplify, localhost y 127.0.0.1 del puerto 5173, métodos GET, POST, PUT, DELETE y OPTIONS y cabeceras content-type, accept y authorization. Validar el preflight sin exigir JWT. En Cognito conservar el cliente público sin secreto, código con PKCE, correo verificado y scopes `openid email rendei-api/access`. Las URL de regreso y logout son `https://rendei.amplify.app/`, `http://localhost:5173/` y `http://127.0.0.1:5173/`.

Probar primero con dos cuentas administradas. Aplicar la [configuración Vite](../frontend/README.md#mis-emprendimientos) y compilar con `npm.cmd run build`. Verificar acceso, recuperación, renovación, cierre, denegación sin scope, aislamiento, edición concurrente y eliminación. Revisar que los logs no incluyan códigos OAuth, cabeceras ni entradas privadas. Publicar en Amplify solo tras validar. Mantener desactivado el autorregistro hasta habilitarlo en el pool.

Para revertir, restaurar la compilación anterior o recompilar con `VITE_AUTH_ENABLED=false`, retirar rutas e invocaciones privadas y restaurar la versión anterior de proyectos si existe. Conservar las tablas y los datos. No cambiar la función financiera.



## Validacion de autenticacion y persistencia en AWS

Fecha: 14 de diciembre de 2026.

### Amazon Cognito

- User Pool con plan Essentials.
- Cliente publico SPA sin secreto.
- Autenticacion mediante correo electronico.
- OAuth Authorization Code + PKCE.
- Scope personalizado rendei-api/access.
- Revocacion de tokens habilitada.
- URLs de retorno y cierre de sesion verificadas.
- Autorregistro publico deshabilitado temporalmente.

### API Gateway

- Autorizador JWT: 2ak1k2.
- Integracion de proyectos: iy1lg41.
- Cinco rutas privadas con scope obligatorio.
- Dos rutas financieras publicas conservadas.
- Solicitudes sin token: HTTP 401 en las cinco rutas.
- Token invalido: HTTP 401.
- Preflight CORS: HTTP 204.
- Endpoint publico de salud: HTTP 200.

### Lambda de proyectos

- Funcion: rendei-projects-engine.
- Runtime: Python 3.11.
- Handler: backend.projects_lambda.lambda_handler.
- Memoria: 256 MB.
- Timeout: 10 segundos.
- Rol IAM independiente y de minimo privilegio.
- Registros CloudWatch con retencion de siete dias.
- Integridad del paquete desplegado confirmada.

### Amazon DynamoDB

- Tabla rendei-projects activa.
- Capacidad bajo demanda.
- Maximo de lectura: 300 RRU/s.
- Maximo de escritura: 500 WRU/s.
- Tabla rendei-ai-usage activa.
- TTL de contadores temporales habilitado.
- Cuotas atomicas implementadas y probadas localmente.
- Integracion efectiva con Bedrock pendiente.

### Pruebas de aislamiento entre usuarios

| Prueba | Esperado | Obtenido |
|---|---:|---:|
| Sesion valida del usuario B | 200 | 200 |
| Lectura de proyecto ajeno | 404 | 404 |
| Modificacion de proyecto ajeno | 404 | 404 |
| Eliminacion de proyecto ajeno | 404 | 404 |

Las cuatro pruebas se realizaron contra la API real de AWS.
Los rechazos se confirmaron mediante CloudWatch.

### Frontend y Amplify

- 285 pruebas Python aprobadas.
- 30 pruebas frontend aprobadas.
- 315 pruebas automatizadas en total.
- Compilacion TypeScript satisfactoria.
- ZIP: rendei-amplify-auth.zip.
- Archivos: 16.
- Tamano: 1882317 bytes.
- SHA256: 3ed9a3c64a5ca084839bba023055a76e387f68d5bf82e4780a967a2159962db3
- Publicacion manual de archivos compilados.
- URL publica: https://rendei.amplify.app/
- Autenticacion y persistencia verificadas mediante pruebas manuales.
- Modo invitado conservado.

### Limitaciones y pendientes

- Autorregistro publico pendiente de habilitacion.
- Procedimiento de eliminacion de cuenta pendiente.
- Asistentes generativos de Bedrock pendientes.
- Validacion real de cuotas de IA pendiente.
- Escenarios de incertidumbre pendientes.

## Fase 6.3 · asistentes

El responsable confirmó el despliegue de esta fase, la activación de Nova Lite y las reservas reales en DynamoDB. Las instrucciones de preparación inicial se conservan como referencia histórica. Para actualizar la función existente, ir a la [fase 6.4](#fase-64--actualizar-solo-el-código-de-ia). Ver [contratos y reservas](arquitectura.md#asistentes-privados-de-la-fase-63).

### Preparación manual

1. El paquete inicial era `build/rendei-lambda-ai.zip`. Conservarlo junto con v2 y v3. La opción `--ai` ahora genera el paquete v4 por separado.
2. Subir `data/price_references_v1.json` a la clave indicada abajo, con acceso privado y versionado. Mantener el catálogo y las plantillas originales. Verificar TTL en `expiresAt` de la tabla de uso.
3. Crear el grupo de registros y un rol exclusivo para `rendei-ai-engine`. Usar Python 3.11, handler `backend.ai_lambda.lambda_handler`, 256 MB iniciales y 27 s de timeout. Configurar la integración HTTP API en 29 s y React en 32 s. Revisar duración y consumo antes de abrir el acceso.

| Permisos del rol | Recurso |
| --- | --- |
| `bedrock:InvokeModel` | `arn:aws:bedrock:us-east-2::foundation-model/amazon.nova-lite-v1:0` |
| `dynamodb:UpdateItem`, `dynamodb:PutItem` | `arn:aws:dynamodb:us-east-2:<cuenta>:table/rendei-ai-usage` |
| `s3:GetObject` | `arn:aws:s3:::rendei-catalog-2e9af9624849/references/v1/catalog_v1.json` y `arn:aws:s3:::rendei-catalog-2e9af9624849/references/v1/price_references_v1.json` |
| `logs:CreateLogStream`, `logs:PutLogEvents` | `arn:aws:logs:us-east-2:<cuenta>:log-group:/aws/lambda/rendei-ai-engine:log-stream:*` |

### Configuración inicial de la Lambda

```dotenv
RENDEI_BEDROCK_ENABLED=false
RENDEI_BEDROCK_MODEL_ID=amazon.nova-lite-v1:0
RENDEI_BEDROCK_MAX_TOKENS=700
RENDEI_COGNITO_ISSUER=https://cognito-idp.us-east-2.amazonaws.com/us-east-2_Je2Uas8oc
RENDEI_COGNITO_CLIENT_ID=46fgkaoubi9vuu3g9ksj8frm3c
RENDEI_CATALOG_SOURCE=s3
RENDEI_CATALOG_BUCKET=rendei-catalog-2e9af9624849
RENDEI_CATALOG_KEY=references/v1/catalog_v1.json
RENDEI_PRICE_REFERENCES_KEY=references/v1/price_references_v1.json
RENDEI_AI_USAGE_TABLE=rendei-ai-usage
RENDEI_AI_MATERIALES=5
RENDEI_AI_PRECIOS=10
RENDEI_AI_CONSEJO=5
RENDEI_AI_DAILY=200
RENDEI_AI_TOTAL=1000
```

### Activación y reversión

- Integrar las tres rutas POST de la API `3qdhst1j06` con payload 2.0, autorizador `2ak1k2` y scope obligatorio `rendei-api/access`. Autorizar `lambda:InvokeFunction` solo a `apigateway.amazonaws.com` para la cuenta propia y tres SourceArn exactos `arn:aws:execute-api:us-east-2:<cuenta>:3qdhst1j06/<stage>/POST/api/ia/<operación>` sustituyendo operación por `materiales`, `precios` y `consejo`. Mantener el CORS existente, sin Function URL. Verificar JWT ausente, scope incorrecto y respaldo sin consumo antes de habilitar el modelo.
- Activar `RENDEI_BEDROCK_ENABLED=true` con cuentas administradas. Inferencia directa en Ohio con temperatura 0.1, límite de 600 a 800 tokens de salida, conexión 1 s y lectura 13 s. Comprobar fuente bedrock, coincidencia con las métricas, repetición del mismo UUID (409), contadores y TTL. El HTTP 200 por sí solo puede indicar reglas. Verificar cuota con un límite temporal de cero. No activar registro de prompts ni cuerpos.
- Publicar desde React con la configuración vigente de Cognito, `VITE_AI_ENABLED=true` y `VITE_AI_TIMEOUT_MS=32000` después de `npm.cmd run build`. Mantener el autorregistro desactivado. Acotar el ritmo por ruta y vigilar transacciones fallidas en la tabla de 20 RRU/s y 20 WRU/s. Revisar tokens, errores y gasto contra el presupuesto mensual de 10 USD. Ni la alerta ni las cuotas garantizan un tope monetario.
- Para detener el consumo fijar primero `RENDEI_BEDROCK_ENABLED=false`. Desactivar `VITE_AI_ENABLED` y recompilar o restaurar el ZIP de Amplify anterior. Retirar solo las tres rutas y los permisos nuevos si procede. Conservar los contadores y la persistencia financiera.

## Fase 6.4 · actualizar solo el código de IA

Actualización de v3 a v4 pendiente. La preparación local no interactúa con AWS.

1. Conservar v3, la versión activa de la función y la compilación web publicada. Desde la raíz generar el paquete con `.\.venv\Scripts\python.exe scripts/package_lambda.py --ai`. Contrastar `Get-FileHash build/rendei-lambda-ai-v4.zip -Algorithm SHA256` con el [registro de pruebas](pruebas.md).
2. En la consola Lambda de Ohio (`us-east-2`) abrir exclusivamente `rendei-ai-engine`. En **Código**, usar **Cargar desde** y elegir el archivo ZIP v4. Guardar y esperar que termine la actualización. Si la integración usa un alias, aplicar el flujo de versiones existente para dirigir ese alias a la nueva versión validada.
3. Verificar que el handler siga siendo `backend.ai_lambda.lambda_handler`. Conservar runtime, memoria, tiempos, variables y rol actuales. No copiar la configuración inicial de la fase anterior. No cambiar las demás funciones, permisos, rutas, Cognito, objetos S3 ni tablas.
4. Con una cuenta administrada, probar primero el ejemplo con nombres exactos. Comprobar `reason=catalog`, `validation=deterministic` y contadores sin cambios. Probar después «Cremallera» en piezas y consultar el asesor. Verificar una reserva por inferencia y distinguir `ok`, `partial` y `rejected`. Un 200 también puede contener respaldo por reglas. No activar registros de cuerpos. Validar duplicados y límites individuales y globales antes de abrir el registro.
5. La interfaz nueva requiere publicación web separada para mostrar la procedencia y la nueva distribución de sensibilidad. Compilar después de actualizar Lambda con la configuración de producción existente y `VITE_COGNITO_SIGNUP_ENABLED=false`. La compilación local predeterminada sirve para pruebas.

**Reversión.** Restaurar la compilación web anterior si corresponde y cargar en la misma función `build/rendei-lambda-ai-v3.zip` o recuperar la versión previamente activa. Mantener variables, permisos, cuotas y reservas.

### Consumo y calidad en v4

Se mantienen Nova Lite, 16 KiB de contexto y 700 tokens de salida por defecto (600 a 800 admitidos). Las capturas operativas de precios y consejo indican 44 y 106 tokens de salida. No demuestran truncamiento ni justifican cambiar el modelo. Se aclararon las instrucciones y se conservaron las restricciones de JSON y seguridad. Medir selecciones correctas, descartes, latencia y costo con ejemplos equivalentes antes de considerar 1500 tokens o cambiar de modelo. El límite de créditos comunicado de 180 USD no cambia automáticamente los controles.

Posibles valores futuros para evaluación manual, sin aplicar en v4.

| Variable | Valor propuesto |
| --- | ---: |
| RENDEI_AI_MATERIALES | 20 |
| RENDEI_AI_PRECIOS | 30 |
| RENDEI_AI_CONSEJO | 20 |
| RENDEI_AI_DAILY | 500 |
| RENDEI_AI_TOTAL | 5000 |

**Segundo intento diferido.** La reserva actual bloquea el mismo UUID durante 24 horas. Otro UUID independiente perdería la vinculación con el original. Además, dos tiempos máximos de lectura de 13 s más conexión, reservas y respuesta agotan el margen de los 27 s de Lambda previstos. Se mantiene un intento sin reintentos del SDK.

Una versión futura requeriría una segunda transacción condicionada a la reserva original, misma identidad, operación y huella, con marca única de segundo intento y actualización atómica de los tres contadores. Solo se consideraría tras rechazo total del primer resultado, nunca ante éxito parcial, abstención válida, cuota agotada, estado incierto o error de red. Comprobar tiempo restante antes de reservar y de invocar, acotar los tiempos de red y reservar margen para responder. Máximo dos inferencias sin bucles. Si falla la segunda, devolver reglas. Probar concurrencia, duplicados, agotamiento y tiempos antes de habilitarlo.

**Antes del autorregistro.** Publicar la identidad del responsable, el canal de soporte y el procedimiento de verificación y eliminación integral de cuenta. Actualizar el aviso en Mis emprendimientos. Revisar que las cuotas reales funcionen y que las respuestas de una sesión no aparezcan en otra. La activación manual de Cognito y la opción de registro de React siguen pendientes.


## Validacion final de produccion

Fecha: 14 de diciembre de 2026.
Proyecto: Rendei.
Hackathon AWS desde Cero 2026.
Reto 2: Inteligencia de Datos.

### Infraestructura

- Region principal: us-east-2.
- Frontend: https://rendei.amplify.app/
- API Gateway HTTP API: diez rutas, ocho protegidas mediante JWT.
- Lambda financiera: rendei-calculation-engine.
- Lambda de proyectos: rendei-projects-engine.
- Lambda inteligente: rendei-ai-engine.
- Autenticacion: Amazon Cognito con autorregistro y verificacion de correo.
- Persistencia: Amazon DynamoDB.
- Referencias privadas: Amazon S3.
- Inteligencia generativa: Amazon Bedrock, Amazon Nova Lite.
- Observabilidad: Amazon CloudWatch.

### Version final de Lambda inteligente

- Paquete: rendei-lambda-ai-v4.zip.
- Tamano: 39147 bytes.
- SHA256:
  CD3221097937BF5721450712E2ACC6C9DEACA90A75F65C07AF3014D579E5E46C
- Integridad local y remota verificada.
- Memoria: 256 MB.
- Timeout: 27 segundos.
- Bedrock habilitado.

### Version final del frontend

- Paquete: rendei-amplify-final.zip.
- Archivos: 16.
- Tamano: 1886994 bytes.
- SHA256:
  7DB73B461F2BBAFFA99CF5868A367E8C6AADBC464D3265DBE748F6F91D03D908
- Integridad ZIP verificada.

### Seguridad y control de consumo

- Idempotencia comprobada en AWS: HTTP 409.
- Agotamiento de cuota comprobado en AWS: HTTP 429.
- Reservas atomicas antes de cada inferencia.
- Cuotas individuales diarias: materiales 20, precios 30, consejo 20.
- Cuota global diaria: 500 inferencias.
- Cuota global acumulada: 5000 inferencias.
- Idempotencia con ventana de 24 horas.
- Aislamiento de proyectos entre usuarios comprobado.
- Aviso de privacidad y contacto de soporte incorporados.

Las cuotas controlan reservas de inferencia y no constituyen
un limite monetario absoluto de facturacion.

### Validacion funcional

- 431 pruebas Python aprobadas, reportadas en fase 6.4.2.
- 41 pruebas frontend aprobadas, reportadas en fase 6.4.2.
- 12 pruebas manuales de autorregistro aprobadas.
- 14 pruebas manuales de aceptacion en produccion aprobadas.

Se verifico la generacion real de materiales personalizados mediante
Amazon Bedrock, la recuperacion de referencias desde S3 y la
persistencia de proyectos en DynamoDB.

### Caso de referencia financiero

Cheesecake artesanal con base de brownie:

- Desembolso inicial de materiales: 600 MXN.
- Costo variable unitario: 150 MXN.
- Costo completo unitario: 160 MXN.
- Precio comercial: 200 MXN.
- Ventas mensuales: 20 piezas.
- Utilidad mensual: 800 MXN.
- Punto de equilibrio: 4 piezas.
- Utilidad con descuento del 10%: 400 MXN.

Sensibilidad ante variaciones hipoteticas del costo de compra:

- Favorable (-10%): 1000 MXN.
- Base: 800 MXN.
- Adverso (+10%): 600 MXN.

### Limitaciones conocidas

- Las referencias de precios son simuladas, no cotizaciones en tiempo real.
- Las respuestas generativas pueden ser rechazadas por validacion.
- Las equivalencias de precios pueden quedar sin resolver.
- El asesor financiero conserva un respaldo determinista.
- Las proyecciones no garantizan ventas ni ganancias.
- La eliminacion integral de cuentas se gestiona manualmente.
- La prueba integral de eliminacion de cuenta permanece pendiente.
- La concurrencia regional de Lambda limita la escalabilidad inicial.
- Los resultados corresponden a un prototipo de hackathon y no a una
  certificacion de seguridad, cumplimiento legal o rendimiento comercial.
