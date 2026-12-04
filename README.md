# Favela Almacén

Tienda de catálogo y consultas por WhatsApp, hecha con HTML, CSS y JavaScript sin dependencias ni compilación. No incluye pagos, reservas ni confirmación automática de pedidos.

## Ejecutar en esta computadora

Instalá Node.js 18 o posterior y ejecutá desde esta carpeta:

```powershell
npm.cmd run serve
```

Abrí `http://127.0.0.1:8080/` para la tienda y `http://127.0.0.1:8080/admin/` para administrar el catálogo. El servidor escucha únicamente en esta computadora. Para usar otro puerto: `node tools\servidor-local.mjs 8081`. Mantené la ventana abierta mientras lo uses.

## Datos y limitaciones

- El catálogo inicial copia **413 productos y 12 categorías** del respaldo validado de `inventario-almacen-pdf`, exportado el 11/11/2026. Once categorías tienen productos; la categoría vacía se conserva en los datos.
- El respaldo no contiene precios ni cantidades de stock. Ambos quedaron **sin informar**, no en cero. Los productos se pueden incluir en una **consulta**, pero no se pueden comprar ni pagar desde la aplicación. La consulta no reserva mercadería y el almacén debe confirmar el precio y la disponibilidad.
- Es una copia: **no se sincroniza automáticamente** con el inventario original. Los cambios posteriores pueden existir solo en IndexedDB del navegador donde se usa esa aplicación. Exportá un respaldo desde allí y revisá los datos antes de actualizar la tienda.
- El WhatsApp inicial es el contacto configurado en `catalogContact`; verificá que siga vigente y, si hace falta, cambiá `whatsappNumber` en `js\config.js`. Usá el número internacional sin espacios ni signos. Si falta o es inválido, se ofrece copiar la consulta en lugar de enviarla.
- Al entrar se solicitan nombre, muelle y río; podés editarlos en «Mi consulta». Se incluyen en el mensaje y se conservan solo durante la visita.
- El logo de Favela Almacén identifica la tienda y se muestra junto al nombre del negocio.

## Esquemas de color

En **Colores**, en la cabecera de la tienda, podés probar Favela, Azul noche, Catálogo claro, Bosque, Tierra y Violeta. Las primeras tres combinan amarillo, azul y negro en distintas proporciones. La elección se guarda localmente en ese navegador y no modifica el catálogo publicado.

## Administrar el catálogo

En `/admin/` podés agregar, editar y eliminar productos; editar nombre, marca, categoría, precio, imagen y galería directamente en la tabla; y activar u ocultar productos. Un precio vacío significa “a consultar”. Los precios deben ser positivos; podés usar `1250,50` o `1.250,50`. Los productos ocultos no aparecen en la tienda ni permanecen en la consulta del cliente.

Los cambios se guardan como **borrador en este navegador** hasta presionar **Guardar**. El administrador conserva los borradores anteriores, incluso los que tenían una eliminación pendiente. En el servidor local se escribe `data\catalog.json`; en Cloudflare Pages se pide la contraseña y se guarda en GitHub. Si otra sesión cambió el catálogo, el panel conserva el borrador y exige una confirmación explícita para reemplazar la versión actual. Exportá una copia antes de reemplazarla. El aviso de publicación solo confirma que el sitio cambió después de comprobar el archivo público.

El panel importa y exporta CSV y JSON con vista previa. El CSV combina por ID o coincidencia exacta y no elimina los productos ausentes; podés elegir cuáles desactivar. El JSON debe ser un `catalog.json` de esta tienda: puede combinarse o reemplazar el catálogo tras una confirmación. Exportá **JSON** para un respaldo completo: el CSV contiene los campos editables y no incluye datos heredados de stock. La tienda no controla existencias; los valores anteriores se conservan en el JSON sin afectar el carrito. El respaldo JSON y las rutas de imágenes del inventario original tienen otro formato; para importar esa copia utilizá el procedimiento de la sección final.

Para las fotos hay dos caminos, y ambos siguen disponibles: **Subir imagen…** abre el explorador de archivos de Windows, convierte la foto a WebP (hasta 800 px) y la sube al sitio, o podés escribir una ruta existente en `assets/products/` o una URL HTTPS sin claves ni tokens. La subida funciona con el servidor local (guarda el archivo en `assets\products`) y con Cloudflare Pages (lo guarda en GitHub y pide la contraseña del admin); en modo de exportación está deshabilitada. Cada archivo se llama `nombre-del-producto-<huella>.webp`, así que una subida nunca reemplaza otra foto, y pesa como máximo 1 MB. Cambiar una imagen o galería revoca su autorización hasta que la confirmes de nuevo. Los créditos de la imagen principal se editan en **Créditos**; incluí en modificaciones los autores, licencias y enlaces de todas las fotos adicionales cuando corresponda. Las fotografías anteriores sin confirmación explícita siguen visibles como antes y requieren revisión.

El carrito permite consultar hasta 500 unidades por producto, sin afirmar disponibilidad. El subtotal solo se muestra como estimado; si faltan precios, se identifica como parcial o “a confirmar”. El carrito se guarda en el navegador de cada visitante, no en el inventario.

## Guardar desde Cloudflare Pages

La función `functions\api\catalog.js` permite guardar el catálogo en GitHub desde una instalación de **Cloudflare Pages conectada a GitHub**. La rama debe estar configurada para publicar ese proyecto. Este código debe estar publicado en Pages antes de que el guardado remoto esté disponible.

Configurá en Cloudflare Pages → **Settings → Variables and secrets**, para el entorno de producción:

| Variable | Contenido |
|---|---|
| `ADMIN_PASSWORD` | Contraseña del administrador; guardar como secreto. |
| `GITHUB_TOKEN` | Token de GitHub con acceso de lectura y escritura a Contents únicamente en este repositorio; guardar como secreto. |
| `GITHUB_REPO` | Repositorio en formato `propietario/repositorio`. |
| `GITHUB_BRANCH` | Rama que publica Pages; opcional, por defecto `main`. |

No escribas contraseñas ni tokens en el repositorio ni los copies a entornos de vista previa. Volvé a desplegar después de cambiar las variables. Al guardar, la función verifica la contraseña y la versión del archivo antes de hacer el commit; el token permanece en el servidor. La función `functions\api\upload.js` usa las mismas variables para guardar en `assets/products/` las fotos que se suben desde el panel. Configurá Cloudflare Access u otra protección apropiada para **`/admin/*` y `/api/*`**, y aplicá límites de intentos: la contraseña de guardado por sí sola no protege la página ni limita ataques.

En un hosting estático sin la función (por ejemplo, GitHub Pages), el panel carga el catálogo en **modo de exportación** y explica que no puede guardar. Descargá el JSON y reemplazá `data\catalog.json` por el procedimiento de publicación correspondiente. El servidor local incluido solo acepta guardados del mismo origen y escucha en `127.0.0.1`; no lo expongas a Internet.

## Fotografías y créditos

Se copiaron las 410 referencias a fotografías del inventario (algunas comparten archivo). Los productos sin fotografía usan un marcador. Cada foto con atribución conserva autor, enlaces, licencia y modificaciones, visibles en `creditos.html`; también se conserva `data\atribuciones-imagenes.txt`. Las fotos marcadas como ilustrativas pueden no representar la presentación exacta.

Algunas imágenes aportadas al inventario no tienen autor o licencia declarados. **Antes de publicar**, verificá los derechos de uso de esas fotos y de los diseños de envases. Las fotos con licencias Creative Commons deben conservar sus atribuciones y condiciones; algunas son CC BY-SA. El catálogo incluye información de Open Food Facts bajo [ODbL](https://opendatacommons.org/licenses/odbl/1.0/).

## Optimizar las imágenes

Todas las fotos de `assets\products` están en WebP (máximo 800 px) y solo quedan las que usa el catálogo. Si copiás fotos a mano en esa carpeta, o reimportás el respaldo, ejecutá con Python y Pillow (`pip install pillow`):

```powershell
python tools\optimizar-imagenes.py          # informa rutas faltantes y archivos sin uso
python tools\optimizar-imagenes.py --apply  # borra lo que no se usa, convierte a WebP y actualiza data\catalog.json
```

Al convertir, las fotos con atribución agregan en sus créditos que fueron optimizadas. Guardá antes una copia (por ejemplo, un commit): el borrado no se puede deshacer desde la herramienta.

## Volver a importar el respaldo incluido

Con Python 3.9 o posterior, y la carpeta de referencia disponible:

```powershell
python tools\importar-inventario.py "C:\Users\User\Desktop\inventario-almacen-pdf"
```

El importador solo lee la carpeta de referencia y copia nombres, categorías, imágenes y créditos, sin ajustes privados. Se niega a reemplazar un catálogo existente. Para reemplazarlo deliberadamente, primero guardá una copia y agregá `--replace`: **se perderán los precios y otros datos cargados en la tienda**. El importador utiliza los archivos incluidos en la referencia; no lee ni sincroniza el IndexedDB del navegador.

Para ejecutar las pruebas: `npm.cmd test`.
