# Rendei · Interfaz local

Extrae esta carpeta como frontend en la raíz de Rendei, junto a backend y data (base 7de7894). Requiere el motor original y su catálogo. No copies node_modules ni dist a Git.

Desde la raíz en PowerShell, con el entorno Python ya preparado:

    Set-Location frontend
    npm.cmd ci
    npm.cmd run build
    ..\.venv\Scripts\python.exe local.py

Abre http://127.0.0.1:8765 y detén el servidor con Ctrl+C. Tras editar la interfaz repite la compilación y recarga. Para cambios en local.py reinicia el servidor. El modo claro u oscuro se guarda en el navegador. Recargar restablece los valores del ejemplo.

## Alcance

Demo local de repostería en React, TypeScript y CSS. Las notas son descriptivas. Los cambios numéricos llaman a POST /api/simular en el mismo origen. El servidor de desarrollo utiliza el motor Python existente y devuelve Simulation v1. Los precios de referencia son simulados. El empaque se indica por pieza. Formulario de producción y ventas vinculadas, todo lo producido se vende, con lotes enteros. Los totales usan la precisión interna del motor. El descuento se aplica al precio sugerido. Consejos por reglas. La foto se muestra desde la composición visual de marca incluida.

No exponer local.py a internet. Para la integración AWS habrá que conectar el endpoint con Lambda, restringir solicitudes y añadir Bedrock. No se incluyen credenciales. Las plantillas adicionales, nuevos insumos y escenarios de volumen independiente quedan pendientes.
