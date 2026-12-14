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
solo se ha preparado en local. Los datos del artefacto siguiente corresponden
al despliegue anterior.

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
- Activación de S3 e integración de Bedrock pendientes.

## 10. Activación manual de S3

La propietaria debe realizar estos pasos en `us-east-2`. No se ha cargado ningún objeto ni cambiado el rol o la función en esta fase.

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
