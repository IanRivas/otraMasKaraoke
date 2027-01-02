# Otra Más

Karaoke en español rioplatense para la tele, la PC y el celular. La página de inicio permite buscar y reproducir canciones. Cada navegador maneja sus propios favoritos, filtros y reproducción. El sitio es estático y sigue disponible aunque apagues la PC. Los videos y sus miniaturas necesitan internet.

Compartí `https://tu-sitio.netlify.app/` por WhatsApp. Reemplazá `tu-sitio` por el nombre de tu sitio. Los enlaces anteriores terminados en `#/tv` o `#/catalogo` siguen funcionando y la app quita esa parte de la dirección al abrirlos.

## 1. Probar en Windows PowerShell

Instalá [Node.js](https://nodejs.org/) 24.15 o posterior de la serie 24, con npm. Se probó con 24.22.3. Abrí PowerShell en esta carpeta.

```powershell
Set-Location C:\Develop\Karaoke
node --version
npm.cmd --version
npm.cmd ci
npm.cmd start
```

Si NVM indica que no hay versión activa, ejecutá `nvm list` y activá una versión instalada compatible con `nvm use 24.22.3`. En esta PC también podés usar la instalación ya existente solo para la ventana actual, antes de los comandos de npm.

```powershell
$env:Path = "$env:LOCALAPPDATA\Author Software\nvm\installs\v24.22.3;$env:Path"
```

Abrí [Otra Más en tu PC](http://localhost:4200/). Usá Ctrl+C para detener la vista previa. El enlace local solo sirve en tu PC.

Para las pruebas de reproducción usá `localhost`. En esta PC algunos videos devolvieron el error 150 al abrir la app desde `127.0.0.1` y cargaron desde `localhost`. Los favoritos se guardan por separado para cada dirección.

`npm.cmd start` usa la biblioteca local si existe. En una copia recién descargada de Git, abre el catálogo guardado en `public/catalogo.json`. No necesitás una clave para ver ese catálogo.

Para probar la demo, detené la vista previa con Ctrl+C y ejecutá `npm.cmd run demo`. Usa 20 canciones ficticias de `data/demo.json` y [portadas originales](data/arte.md). Buscá `013` para encontrar **Olas de diciembre**. La demo se prepara en `.generated/` y conserva intacto el catálogo de producción.

## 2. Usar tu playlist de YouTube

1. En [Google Cloud](https://console.cloud.google.com/apis/library/youtube.googleapis.com) elegí o creá un proyecto. Habilitá **YouTube Data API v3** y en [Credenciales](https://console.cloud.google.com/apis/credentials) creá una clave de API. Restringila a esa API. Si configurás restricciones de aplicación, tené en cuenta que las consultas salen de Node en tu PC.
2. Creá el archivo local una sola vez y abrilo con el Bloc de notas.

```powershell
if (-not (Test-Path -LiteralPath .env)) {
    Copy-Item -LiteralPath .env.example -Destination .env
}
notepad.exe .env
```

3. Pegá la clave después de `YOUTUBE_API_KEY=` y guardá. Podés completar `YOUTUBE_PLAYLIST_URL=` o dejarla vacía. También se aceptan variables de entorno con esos nombres, que tienen prioridad. Mantené `.env` fuera de `public`, del control de versiones y de Netlify. No pongas la clave en el código, en las etiquetas ni en una URL.
4. Importá y abrí la vista previa.

```powershell
npm.cmd run catalogo
npm.cmd start
```

La primera vez que falte la URL, la terminal pide el enlace. Acepta una playlist de YouTube, un enlace de video con `list` o el ID de la playlist. Se guarda solo el ID en `data/playlist.txt`. Para cambiarlo, editá `YOUTUBE_PLAYLIST_URL` o ese archivo.

**Usá una lista pública o no listada.** Si es privada, cambiá la visibilidad en YouTube antes de importar. Una lista no listada queda expuesta a quienes tengan acceso al catálogo. El sitio muestra enlaces individuales a los videos.

El importador local consulta [playlistItems.list](https://developers.google.com/youtube/v3/docs/playlistItems/list) con páginas de 50 y [videos.list](https://developers.google.com/youtube/v3/docs/videos/list) en lotes de hasta 50. Envía la clave en una cabecera. Informa duplicados, IDs omitidos y videos que solo se pueden abrir en YouTube. Dos videos con el mismo título y distinto ID conservan códigos separados.

**Conservá `data/library.json` en tu PC.** Guarda la última importación válida y el historial privado de importación en `codes`. El importador valida el resultado completo antes de reemplazarlo. Una falla de red, una lista vacía o un archivo inválido interrumpen el proceso. Si cambiás de PC, trasladá el archivo y las etiquetas de forma privada.

**Los números del karaoke se asignan por orden alfabético.** Al preparar `public/catalogo.json`, la app aplica las etiquetas y ordena los títulos visibles en español, sin distinguir mayúsculas ni acentos. Los títulos iguales se ordenan por artista y después por ID de video. La numeración empieza en `#001` y sigue sin saltos. El editor local usa el mismo orden.

Cambiar el orden de la playlist en YouTube mantiene los números. Agregar, quitar o renombrar temas puede cambiar la numeración al actualizar el catálogo. Después de publicar, recargá la página en cada dispositivo. Las búsquedas, los filtros y los favoritos conservan los números del catálogo completo.

## 3. Cargar artistas, idiomas, géneros, categorías y alias

**Anime**, **Juegos** y **Disney** son categorías independientes del género musical. Tocá una para ver los géneros disponibles en esa selección. Podés combinarla con un género, idioma, favoritos o una búsqueda como `Persona 5`, `opening` o `Pixar`. En **Disney** también podés buscar por película, por ejemplo `Frozen` o `El rey león`. **Todos** quita la categoría y el género. **Limpiar filtros** restablece todo.

Para clasificar varias canciones juntas, ejecutá lo siguiente.

```powershell
npm.cmd run etiquetas
```

Abrí [el editor local](http://127.0.0.1:4310). Filtrá por texto o género, tildá canciones o elegí **Seleccionar visibles**. La selección se mantiene al filtrar. Revisá el total, escribí uno o varios géneros separados por comas y elegí agregar, reemplazar o quitar. Hacé clic en **Aplicar**. Al terminar, usá **Descargar etiquetas.json** y reemplazá **`C:\Develop\Karaoke\data\etiquetas.json`** por la descarga. Detené el editor con Ctrl+C. Volvé a iniciar la vista previa o compilá. El editor se ejecuta únicamente en la PC y los cambios se guardan al reemplazar el archivo.

Para clasificar nuevos temas en el editor, seleccioná las canciones y elegí **Anime**, **Juegos**, **Disney** o **Quitar categoría**. Pulsá **Aplicar categoría**. Esto conserva los géneros y demás etiquetas. Descargá y guardá el archivo como se indica arriba. Los videos nuevos requieren clasificación manual.

También podés editar ese JSON en UTF-8. Usá el `videoId` que muestra el editor o la propiedad `id` en `data/library.json`. Este ejemplo tiene un ID ilustrativo.

```json
{
  "Ejemplo1234": {
    "name": "Nombre para mostrar",
    "artist": "Artista",
    "language": "Español",
    "category": "Anime",
    "genres": ["Pop", "Baladas"],
    "aliases": ["Otro nombre", "Abreviatura"]
  }
}
```

Los campos son opcionales. El título y canal originales siguen disponibles como fuente de YouTube. Los temas sin nombre personalizado usan el título original y los que no tienen género muestran **Sin clasificar**. El canal no se toma como artista. Las etiquetas sobreviven a cada importación y se combinan al compilar. **Todo lo que cargues para los temas activos, incluidos los alias, será público.**

## 4. Publicar el catálogo local en Netlify

### Sitio conectado a Git

El archivo que tiene que llegar a Git es **`public/catalogo.json`**. Contiene los temas activos, números y etiquetas de la última preparación local. Cualquiera con acceso al repositorio o al sitio podrá ver esos datos, incluso si la playlist es no listada. Mantené `.env`, `data/playlist.txt` y `data/library.json` fuera de Git.

El [archivo de configuración de Netlify](https://docs.netlify.com/build/configure-builds/file-based-configuration/) de este proyecto es [netlify.toml](netlify.toml). Ejecuta `npm run build:deploy` desde la raíz y publica `dist/otra-mas/browser`. Angular copia el JSON sin modificarlo y la verificación compara los archivos byte por byte. Si falta el catálogo, está dañado o es una demo, el deploy falla. En Netlify no configures la clave, la URL de la playlist ni un comando de importación.

La primera vez, incluí en el commit la configuración, los scripts, el código de la app, las etiquetas y el JSON público. Después, para actualizar el mismo sitio, hacé lo siguiente en la PC que conserva `data/library.json`.

1. Si agregaste videos en YouTube, ejecutá `npm.cmd run actualizar`. Si solo editaste etiquetas, ejecutá `npm.cmd run build`. Ambos dejan actualizado `public/catalogo.json`. Para preparar solo el JSON desde la biblioteca local, sin llamar a YouTube, también podés usar `node tools/prepare.mjs`.
2. Verificá los cambios con `git status --short` y subí el catálogo y las etiquetas a la rama que usa Netlify. Este ejemplo usa `main`.

```powershell
git add public/catalogo.json data/etiquetas.json
git commit -m "Actualizar el catálogo de karaoke"
git push origin main
```

3. Cuando termine el deploy, abrí `https://tu-sitio.netlify.app/catalogo.json` y verificá `"demo":false` y la fecha `updatedAt`. Recargá la app. El enlace que compartís sigue siendo el mismo.

### Publicación manual

Para compilar a partir de la última importación, incluso sin clave, usá lo siguiente.

```powershell
npm.cmd run build
```

Para traer cambios de YouTube y compilar en orden usá un solo comando.

```powershell
npm.cmd run actualizar
```

Si la importación falla, `actualizar` se detiene antes de la compilación. Volvé a intentarlo después de corregir el problema. Publicá únicamente después de una compilación correcta. El comando de compilación revisa los archivos de salida y busca credenciales. Verificá también el modo y la fecha antes de subirlos.

```powershell
Get-Content -Raw -Encoding UTF8 .\dist\otra-mas\browser\catalogo.json |
    ConvertFrom-Json | Select-Object demo, updatedAt
```

- **Carpeta exacta para subir** — `C:\Develop\Karaoke\dist\otra-mas\browser`. Dentro están `index.html`, `catalogo.json`, `_headers` y los recursos estáticos. Subí solo esa carpeta. No hace falta configurar variables de entorno en Netlify.
- **Primera publicación** — Arrastrá `browser` a [Netlify Drop](https://app.netlify.com/drop) y guardá el nombre del sitio. Elegí un nombre definitivo antes de compartirlo.
- **Actualizaciones** — Abrí el mismo proyecto en Netlify, entrá en **Deploys** y arrastrá la nueva carpeta `browser` a la zona de carga manual. Mantené el nombre del sitio y el dominio. [Guía de publicación manual](https://docs.netlify.com/deploy/create-deploys/).
- **Compartir** — Abrí la dirección publicada y tocá **Compartir**. El botón copia el enlace al inicio sin parámetros ni filtros. Si falla el portapapeles, seleccioná el texto que aparece y copialo a mano.
- **Actualización del catálogo** — Cada cambio en YouTube requiere `npm.cmd run actualizar` y otra publicación en el mismo sitio. Para cambios solo de etiquetas alcanza con compilar y volver a publicar. El archivo [`_headers`](public/_headers) pide revalidar `catalogo.json` al recargar. Quienes ya tienen la página abierta deben recargarla.

### Renovar o eliminar antes de 30 días

Programá una revisión, por ejemplo cada 25 días desde la fecha de importación visible al pie. Antes de que se cumplan 30 días, renová los datos de YouTube con `npm.cmd run actualizar` y publicá la salida nueva. Compilar la misma copia no renueva los datos. Si no podés renovarlos, retirá el sitio o publicá una versión sin esos datos. Revisá y eliminá las copias vencidas de `data/library.json`, `public/catalogo.json`, `.generated`, `dist`, respaldos, historial de Git y despliegues anteriores que sigan accesibles, incluidos sus enlaces individuales en Netlify. Actualizar un archivo en Git conserva las versiones anteriores en su historial. Si preferís evitar guardar estos datos en el historial, usá la publicación manual sin subir el JSON al repositorio. Consultá las [políticas de datos de YouTube, sección III.E.4](https://developers.google.com/youtube/terms/developer-policies).

## 5. Cantar y probar

Las canciones aparecen en cuadrícula. Podés elegir **Ver lista**. En ambas presentaciones, escribí `42`, `042` o `#042`, confirmá el nombre y tocá la miniatura o el título. La tecla `/` enfoca y selecciona la búsqueda desde fuera de los campos y del iframe. **Sorprendeme** propone un tema de los resultados sin reproducirlo. El corazón guarda un favorito en el navegador actual.

En cada canción, **Copiar enlace de YouTube** copia la URL del video para compartirla por WhatsApp. Si el navegador bloquea el portapapeles, la app muestra el enlace para copiarlo a mano. Las canciones ficticias de la demo carecen de video y omiten este botón.

Las canciones con el ícono de enlace externo tienen la inserción deshabilitada y abren el video directamente en una pestaña nueva de YouTube. La búsqueda y los filtros quedan en la pestaña del karaoke. Si **Sorprendeme** te sugiere una de estas canciones, tocá **Abrir en YouTube**.

Las canciones con el ícono de reproducción abren el [reproductor oficial de YouTube](https://developers.google.com/youtube/iframe_api_reference) dentro de la app. Usá sus controles para iniciar o pasar a pantalla completa. Cuando termina el video, la app recupera la vista anterior sin adelantar a otro tema. Podés salir antes con **Volver a las canciones**.

El fondo toma los colores de la miniatura. Si la imagen falla, conserva las luces violeta y coral. El ecualizador de **Sonando ahora** es decorativo. Se anima durante la reproducción y se detiene al pausar. Si activás la opción de reducir movimiento en tu dispositivo, el fondo y las barras quedan estáticos.

Durante la reproducción, **Volver a las canciones** y **Abrir en YouTube** se ocultan tras cuatro segundos de inactividad. Para verlos de nuevo, mové el mouse o tocá el fondo fuera del video, usá el teclado o pausá la canción.

### Si un video no carga

- **Error 101 o 150** — YouTube rechazó la reproducción integrada. Para probar en la PC, abrí [el karaoke en localhost](http://localhost:4200/). Si persiste, usá **Abrir en YouTube** o elegí otra versión del tema que permita inserción. El [dato de inserción del catálogo](https://developers.google.com/youtube/v3/docs/videos#status.embeddable) no garantiza la reproducción en todos los sitios.
- **Error 153** — YouTube no pudo identificar el origen. Usá la dirección HTTP local o la dirección HTTPS publicada y revisá si una extensión de privacidad bloquea el encabezado `Referer`.

La clave de la API solo se usa para importar. Cambiarla no modifica los [permisos del reproductor](https://developers.google.com/youtube/iframe_api_reference#onError).

### Pruebas automáticas

Para correr las pruebas con Chrome instalado, usá lo siguiente.

```powershell
npm.cmd test
npm.cmd run build
npm.cmd run test:e2e
node tests/preview.mjs
```

Para usar Edge en las pruebas, definí `$env:BROWSER_CHANNEL = "msedge"` antes de ejecutarlas. Los tests de Node simulan la API y cubren 123 entradas, paginación, duplicados, segunda página fallida, numeración por encima de 999, etiquetas, importación por consola y búsqueda. Playwright usa dos contextos separados en Chrome, una API de reproducción simulada y un servidor local de archivos para las pruebas. La vista previa guarda capturas de la compilación en `test-results`. Estas pruebas no consumen cuota ni reproducen videos reales.

Para comprobar la integración real, importá una lista propia y abrí el karaoke desde la vista previa HTTP o el sitio HTTPS. Elegí un tema con inserción habilitada, probá pantalla completa y dejalo llegar al final. Confirmá que volvés al mismo resultado. Si un video no permite inserción, verificá su enlace externo. Si el reproductor muestra un error de identificación, revisá que el navegador permita enviar el origen HTTP al reproductor y que no se haya abierto el archivo con `file://`.
