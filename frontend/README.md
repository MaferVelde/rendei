# Rendei · Interfaz local

Demo de repostería en React, TypeScript y CSS. El servidor Python de desarrollo sirve la interfaz compilada y ejecuta el motor existente sobre datos simulados. La aplicación no necesita credenciales de AWS.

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

[.env.example](.env.example) documenta dos variables públicas opcionales. Para cambiar la configuración de desarrollo, crea un archivo `.env.local` en esta carpeta y vuelve a compilar.

| Variable | Valor por defecto | Uso |
| --- | --- | --- |
| `VITE_API_BASE_URL` | Vacío | Base que precede a `/api/simular`. Puede incluir el prefijo de un entorno. Un origen distinto debe permitir las solicitudes del frontend. |
| `VITE_API_TIMEOUT_MS` | `10000` | Tiempo límite por solicitud en milisegundos. Acepta enteros de 1 a 120000. Un valor inválido usa el predeterminado. |

Estas variables llegan al navegador. Nunca incluyas claves, tokens ni secretos. Las solicitudes no se reintentan automáticamente.

## Edición y recuperación

- Las notas son descriptivas y permanecen en el navegador. El tema se conserva al recargar. La recarga restablece el formulario.
- Se admite punto o coma como separador decimal, sin agrupación de miles. Un precio propio vacío usa la referencia. El cero es gratuito. Un signo aislado, una fracción incompleta o un número inválido detienen la solicitud hasta corregir el campo.
- Un cambio válido de presentación elimina el precio propio de esa oferta. Al cambiar de proveedor, espera a que terminen de actualizarse su presentación, precio y envío. La cantidad de uso pertenece a la receta compartida.
- **Ir al primer error** localiza el campo, incluso si pertenece a otro paso o proveedor. **Reintentar** conserva la edición. **Restablecer ejemplo** cancela las solicitudes anteriores y recupera proveedor A, receta, precios, rendimiento confirmado y descuento inicial.
- La producción mensual sigue vinculada a las ventas. Con cero lotes, la utilidad refleja los gastos fijos, el costo completo por pieza y el precio sugerido quedan sin definir y no se puede aplicar descuento.
- El empaque se expresa por pieza. Los totales conservan la precisión interna del motor. El descuento se aplica al precio sugerido. Los consejos usan reglas. AWS, Bedrock, nuevas categorías, materiales dinámicos y precio comercial independiente quedan pendientes.

## Pruebas

Con la configuración local por defecto y Chrome instalado, ejecuta en esta carpeta.

```powershell
npm.cmd run build
npm.cmd test
```

La suite de integración usa el ejecutor de Node.js y `playwright-core` con Chrome instalado. No descarga navegadores. Se verificó con Node.js 26. El proceso levanta el mismo servidor de desarrollo en un puerto local libre, usa el Python de `.venv` y cierra las sesiones al terminar. Para seleccionar otro intérprete local compatible, define `RENDEI_PYTHON` únicamente en tu sesión de pruebas. La suite de Python se ejecuta desde la raíz con `.\.venv\Scripts\python.exe -m pytest -q`.

Consulta los [casos de regresión](../docs/pruebas.md) para reproducir los fallos corregidos.
