# Rendei · Interfaz local

Interfaz de emprendimientos por lote en React, TypeScript y CSS. El servidor Python de desarrollo sirve la interfaz compilada y ejecuta el motor sobre datos simulados o introducidos por la persona usuaria. La aplicación no necesita credenciales de AWS.

## Ejecutar en Windows

Usa el entorno Python 3.11 de la [raíz del repositorio](../README.md), Node.js y npm. Desde la raíz en PowerShell ejecuta estos comandos. Si las dependencias ya están instaladas y el archivo de bloqueo no ha cambiado, puedes omitir `npm.cmd ci`.

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run build
..\.venv\Scripts\python.exe local.py
```

Abre [Rendei local](http://127.0.0.1:8765) y detén el servidor con Ctrl+C. Tras editar la interfaz o las variables de Vite, repite la compilación y recarga. Reinicia el servidor si cambias Python o el catálogo. No publiques `local.py` en internet.

## Contrato y configuración

La interfaz llama a `POST /api/simular` en el mismo origen y espera JSON de tipo `simulation`, versión 1. El cliente valida los campos que consume de `data.original` y `data.scenario`. Los importes viajan como cadenas con dos decimales. Los resultados pendientes se identifican por separado de un importe cero.

[.env.example](.env.example) documenta las variables públicas. Para cambiar la configuración de desarrollo, crea un archivo `.env.local` en esta carpeta y vuelve a compilar.

| Variable | Valor por defecto | Uso |
| --- | --- | --- |
| `VITE_API_BASE_URL` | Vacío | Base que precede a `/api/simular`. Puede incluir el prefijo de un entorno. Un origen distinto debe permitir las solicitudes del frontend. |
| `VITE_API_TIMEOUT_MS` | `10000` | Tiempo límite por solicitud en milisegundos. Acepta enteros de 1 a 120000. Un valor inválido usa el predeterminado. |

Estas variables llegan al navegador. Nunca incluyas claves, tokens ni secretos. Las solicitudes no se reintentan automáticamente.

## Mis emprendimientos

El servidor local en el puerto 8765 permite calcular como invitado. Para probar sin AWS, usa `npm.cmd test` con las opciones de invitado. La suite adicional compila en memoria con acceso habilitado y simula los servicios. El servidor Python de desarrollo no implementa rutas privadas.

Después del despliegue manual, para usar el acceso real, conserva los valores públicos de `VITE_COGNITO_AUTHORITY`, `VITE_COGNITO_CLIENT_ID`, `VITE_COGNITO_DOMAIN` y `VITE_COGNITO_SCOPE` del ejemplo. Configura `VITE_AUTH_ENABLED=true` y `VITE_API_BASE_URL=https://3qdhst1j06.execute-api.us-east-2.amazonaws.com`. Usa `npm.cmd exec -- vite --host 127.0.0.1 --port 5173 --strictPort` o el sitio Amplify autorizado. Activa `VITE_COGNITO_SIGNUP_ENABLED=true` solo cuando Cognito permita autorregistro. La recuperación de contraseña se inicia en el acceso administrado.

En la cabecera, abre **Mis emprendimientos**. Puedes conservar el formulario 15 minutos en la pestaña antes de identificarte y luego restaurarlo o descartarlo. Elige un título y guarda explícitamente. **Guardar simulación** también actualiza el proyecto. **Abrir y continuar** carga el formulario y recalcula. Para volver a una consulta anterior, abre de nuevo el panel del proyecto activo. Cerrar sesión limpia el contenido privado de la interfaz.

## Asistentes

La versión pública ya admite cuentas y proyectos. Para desarrollo sin AWS deja `VITE_AI_ENABLED=false`, `VITE_AUTH_ENABLED=false` y la base de API vacía. `npm.cmd run build` genera la interfaz local. `npm.cmd test` también compila en memoria una variante con autenticación e IA simuladas.

Para publicar la fase 6.4, actualiza primero la Lambda de IA y conserva la configuración de producción con `VITE_AI_ENABLED=true`, `VITE_AI_TIMEOUT_MS=32000` y `VITE_COGNITO_SIGNUP_ENABLED=false`. El tiempo de espera de cálculo sigue siendo independiente. Las variables de Vite se aplican al compilar.

- En **Materiales**, solicita sugerencias y revisa el nombre y la unidad de cada fila. Tras agregarla, indica su consumo real. El equipo reutilizable solo se muestra como recordatorio.
- **Estimar precios** trabaja con la presentación del proveedor seleccionado. Las referencias exactas se resuelven sin IA ni cuota. Si hay equivalencias que revisar, la IA solo evalúa esas parejas. Los importes son siempre del catálogo simulado. Puedes editar, aceptar o descartar cada propuesta. Se conservan tus precios propios.
- En **Consejos**, elige una variación hipotética del costo de compra (±10 % inicial). El motor proyecta la utilidad mensual al precio y volumen del plan original. Activa la comparación de referencias para ver también los rangos simulados de proveedores. Cambiar el porcentaje no consume cuota hasta pulsar **Consultar al asesor**.

Evita datos personales en las descripciones. Solo una acción explícita solicita IA. Cambiar de entrada invalida la respuesta, aunque una solicitud ya reservada puede consumir cuota. Guardar el formulario conserva las ediciones aceptadas y las simulaciones financieras. El texto de las respuestas de IA no se persiste.

## Edición y recuperación

- **Crear mi emprendimiento** permite elegir una plantilla o un producto personalizado sin materiales. Cambiar de categoría restablece el formulario y solicita confirmación si hay ediciones. El nombre del emprendimiento y la región solo se envían al guardar un proyecto privado. La descripción también puede enviarse a Bedrock al sugerir materiales. La recarga conserva el tema y restablece el formulario.
- Para agregar un insumo, escribe su nombre, selecciona la unidad de consumo y luego una unidad de compra compatible. Elige uso por lote o por pieza. Las existencias se expresan en la unidad de consumo y requieren el valor histórico total. Si falta, el cálculo queda pendiente.
- Se admite punto o coma como separador decimal, sin agrupación de miles. Un precio propio vacío usa la referencia. El cero es gratuito. Un signo aislado, una fracción incompleta o un número inválido detienen la solicitud hasta corregir el campo.
- Un cambio válido de presentación elimina el precio propio de esa oferta. Al cambiar de proveedor, espera a que terminen de actualizarse su presentación, precio y envío. La cantidad de uso pertenece a la receta compartida.
- **Ir al primer error** localiza el campo, incluso si pertenece a otro paso o proveedor. **Reintentar** conserva la edición. **Restablecer ejemplo** cancela las solicitudes anteriores y recupera proveedor A, receta, precios, rendimiento confirmado y descuento inicial.
- Una cotización incompleta impide declarar un ganador. Puedes calcular con la otra si está completa. Los materiales agregados carecen de referencia simulada.
- Las ventas vacías usan la capacidad prevista. Con cero ventas, la utilidad refleja los gastos fijos, el costo completo por pieza y el precio sugerido quedan sin definir y el descuento se desactiva. La proyección ajusta la producción a las ventas y no garantiza demanda.
- En **Producción**, despliega los gastos operativos y elige precio sugerido o comercial. Este último se conserva al comparar proveedores. En **Simulador**, el descuento se aplica al precio simulado o, si está vacío, al precio aplicado del plan. **Restablecer** borra solo los cambios del escenario.
- Si modificas las plantillas, vuelve a compilar y reinicia el servidor para que ambos usen los mismos datos. Los consejos siguen basados en reglas.

## Pruebas

Con la configuración local por defecto y Chrome instalado, ejecuta en esta carpeta.

```powershell
npm.cmd run build
npm.cmd test
```

La suite de integración usa el ejecutor de Node.js y `playwright-core` con Chrome instalado. No descarga navegadores. Se verificó con Node.js 26. El proceso levanta el mismo servidor de desarrollo en un puerto local libre, usa el Python de `.venv` y cierra las sesiones al terminar. Para seleccionar otro intérprete local compatible, define `RENDEI_PYTHON` únicamente en tu sesión de pruebas. La suite de Python se ejecuta desde la raíz con `.\.venv\Scripts\python.exe -m pytest -q`.

Consulta los [casos de regresión](../docs/pruebas.md) para reproducir los fallos corregidos.
