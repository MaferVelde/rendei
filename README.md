<div align="center">
  <img src="frontend/public/rendei.png" alt="Logotipo de Rendei" width="180" />
  <h1>Rendei</h1>
  <h3>Rendimiento y decisiones inteligentes</h3>
  <p><strong>Haz que tus ideas rindan.</strong></p>
  <p>Inteligencia de datos e IA generativa para microemprendedores.</p>

  <a href="https://rendei.amplify.app/"><img alt="Abrir demo" src="https://img.shields.io/badge/PROBAR_RENDEI-00875A?style=for-the-badge&amp;logo=amazonaws&amp;logoColor=white" /></a>
  <a href="docs/arquitectura.md"><img alt="Documentación técnica" src="https://img.shields.io/badge/ARQUITECTURA-003D42?style=for-the-badge&amp;logo=readthedocs&amp;logoColor=white" /></a>

  <br />

  <img alt="AWS Serverless" src="https://img.shields.io/badge/AWS-Serverless-232F3E?style=flat-square&amp;logo=amazonaws&amp;logoColor=FF9900" />
  <img alt="Python 3.11" src="https://img.shields.io/badge/Python-3.11-3776AB?style=flat-square&amp;logo=python&amp;logoColor=white" />
  <img alt="React TypeScript" src="https://img.shields.io/badge/React-TypeScript-3178C6?style=flat-square&amp;logo=react&amp;logoColor=white" />
  <img alt="Bedrock Nova Lite" src="https://img.shields.io/badge/Bedrock-Nova_Lite-00875A?style=flat-square" />
  <img alt="472 pruebas aprobadas" src="https://img.shields.io/badge/Pruebas-472_aprobadas-00875A?style=flat-square" />
  <p><strong>Hackathon AWS desde Cero 2026 · Código Facilito</strong><br />
  Reto 2 — Inteligencia de Datos · Participación individual<br />
  <strong>Maria Fernanda Velderrain Parra</strong></p>
</div>

---

<div align="center">
  <a href="#demo-y-recursos">Demo</a> ·
  <a href="#funcionalidades">Funcionalidades</a> ·
  <a href="#caso-de-uso-una-decisión-en-los-mochis-sinaloa">Caso de uso</a> ·
  <a href="#arquitectura-aws-implementada">Arquitectura</a> ·
  <a href="#calidad-y-pruebas">Pruebas</a> ·
  <a href="#ejecución-local">Instalación</a>
</div>

## Rendei en cifras

<table>
  <tr>
    <td align="center" width="25%"><h2>9</h2>Servicios AWS</td>
    <td align="center" width="25%"><h2>3</h2>Funciones Lambda</td>
    <td align="center" width="25%"><h2>10</h2>Rutas HTTP</td>
    <td align="center" width="25%"><h2>472</h2>Pruebas aprobadas*</td>
  </tr>
</table>

<sub>*Última ejecución completa reportada en la fase 6.4.2: 431 Python y 41 frontend.</sub>

> **De los datos a las decisiones:** conoce cuánto cuesta producir, compara alternativas de compra y simula cambios antes de invertir.

## Demo y recursos

| Recurso | Enlace |
|---|---|
| Aplicación pública | [Probar Rendei](https://rendei.amplify.app/) |
| Código fuente | [GitHub](https://github.com/MaferVelde/rendei) |
| Arquitectura | [Documentación técnica](docs/arquitectura.md) |
| Despliegue AWS | [Infraestructura y validaciones](docs/despliegue-aws.md) |
| Video de demostración | Pendiente de incorporar |

> [!TIP]
> Explora **Probar el ejemplo** para recorrer el caso de cheesecake sin crear una cuenta. Regístrate gratuitamente con verificación de correo para guardar emprendimientos y utilizar los asistentes inteligentes.

---

## El problema

Muchos microemprendedores comienzan a vender productos sin conocer con precisión sus costos reales, el rendimiento de sus materiales o el volumen de ventas necesario para obtener ganancias.

Algunas decisiones frecuentes son:

- Comprar al proveedor con el precio aparentemente más bajo.
- Confundir la inversión inicial con el costo real de producción.
- No incluir el valor del propio trabajo.
- Establecer precios sin considerar los gastos fijos.
- Aplicar descuentos sin calcular su impacto en la rentabilidad.
- Comprar materiales sin conocer su rendimiento.

Estas decisiones pueden reducir las ganancias o provocar pérdidas, incluso cuando existe un buen volumen de ventas.

## Nuestra solución

Rendei es una plataforma de inteligencia de datos e inteligencia artificial generativa que transforma información de compras, producción, inventario, costos y ventas en indicadores financieros y recomendaciones para apoyar la toma de decisiones.

### Tres capacidades, una sola herramienta

| 01 · Inteligencia de datos | 02 · Simulación de escenarios | 03 · IA generativa |
|---|---|---|
| Procesa información financiera, compara proveedores y calcula indicadores de rentabilidad. | Evalúa el impacto de cambios en precios, descuentos, ventas y costos. | Identifica materiales, intenta asociar referencias de precios y prioriza recomendaciones. |

> [!IMPORTANT]
> El motor financiero utiliza **Python y Decimal**. La inteligencia artificial complementa los cálculos, pero no sustituye las fórmulas verificables ni inventa resultados financieros.

---

## Funcionalidades

### Planificación del emprendimiento

- Repostería.
- Corte y confección.
- Artesanías.
- Productos personalizados.
- Configuración de materiales, unidades, cantidades y proveedores.
- Registro de inventario inicial.
- Estimación de rendimiento por lote.
- Inclusión de mano de obra, energía y gastos fijos.

### Inteligencia financiera

- Comparación del costo total de compra entre proveedores.
- Separación entre desembolso inicial y materiales realmente consumidos.
- Valoración del inventario restante.
- Costo variable y costo completo por unidad.
- Precio sugerido según margen objetivo.
- Utilidad mensual.
- Punto de equilibrio.
- Simulación de descuentos.
- Ventas y lotes necesarios para recuperar la utilidad objetivo.
- Análisis de sensibilidad ante variaciones hipotéticas de costos.

### Asistentes inteligentes

Rendei integra Amazon Bedrock con el modelo Amazon Nova Lite.

| Asistente | Funcionalidad |
|---|---|
| **Materiales** | Sugiere insumos, consumibles, empaques y herramientas para productos conocidos o personalizados. |
| **Precios** | Recupera referencias simuladas del catálogo y utiliza IA para intentar identificar equivalencias entre materiales. |
| **Rentabilidad** | Selecciona y prioriza recomendaciones basadas en los indicadores calculados por el motor financiero. |

Las respuestas generativas se someten a validaciones antes de mostrarse al usuario. Las sugerencias de materiales requieren confirmación manual.

El estimador resuelve coincidencias exactas mediante datos estructurados, sin necesidad de consumir una inferencia generativa.

> [!NOTE]
> Cuando una respuesta de IA no supera las validaciones, Rendei conserva un respaldo determinista que permite continuar utilizando la aplicación.

### Mis emprendimientos

Los usuarios registrados pueden:

- Crear y guardar proyectos.
- Recuperar emprendimientos existentes.
- Actualizar sus datos.
- Guardar simulaciones financieras.
- Eliminar proyectos.

La información se mantiene aislada entre cuentas mediante Amazon Cognito y Amazon DynamoDB.

---

## Caso de uso: una decisión en Los Mochis, Sinaloa

Una emprendedora desea vender cheesecakes artesanales con base de brownie, crema batida, fresas y chocolate.

Dispone de un presupuesto inicial de $800 MXN y necesita determinar cuánto invertir, qué proveedor elegir y a qué precio vender.

<table>
  <tr>
    <td align="center" width="33%"><h2>$800</h2>Presupuesto inicial</td>
    <td align="center" width="33%"><h2>4</h2>Cheesecakes por lote</td>
    <td align="center" width="33%"><h2>20</h2>Ventas al mes</td>
  </tr>
</table>

<sub>Caso ilustrativo con datos simulados. Importes en MXN.</sub>

### Comparación de proveedores

| Indicador | Proveedor A | Proveedor B |
|---|---:|---:|
| Compra de materiales | $600 | $570 |
| Envío | $0 | $50 |
| **Desembolso total** | **$600** | $620 |

> **Decisión 01 · Elegir proveedor A.** Aunque B ofrece un precio inicial menor, el envío hace que A represente un ahorro de **$20 MXN**.

Después de elegir A, la emprendedora conserva $200 de su presupuesto inicial. De los materiales comprados consume $400 en el primer lote y mantiene $200 en inventario.

### Resultados financieros

| Indicador | Resultado |
|---|---:|
| Rendimiento por lote | 4 cheesecakes |
| Materiales consumidos por lote | $400 MXN |
| Mano de obra por lote | $160 MXN |
| Energía por lote | $40 MXN |
| Costo variable unitario | $150 MXN |
| Costo completo unitario | $160 MXN |
| Margen objetivo | 20% |
| Precio sugerido | $200 MXN |
| Ventas mensuales proyectadas | 20 piezas |
| Ingresos mensuales | $4,000 MXN |
| **Utilidad mensual** | **$800 MXN** |
| **Punto de equilibrio** | **4 piezas** |

### ¿Conviene ofrecer un descuento del 10%?

| Indicador | Sin descuento | Con descuento |
|---|---:|---:|
| Precio de venta | $200 | $180 |
| Ventas mensuales | 20 | 20 |
| Ingresos | $4,000 | $3,600 |
| Utilidad mensual | $800 | $400 |

<table>
  <tr>
    <td align="center" width="33%"><h2>−10%</h2>Precio de venta</td>
    <td align="center" width="33%"><h2>−50%</h2>Utilidad mensual</td>
    <td align="center" width="33%"><h2>34–36</h2>Ventas para recuperar la utilidad</td>
  </tr>
</table>

> **Decisión 02 · Evaluar el descuento antes de ofrecerlo.** Un descuento del 10% reduce la utilidad mensual en un 50%, si se conservan los mismos costos y volumen de ventas.

Para recuperar una utilidad de al menos $800 se necesitarían:

- **34 ventas**, suponiendo producción ajustada por pieza.
- **36 ventas**, produciendo y vendiendo nueve lotes completos.

La demanda necesaria deberá validarse comercialmente.

### Análisis de sensibilidad

¿Qué sucedería si los costos de compra de materiales aumentaran o disminuyeran un 10%?

| Escenario | Utilidad mensual | Variación |
|---|---:|---:|
| Favorable: costos −10% | **$1,000** | +25% |
| Base | **$800** | 0% |
| Adverso: costos +10% | **$600** | −25% |

> **Decisión 03 · Anticipar el riesgo.** Una variación en los costos puede producir un efecto proporcionalmente mayor sobre la utilidad.

Los escenarios son hipotéticos y conservan constantes el precio de venta, las ventas proyectadas y los demás costos del ejemplo.

---

## Arquitectura AWS implementada

Rendei utiliza una arquitectura serverless que separa las responsabilidades financieras, de persistencia y de inteligencia artificial.

```mermaid
flowchart TB
    U([Usuarios]) --> AMP["AWS Amplify Hosting<br/>React + TypeScript"]
    AMP <--> COG["Amazon Cognito<br/>OAuth 2.0"]
    AMP --> API["Amazon API Gateway<br/>10 rutas HTTP"]
    COG -. JWT .-> API

    subgraph L["Procesamiento serverless · AWS Lambda"]
      LF["Motor financiero<br/>Python + Decimal"]
      LP["Motor de proyectos<br/>Persistencia"]
      LA["Motor inteligente<br/>Validación generativa"]
    end

    API --> LF
    API --> LP
    API --> LA
    LF --> S3["Amazon S3<br/>Catálogos privados"]
    LP --> DDB["Amazon DynamoDB<br/>Proyectos y cuotas"]
    LA --> S3
    LA --> DDB
    LA --> BR["Amazon Bedrock<br/>Nova Lite"]

    LF -. Registros .-> CW[Amazon CloudWatch]
    LP -. Registros .-> CW
    LA -. Registros .-> CW
    IAM[AWS IAM] -. Permisos .-> LF
    IAM -. Permisos .-> LP
    IAM -. Permisos .-> LA

    classDef entry fill:#003D42,color:#FFFFFF,stroke:#003D42
    classDef compute fill:#00875A,color:#FFFFFF,stroke:#006B47
    classDef data fill:#FCF7EF,color:#003D42,stroke:#00875A
    classDef support fill:#E4ECEB,color:#003D42,stroke:#789996
    class U,AMP,API entry
    class LF,LP,LA compute
    class S3,DDB,BR data
    class COG,CW,IAM support
```

### Servicios utilizados

| Servicio AWS | Responsabilidad |
|---|---|
| AWS Amplify Hosting | Publicación del frontend React y TypeScript. |
| Amazon API Gateway | Exposición de diez rutas HTTP, ocho protegidas mediante JWT. |
| AWS Lambda | Ejecución independiente de los motores financiero, de proyectos y de IA. |
| Amazon Cognito | Autorregistro, autenticación y verificación de correo. |
| Amazon DynamoDB | Persistencia de proyectos, simulaciones, cuotas e idempotencia. |
| Amazon S3 | Almacenamiento privado de catálogos y referencias de precios. |
| Amazon Bedrock | Inferencias generativas mediante Amazon Nova Lite. |
| Amazon CloudWatch | Registros operativos y diagnóstico de ejecuciones. |
| AWS IAM | Control de permisos con separación de responsabilidades. |

### Funciones Lambda

- `rendei-calculation-engine`: cálculos financieros deterministas.
- `rendei-projects-engine`: almacenamiento y recuperación de emprendimientos.
- `rendei-ai-engine`: asistentes inteligentes y validación generativa.

Región principal: `us-east-2`.

La arquitectura, configuración de servicios y evidencias del despliegue están documentadas en [despliegue-aws.md](docs/despliegue-aws.md).

---

## Innovación y diferenciadores

> **No es únicamente una calculadora de costos ni un chatbot.**

Su propuesta combina el procesamiento verificable de datos financieros con inteligencia artificial generativa y simulación de escenarios.

- Distingue el flujo de efectivo inicial del costo de los materiales consumidos.
- Considera el rendimiento y el inventario.
- Incorpora el valor del trabajo del emprendedor.
- Transforma descuentos comerciales en objetivos concretos de ventas.
- Permite analizar el impacto de cambios en costos antes de tomar decisiones.
- Genera sugerencias para emprendimientos que no existen en las plantillas originales.
- Valida las respuestas de IA y conserva sugerencias compatibles.
- Utiliza resolución determinista cuando los datos estructurados son suficientes.

La inteligencia artificial está diseñada para apoyar al usuario, no para reemplazar su criterio ni modificar automáticamente su información financiera.

## Seguridad, privacidad y control de consumo

- Autenticación mediante Amazon Cognito.
- Autorización JWT para las rutas privadas.
- Aislamiento de proyectos entre usuarios.
- Permisos IAM separados por función.
- Referencias de S3 con acceso privado.
- Reservas atómicas de inferencias mediante DynamoDB.
- Idempotencia de solicitudes durante 24 horas.
- Validación de estructuras y contenido generativo.
- Respaldo determinista ante respuestas inválidas.
- Limpieza de resultados privados al cerrar sesión.
- Aviso de privacidad y canal de contacto.

### Cuotas de inteligencia artificial

| Operación | Límite |
|---|---:|
| Materiales por usuario/día | 20 |
| Precios por usuario/día | 30 |
| Consejo por usuario/día | 20 |
| Reservas globales diarias | 500 |
| Reservas globales acumuladas | 5,000 |

| Control verificado en AWS | Resultado |
|---|---|
| Solicitud duplicada | `HTTP 409` · Rechazada |
| Cuota agotada | `HTTP 429` · Rechazada |

> [!NOTE]
> Las cuotas limitan las reservas de inferencia, pero no constituyen un límite monetario absoluto de facturación.

---

## Calidad y pruebas

Última ejecución completa reportada durante la fase 6.4.2:

| Suite | Pruebas aprobadas |
|---|---:|
| Python / Pytest | 431 |
| Frontend / Playwright | 41 |
| Total | **472** |

Las pruebas cubren cálculos financieros, unidades, inventario, proveedores, serialización, integración HTTP, persistencia, autenticación, validaciones generativas y comportamiento de la interfaz.

También se realizaron validaciones reales en AWS:

- Generación de materiales personalizados mediante Nova Lite.
- Recuperación de referencias privadas desde S3.
- Persistencia y aislamiento de proyectos.
- Autorregistro con verificación de correo.
- Resolución de precios exactos sin inferencia.
- Reservas atómicas de IA.
- Idempotencia y agotamiento de cuotas.
- Integridad de paquetes desplegados.
- Publicación del frontend con respuesta HTTP 200.

La Lambda inteligente v4 y el frontend definitivo se encuentran desplegados.

Consulta el [registro de pruebas](docs/pruebas.md) y las [evidencias de producción](docs/despliegue-aws.md).

## Tecnologías

| Área | Tecnologías |
|---|---|
| Frontend | React, TypeScript, Vite, CSS |
| Backend | Python 3.11, Decimal |
| Inteligencia artificial | Amazon Bedrock, Amazon Nova Lite |
| Datos | JSON, Amazon S3, Amazon DynamoDB |
| Autenticación | Amazon Cognito, OAuth 2.0, JWT |
| Infraestructura | AWS Lambda, API Gateway, Amplify, IAM |
| Observabilidad | Amazon CloudWatch |
| Pruebas | Pytest, Playwright |
| Control de versiones | Git y GitHub |

---

## Ejecución local

Clonar el repositorio:

```powershell
git clone https://github.com/MaferVelde/rendei.git
cd rendei
```

### Motor financiero y pruebas Python

Requiere Python 3.11.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest -q
```

El motor financiero puede funcionar localmente sin credenciales ni conexión a AWS.

<details>
<summary><strong>Reproducir el caso de cheesecake</strong></summary>

Desde la raíz del repositorio:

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

La utilidad mensual del ejemplo es de $800 MXN. La última línea muestra:

```text
34 36
```

Estos valores representan las ventas necesarias para recuperar la utilidad original con producción ajustada por pieza y con lotes completos, respectivamente.

</details>

### Frontend

Requiere Node.js y npm.

```powershell
cd frontend
npm.cmd ci
npm.cmd run build
```

Para iniciar el entorno de desarrollo completo y configurar la comunicación con el backend, consulta las [instrucciones del frontend](frontend/README.md).

> [!IMPORTANT]
> La autenticación y los asistentes desplegados requieren la configuración correspondiente de AWS. No se deben incluir credenciales privadas en el frontend ni en el repositorio.

## Recorrido de la aplicación

```mermaid
flowchart LR
    A[Inicio] --> B[Tu idea] --> C[Producto] --> D[Materiales]
    D --> E[Producción] --> F[Resultados] --> G[Simulador] --> H[Consejos]
    classDef step fill:#FCF7EF,color:#003D42,stroke:#00875A
    classDef final fill:#00875A,color:#FFFFFF,stroke:#006B47
    class A,B,C,D,E,F,G step
    class H final
```

La opción **Probar el ejemplo** permite explorar el caso de cheesecake sin tener que introducir todos los datos manualmente.

La opción **Crear mi emprendimiento** permite configurar productos propios y adaptar los materiales, cantidades, proveedores y costos.

## Documentación

| Documento | Contenido |
|---|---|
| [Producto](docs/producto.md) | Alcance funcional, ocho vistas y criterios de aceptación. |
| [Cálculos](docs/calculos.md) | Fórmulas financieras, unidades, inventario y escenarios. |
| [Arquitectura](docs/arquitectura.md) | Diseño técnico y separación de responsabilidades. |
| [Despliegue AWS](docs/despliegue-aws.md) | Configuración, paquetes y validaciones en la nube. |
| [Pruebas](docs/pruebas.md) | Casos de prueba, resultados y trazabilidad. |
| [Frontend](frontend/README.md) | Instalación, configuración y ejecución. |
| [Catálogo](data/catalog_v1.json) | Materiales y proveedores simulados. |
| [Referencias de precios](data/price_references_v1.json) | Rangos simulados de precios. |

---

## Impacto esperado

Rendei busca facilitar el acceso a herramientas de análisis financiero para microemprendedores que no cuentan con sistemas especializados de gestión o análisis de datos.

Su utilización puede ayudar a:

- Comprender cuánto cuesta realmente producir.
- Reducir errores en la fijación de precios.
- Reconocer el valor económico del trabajo propio.
- Comparar alternativas de compra.
- Evaluar descuentos antes de ofrecerlos.
- Identificar riesgos asociados a cambios de costos.

El impacto esperado es mejorar la capacidad de tomar decisiones informadas. La validación comercial con usuarios reales constituye una etapa futura del proyecto.

## Limitaciones y alcance

- Los precios, proveedores, envíos y datos financieros de los ejemplos son simulados.
- Las referencias no representan cotizaciones comerciales en tiempo real.
- Las proyecciones no garantizan ventas ni ganancias.
- El presupuesto inicial no equivale al capital necesario para operar durante todo el mes.
- Algunas equivalencias de precios pueden quedar sin resolver.
- Las respuestas generativas pueden ser rechazadas por los validadores.
- El asesor financiero dispone de respaldo determinista.
- La eliminación integral de cuentas se gestiona manualmente; su prueba completa permanece pendiente.
- La concurrencia regional disponible limita la escalabilidad inicial.

> [!NOTE]
> Rendei es un prototipo funcional desarrollado para un hackathon, no un sistema de contabilidad certificado ni un servicio de asesoramiento financiero profesional.

## Evolución futura

- Validación de la propuesta con microemprendedores reales.
- Ampliación de referencias de precios con fuentes comerciales verificadas.
- Importación de información desde hojas de cálculo.
- Análisis histórico de costos y rentabilidad.
- Evaluación de la calidad de los asistentes generativos.
- Automatización de solicitudes de eliminación de cuentas.

---

## Autora

<div align="center">
  <h3>Maria Fernanda Velderrain Parra</h3>
  <p>Proyecto individual · Hackathon AWS desde Cero 2026</p>
  <a href="https://github.com/MaferVelde"><img alt="GitHub" src="https://img.shields.io/badge/GitHub-MaferVelde-181717?style=flat-square&amp;logo=github" /></a>
  <a href="mailto:mafervelde@gmail.com"><img alt="Correo de contacto" src="https://img.shields.io/badge/Contacto-Correo-003D42?style=flat-square&amp;logo=gmail&amp;logoColor=white" /></a>
  <br /><br />
  <a href="https://rendei.amplify.app/"><strong>Rendei — Haz que tus ideas rindan.</strong></a>
</div>