# Arquitectura prevista

[Rendei](../README.md) está en fase de documentación. La única comprobación técnica previa reportada es una invocación local de Nova Lite por CLI. Quedan pendientes la implementación, los permisos del entorno de ejecución, la integración desde la web, las pruebas y la publicación. Esta propuesta no requiere guardar un historial de proyectos.

## Flujo de cálculo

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

- Mantener el catálogo de prueba en S3 con acceso público bloqueado. Conceder al rol de Lambda solo lectura de los objetos necesarios, invocación del modelo autorizado y escritura en los registros previstos. Verificar los permisos antes de publicar.
- Mantener credenciales, perfiles, secretos y datos privados fuera del repositorio, de la compilación de Vite y del navegador. Solo la configuración pública, como la dirección futura de la API, podrá llegar al cliente.
- Limitar los orígenes web permitidos al entorno correspondiente y validar las solicitudes en el servidor. Usar el catálogo simulado para la demo y evitar capturar información personal o domicilios.
- Evitar guardar proyectos, recetas o historiales en el servidor. Registrar en CloudWatch solo datos operativos como duración, código de error, conteo de solicitudes y uso del respaldo. Omitir cuerpos, cabeceras sensibles, instrucciones y respuestas del modelo.

## Límites de uso y gasto previstos

| Recurso | Control antes de abrir la demo |
| --- | --- |
| HTTP API | Acotar frecuencia y ráfagas de solicitudes, tamaño del cuerpo, longitud de campos y número de filas. Dar un aviso claro si se alcanza un límite. |
| Lambda | Definir concurrencia y tiempo máximo. Evitar reintentos sin límite y descartar entradas inválidas antes de llamar a otros servicios. |
| Nova Lite | Limitar solicitudes y tokens de entrada y salida. No invocar al escribir, cambiar de tema o mover el descuento. Conservar el respaldo por reglas. |
| Monitoreo y gasto | Revisar consumo y retención de registros. Evaluar alertas de $1, $5 y $10 USD antes de créditos. Son avisos y el gasto puede seguir creciendo. |

Los valores operativos y las alertas están pendientes de configuración y verificación. Los importes en USD corresponden al uso de infraestructura. El ejemplo de producto se calcula en MXN. Al finalizar la evaluación se prevé revisar el consumo y retirar los recursos de demo que dejen de usarse.
