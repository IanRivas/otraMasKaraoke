# Otra Más · Karaoke web estático para Codex

Construí en este workspace una web de karaoke en español rioplatense. Esta es la versión que quiero implementar ahora y reemplaza el alcance de cualquier prompt anterior de karaoke. Revisá los archivos existentes, respetá los cambios locales y avanzá desde la implementación hasta las pruebas. Si falta una credencial o una playlist, usá la demo sin bloquear el desarrollo.

## Cómo la voy a usar

Tengo una playlist de karaoke en YouTube y la PC conectada por HDMI a una TV de 98 pulgadas. Ya tengo micrófonos y parlantes. Les paso un link por WhatsApp a mis amigos para que miren el catálogo mientras alguien canta. Cada canción tiene un número corto. Si alguien me dice “la 042”, escribo 042 en la PC, verifico el título y hago clic para reproducir. Cuando termina, vuelvo al catálogo y elijo manualmente el tema siguiente.

## Alcance estricto

- Frontend estático con Angular standalone, TypeScript, Signals y SCSS si el proyecto está vacío. Si ya hay un frontend funcional, aprovechalo. El resultado debe poder alojarse como archivos estáticos en Netlify.
- Sin backend en ejecución, base de datos, funciones serverless, SSR, cuentas, QR, sala, pedidos, cola, turnos, sincronización entre dispositivos ni avance automático. No solicites permisos de micrófono. No incluyas componentes inactivos para esas funciones.
- Solo se permite Node.js como herramienta de desarrollo, importación local, pruebas y compilación. Una vez publicada, la página debe funcionar con mi PC apagada. Cada dispositivo tiene su propio estado. Para reproducir videos hace falta internet.

## Dos vistas del mismo sitio

- Usá rutas con hash para que los enlaces directos funcionen en hosting estático. La raíz abre el catálogo. El botón “Copiar link para compartir” copia la URL absoluta de `#/catalogo`, limpia de búsquedas, filtros y datos personales. Si el portapapeles falla, mostrala para copiar a mano.
- En `#/catalogo`, priorizá uso desde el celular. Mostrá número de canción, miniatura, nombre, artista si está cargado, género y duración disponible. Permití buscar, marcar favoritos locales y copiar un texto breve como “#042 · Canción · Artista”. No cargues el reproductor en esta vista. El visitante no tiene que pegar una playlist ni configurar credenciales.
- En `#/tv`, usá la misma biblioteca con controles de reproducción locales y un acceso para compartir el catálogo. Documentá la URL para abrirla en la PC. Las rutas son dos interfaces, no un sistema de autenticación. Si alguien abre la vista TV en su propio celular solo controla ese celular. Ningún clic remoto debe afectar a la PC.
- Los números deben coincidir en ambas vistas, independientemente del orden, filtros y favoritos. Generá códigos numéricos únicos por videoId al importar, con al menos tres dígitos y sin límite de 999. Guardá la asignación en un archivo local de proyecto para conservarla en sucesivas importaciones aunque cambie el orden. No reutilices un número inmediatamente para otra canción. Para la búsqueda numérica aceptá 42, 042 y #042. Priorizá el código exacto sin impedir la búsqueda de títulos con números.

## Importar y publicar una playlist sin exponer la clave

1. Creá una herramienta de importación local, por ejemplo `npm run catalogo`. En la primera ejecución pedime por terminal que pegue el enlace de YouTube si no se configuró `YOUTUBE_PLAYLIST_URL`. Recordalo localmente para las siguientes actualizaciones. Aceptá enlaces de lista, de video con parámetro list o el ID de lista. Validá el dominio y el ID. Consultá solo los endpoints oficiales. Para una lista privada explicá cómo usar una pública o no listada.
2. Leé `YOUTUBE_API_KEY` de una variable de entorno local o de un archivo .env excluido de Git y de la carpeta pública. Incluí .env.example vacío. Usá YouTube Data API v3 solo durante la importación. No incluyas la clave en Angular, archivos publicados, logs, mensajes de error ni enlaces compartidos.
3. Implementá playlistItems.list con maxResults=50 y paginación completa mediante nextPageToken. Consultá videos.list en lotes de hasta 50 para duración y disponibilidad. Eliminá duplicados solo cuando coincida el ID de video. Mantené versiones distintas del mismo tema. Informá cuántos videos se importaron, cuáles no están disponibles y cuáles restringen la reproducción embebida. No hagas scraping.
4. Generá un catálogo JSON estático con los datos públicos mínimos, fecha de actualización y números asignados. Separá en un archivo editable los datos personales por videoId, como artista, nombre para mostrar, idioma, géneros y alias. Preservá las etiquetas al volver a importar. No uses el canal como artista ni la categoría de YouTube como género musical. Mantené visibles el título, la fuente y el canal originales. Si falta información, permití buscar por título y mostrá “Sin clasificar”.
5. Para clasificar rápido, ofrecé en desarrollo local una herramienta sencilla para filtrar, seleccionar varios resultados y asignarles géneros. Permití descargar el archivo de etiquetas que se utiliza al compilar. Documentá dónde guardarlo. Los géneros publicados deben ser iguales para todos. Los favoritos son individuales y se guardan en localStorage.
6. Validá la importación completa antes de reemplazar el catálogo anterior. Ante un error, conservá la última versión válida. Permití compilar sin credenciales a partir del JSON generado. Agregá una demo separada con canciones ficticias, sin simular que hay videos reales. Nunca sustituyas el catálogo publicado por una demo debido a un fallo.
7. Dejá un comando `npm run actualizar` que importe y compile en orden. Documentá cómo publicar la carpeta compilada en el mismo sitio de Netlify sin cambiar el enlace. Dejá claro que agregar un tema a YouTube requiere actualizar y volver a publicar. Configurá la revalidación del JSON para que al recargar se vea la versión nueva. Indicá la fecha de actualización y documentá la renovación o eliminación de datos de API antes de 30 días, incluidos los archivos publicados. No publiques datos sensibles. Una lista no listada incluida en este sitio quedará visible para quienes accedan a él.

## Encontrar un tema y cantarlo

- Buscador instantáneo en memoria, limitado al catálogo importado. Ignorá mayúsculas, tildes, puntuación, espacios repetidos y orden de palabras. Buscá por código, nombre, artista, título original y alias. Nunca consultes YouTube al escribir.
- Filtros por género, idioma y favoritos. Incluí Rock nacional, Pop, Cumbia, Cuarteto, Reggaetón, Baladas, Folklore, Rock internacional y los demás géneros que haya en el archivo. Mostrá cantidad de resultados y opción de limpiar filtros. Agregá “Sorprendeme” para sugerir una canción entre las filtradas, sin iniciar la reproducción.
- En la PC un clic en una miniatura o título abre un solo video mediante YouTube IFrame Player API. Usá el videoId individual, sin pasar la playlist al reproductor. Reproducí con controles oficiales, pantalla completa y proporción 16:9, sin tapar ni recortar letras o controles. Si el navegador bloquea el inicio, permití pulsar Play. Si el video no admite inserción, ofrecé abrirlo en YouTube y volver al catálogo.
- En el evento ENDED, cerrá la vista de reproducción de la app y recuperá el catálogo con la búsqueda, filtros, scroll y foco previos. No elijas ni reproduzcas otro tema. Incluí “Volver al catálogo” para salir antes de terminar. Mantené una forma rápida de buscar un nuevo código, por ejemplo la tecla / enfoca y selecciona el contenido del buscador cuando el foco está fuera del iframe. Hacer clic en favorito no debe reproducir el video.

## Estética

Quiero una interfaz de karaoke nocturna, moderna y fácil de leer desde el sillón. Fondo azul tinta, texto blanco cálido, detalles violeta y acento coral para la acción principal. Encabezado compacto con el nombre “Otra Más”, buscador grande “¿Qué querés cantar?”, géneros y canciones visibles desde el primer pantallazo. Usá tarjetas con miniatura en TV y filas compactas en celular. El código de cada tema tiene que ser fácil de leer en voz alta. Evitá portadas enormes y elementos decorativos que resten espacio al catálogo. Cuidá el contraste, el foco de teclado y los estados de carga y error.

## Verificación y entrega

- Probá con 123 elementos simulados, videos repetidos y un error de red en la segunda página. Verificá que un cambio de orden no cambie los números y que las etiquetas persistan.
- Abrí dos contextos de navegador, uno de celular y uno de TV. Verificá que el mismo código identifica la misma canción y que buscar o marcar favoritos en el celular no modifica la TV. Probá el fin de video y confirmá que no hay reproducción automática del siguiente.
- Revisá el diseño a 390×844 y 1920×1080. Ejecutá pruebas y compilación de producción. Comprobá que la salida estática no contiene credenciales ni requiere un servidor de aplicación.
- Dejá un README en español para Windows PowerShell con instalación, demo, configuración de la clave, importación, edición de géneros, compilación y publicación manual en Netlify. Indicá qué carpeta exacta subir, cómo actualizar el mismo sitio y qué enlace enviar a mis amigos. No publiques nada por tu cuenta.
- Al finalizar, resumí lo implementado, los comandos exactos, qué se verificó con YouTube real y qué se probó con datos simulados. Entregá código funcional, no solo un plan.

Referencias oficiales para implementar y verificar la integración

- [YouTube Data API · playlistItems.list](https://developers.google.com/youtube/v3/docs/playlistItems/list)
- [YouTube IFrame Player API](https://developers.google.com/youtube/iframe_api_reference)
- [Políticas de YouTube API](https://developers.google.com/youtube/terms/developer-policies)
- [Publicación de un sitio estático en Netlify](https://docs.netlify.com/deploy/create-deploys/)
