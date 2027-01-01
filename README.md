# Rat's Crumbs

Las migas de cada día, guardadas en un diario personal con notas, fotos y vídeos. Se instala en tu propio servidor con Docker y se usa desde el navegador, en el ordenador o en el móvil.

## Instalar

Necesitas Docker con Compose.

```sh
git clone https://github.com/argelion14/rats-crumbs.git
cd rats-crumbs
cp .env.example .env    # elige aquí la carpeta de datos
docker compose up -d
```

Abre `http://IP-DEL-SERVIDOR:8420` y crea tu usuario de administrador. Te pedirá un código de un solo uso que aparece en los registros del contenedor, para que nadie de tu red se te adelante:

```sh
docker compose logs diario
```

El código cambia cada vez que se reinicia el contenedor: usa el último.

Las fotos y los vídeos ocupan mucho, así que en `CARPETA_DATOS` conviene poner una carpeta de un disco grande.

**No abras el puerto 8420 en el router.** La conexión de casa va sin cifrar y el acceso desde fuera necesita HTTPS o una red privada.

## Usuarios y notas compartidas

Hay un solo administrador, tú, y los **lectores** que crees en **Administración**. No hay registro público. Ahí también les cambias la contraseña, los desactivas, los borras y ves cuándo entraron por última vez. Desactivar a alguien o cambiar su contraseña cierra todas sus sesiones al momento.

| | Administrador | Lector |
| --- | --- | --- |
| Notas, calendario, buscador y galería | Todo | Solo lo compartido |
| Escribir, subir, editar y borrar | Sí | No |
| Descargar los archivos originales | Sí | No |
| Mapa, resúmenes, PDF, ajustes y administración | Sí | No |
| Cambiar su propia contraseña | Sí | Sí |

Los lectores no reciben los originales porque pueden llevar dentro la ubicación de la foto. Ven la versión ligera, que no la lleva.

Cada nota tiene la casilla **Solo para mí**, marcada al escribir una nueva. Mientras lo esté, los lectores no la ven en ningún sitio ni pueden abrir sus archivos con el enlace directo. Para cambiar muchas a la vez, entra en **Administración → Elegir qué notas se comparten**.

Tras 10 intentos fallidos con un usuario hay que esperar 15 minutos.

## Etiquetas y estado de ánimo

Cada nota admite varias etiquetas y un estado de ánimo de cinco niveles, los dos opcionales. Se ponen al escribirla o al editarla, y desde la propia nota se puede crear una etiqueta nueva. En **Ajustes** se cambian de nombre y de color o se borran; al borrar una etiqueta, sus notas se quedan.

Para filtrar, pulsa una etiqueta o un estado de ánimo en cualquier nota, o entra en **Filtrar por etiqueta o estado de ánimo**, debajo del calendario. Los filtros se combinan con el buscador.

## Borradores

Mientras escribes o editas, el texto, las fotos ya subidas y el resto de la nota se guardan solos como borrador. La nota publicada no cambia hasta que pulsas **Guardar nota**, tampoco si quitas una foto.

- Si cierras el navegador, al volver a abrir la nota puedes recuperar el borrador o descartarlo. Hay uno por nota, más el de la nota nueva, y se ven desde cualquier dispositivo donde entres como administrador. Los lectores no los ven.
- Sin conexión, lo que escribes queda en ese navegador y se envía al recuperarla. Si cierras antes, el borrador te espera en ese mismo navegador.
- Si otro dispositivo cambia el mismo borrador, o guarda la nota mientras la editas, la app avisa, enseña lo que hay en el otro y te deja elegir. No sobrescribe nada sin preguntar.

Las fotos y vídeos que no terminan de subirse no entran en el borrador.

## Papelera

Al borrar una nota va a la **Papelera**, enlazada debajo del calendario, con sus fotos y vídeos. Deja de verse en el resto de la app, y desde ahí se restaura completa, se borra para siempre o se vacía todo.

Las notas de la papelera se borran solas a los 30 días. El plazo se cambia ahí mismo a 7, 30 o 90 días, o se desactiva. Las demás notas nunca se borran solas.

El borrado definitivo elimina también el original, la miniatura y la versión ligera. Si se apaga el servidor a medias, termina al volver a arrancar. No borra tus copias de seguridad ni `diario-antes-de-actualizar.db`, que guarda el texto de las notas tal como estaban antes de la última actualización.

## Mapa de fotos

Al subir una foto, el servidor lee del original dónde y cuándo se hizo (JPG, HEIC, PNG, WebP y AVIF) y la coloca en **Mapa**. Las fotos que ya tenías se leen solas al actualizar. Si una no tiene ubicación, aparece debajo del mapa para ponerla a mano. Para corregirla o quitarla, usa **Cambiar ubicación** en el mapa o **Ubicación** en el visor de fotos.

**Privacidad.** El dibujo del mapa viene de [OpenStreetMap](https://www.openstreetmap.org). Al abrir un mapa, tu navegador le pide las zonas que estás viendo, así que ese servicio conoce esas zonas, tu dirección IP y la dirección desde la que abres el diario (exige este dato). Nunca recibe fotos, notas ni las coordenadas de los marcadores. Las fotos que muestra el diario no llevan la ubicación dentro; el archivo de **Descargar original**, sí.

### Si las fotos del móvil llegan sin ubicación

Algunos navegadores la quitan antes de enviar la foto, y el diario no puede recuperarla:

| Móvil | Foto de la galería | Foto hecha desde el diario |
| --- | --- | --- |
| Android (Chrome, y también Firefox) | **La pierde siempre**: Android solo da la ubicación a las apps con un permiso que los navegadores no piden | Chrome suele conservarla |
| iPhone (Safari) | La conserva desde iOS 17 si está activada en el selector | **La pierde casi siempre** |

Para evitarlo:

- **Android:** haz la foto desde **Añadir fotos o vídeos → Cámara**. Para las que ya tienes, pásalas al ordenador por cable y súbelas desde ahí, o pon la ubicación a mano.
- **iPhone:** haz la foto con la app Cámara y elígela después de la fototeca. En el selector, pulsa **Opciones** y activa **Ubicación**. En Ajustes, la Cámara debe tener permiso de localización.
- **Ordenador:** los navegadores envían el archivo tal cual.

Estos datos vienen de [mediciones publicadas en 2026](https://dev.to/nishiokya/photo-gps-in-the-browser-ios-safari-and-android-chrome-fail-in-opposite-ways-3fkp), del [registro de errores de Safari](https://bugs.webkit.org/show_bug.cgi?id=207088) y, para Firefox, de [un solo testimonio](https://news.ycombinator.com/item?id=47750669). Pueden cambiar con cada versión.

## Resúmenes

En **Resúmenes** se elige un mes o un año y se pulsa **Crear resumen**. Reúne los días con notas, el número de notas, fotos y vídeos, las etiquetas más usadas, la evolución del estado de ánimo, los lugares y una selección de notas y fotos. Se calcula en tu servidor, sin IA ni servicios externos; solo el dibujo del mapa viene de OpenStreetMap.

En **Editar texto y momentos** se añade un texto propio y se eligen las notas y fotos que destacar. **Volver a generar** actualiza los datos y respeta esos cambios. Las fotos hechas a menos de 5 km cuentan como el mismo lugar.

## Exportar a PDF

En **Ajustes → Exportar a PDF** se crea un PDF de todo el diario, un mes, un año, un rango de fechas o un resumen, y se puede limitar a las notas con ciertas etiquetas. Lleva portada, notas por fecha, etiquetas, estado de ánimo y fotos; de los vídeos sale la miniatura con su fecha y duración. Se elige si incluye las fotos, el estado de ánimo y las ubicaciones, que van desactivadas.

Se crea en tu servidor y en segundo plano: puedes cerrar la página y volver más tarde. Las fotos van reducidas. Los PDF se borran a las 24 horas o al reiniciar el contenedor, así que descárgalos antes.

En las pruebas, 600 fotos necesitaron algo más de 300 MB de memoria y dieron un PDF de 69 MB; 3000 fotos, cerca de 1 GB. Si el servidor va justo, exporta por años.

## Recordatorio por Telegram

Cada día, a la hora que elijas, un bot tuyo te hace una pregunta para ayudarte a recordar algo. También puede avisarte cuando ya se puede crear el resumen del mes o del año y cuando sale una versión nueva del diario.

1. En Telegram, abre **@BotFather**, envía `/newbot` y copia el token que te da.
2. Abre tu bot nuevo y pulsa **Iniciar**. Si no, no puede escribirte.
3. Averigua tu número de chat, por ejemplo con **@userinfobot**.
4. En **Ajustes → Recordatorio por Telegram**, pega los dos datos y pulsa **Conectar**. Solo puede hacerlo un administrador.
5. Envía un mensaje de prueba, elige la hora y activa el recordatorio.

La hora es la del reloj de tu zona, también cuando cambia en verano e invierno. Si el servidor estaba apagado o falla la red, lo intenta más tarde ese mismo día. Los mensajes llevan solo la pregunta o el aviso y, si la configuras, la dirección del diario: nunca tus notas. No hay que abrir ningún puerto.

El token y el chat se guardan en la base de datos del diario, sin cifrar, y no se vuelven a mostrar ni salen en los registros. Están también en tus copias de seguridad: no las compartas. Como al diario se entra por HTTP, ponlos desde la red de casa. Si el token se filtra, envía `/revoke` a **@BotFather** y guarda el nuevo.

Si lo prefieres, puedes seguir poniéndolos en `.env` como `TELEGRAM_BOT_TOKEN` y `TELEGRAM_CHAT_ID`. Lo guardado en la web manda sobre `.env`; si lo quitas, vuelve a usarse `.env`.

## Temas

Al pie de cada página se elige el tema, también antes de entrar: **Según el dispositivo**, **Claro**, **Oscuro**, **Invernal** o **Primaveral**. Si no eliges nada, sigue al dispositivo y cambia con él. Cada navegador recuerda el suyo durante un año, y la página se abre ya con sus colores.

Con colores oscuros el mapa también se oscurece. Los PDF salen siempre en claro.

## Actualizar

El pie de página muestra la versión instalada y avisa cuando hay otra más nueva. Si has conectado Telegram, también te llega un mensaje por cada versión, de 9:00 a 22:00; se apaga en **Ajustes → Recordatorio por Telegram**. En **Acerca de** están las notas de la versión y el comando, que se ejecuta en el servidor, en la carpeta del diario:

```sh
docker compose pull && docker compose up -d
```

El diario solo avisa: nunca se actualiza solo. Las notas, fotos y vídeos siguen en `CARPETA_DATOS`. Si una versión cambia la base de datos, antes guarda ahí una copia de las notas, `diario-antes-de-actualizar.db`, que se sustituye en cada cambio. Antes de un cambio de versión grande (de 1.x a 2.x), haz una copia de seguridad. Si las notas de la versión dicen que ha cambiado `compose.yaml`, haz antes `git pull`.

Para quedarte en una versión, pon `VERSION_DIARIO=0.1.0` en `.env`. Para volver a una anterior, pon su número y ejecuta el mismo comando.

El servidor pregunta a GitHub cada 6 horas. Un administrador puede cambiarlo (de 1 a 168) o apagarlo en **Ajustes → Versiones nuevas**, sin reiniciar. También se puede en `.env`, con `HORAS_ENTRE_CONSULTAS` y `BUSCAR_ACTUALIZACIONES=no`, pero en cuanto guardas algo en la web manda lo de la web.

### Al pasar a la versión con usuarios

1. **Haz una copia de seguridad** (más abajo).
2. Actualiza y abre el diario. Se habrá cerrado tu sesión.
3. Escribe tu contraseña de siempre y elige tu nombre de usuario. Solo se pide una vez.

Todas las notas que ya tenías quedan como **Solo para mí**. No se puede volver a una versión anterior sin restaurar la copia.

### Si lo instalaste compilando en el servidor

Conserva tu `.env`: mientras `CARPETA_DATOS` no cambie, los datos son los mismos. Haz una copia de seguridad y después:

```sh
git pull
docker compose pull && docker compose up -d
```

### Si el repositorio o la imagen son privados

Son dos permisos distintos:

- **Descargar la imagen.** Crea en GitHub un token *classic* solo con `read:packages` y entra una vez en el servidor con `docker login ghcr.io -u TU_USUARIO`, pegando el token como contraseña.
- **Avisar de versiones nuevas.** Crea un token *fine-grained* limitado a este repositorio, con **Contents: Read-only**, y ponlo en `.env` como `GITHUB_TOKEN`. Solo lo usa el servidor para preguntar a GitHub; no llega al navegador ni a los registros.

## Copia de seguridad

Todo está en `CARPETA_DATOS`: la base de datos (`diario.db`), los archivos tal como los subiste (`originales`) y las versiones ligeras (`versiones`). Para la copia, para el diario, copia la carpeta entera a otro disco y vuelve a arrancarlo:

```sh
docker compose stop
cp -a datos /ruta/de/otro/disco/
docker compose start
```

## Si olvidas la contraseña

```sh
docker compose exec diario node scripts/recuperar-acceso.js
```

Muestra tu usuario y una contraseña nueva, y cierra tus sesiones. Entra con ella y cámbiala en **Ajustes → Mi cuenta**. Las notas no se tocan. A un lector se la cambias tú en **Administración**.

## Cómo funciona

- **SvelteKit** sirve la web y **SQLite** guarda las notas.
- Los archivos se suben por partes con **tus**: si se corta la conexión, siguen donde iban.
- **FFmpeg** prepara de cada vídeo una versión de 720p, y **sharp** una versión ligera de cada foto. El original se conserva siempre y se puede descargar.
- **Typst** compone los PDF, con fuentes incluidas en la imagen.
- Formatos: JPG, PNG, WebP, GIF, AVIF, HEIC, MP4, MOV, M4V, WebM, MKV, AVI y 3GP.

## Desarrollo

Necesitas Node 22 o posterior y FFmpeg. Para crear PDF, también [Typst](https://github.com/typst/typst/releases) 0.15.

```sh
npm install
npm run dev
npm run lint
npm run check
npm test
```

Para probar la imagen compilada en local, sin descargarla de GHCR:

```sh
docker compose -f compose.yaml -f compose.local.yaml up -d --build
```

Aparece como «Compilación de desarrollo» y no busca actualizaciones.

`GET /health` es público y devuelve el estado y la versión. `GET /api/version` pide sesión y devuelve también la última versión, el enlace y el resultado de la última consulta.

## Publicar una versión

Cada push a `main` publica una versión, sin pasos manuales:

1. **CI** pasa lint, tipos y tests, construye la imagen y prueba `/health`.
2. Si todo va bien, **Release** calcula el número, vuelve a construir y probar la imagen, crea un borrador de la release, sube la imagen a GHCR (`X.Y.Z`, `X.Y` y `latest`) y solo entonces hace públicos la release y su tag.

El número sale de los mensajes de los commits desde el último tag ([Conventional Commits](https://www.conventionalcommits.org/es)):

| Commit | Sube | Ejemplo |
| --- | --- | --- |
| `feat!: …`, `fix(api)!: …` o un pie `BREAKING CHANGE: …` | MAJOR | 0.1.0 → 1.0.0 |
| `feat: …` o `feat(fotos): …` | MINOR | 0.1.0 → 0.2.0 |
| Cualquier otro | PATCH | 0.1.0 → 0.1.1 |

La primera es `v0.1.0`. Si fusionas con *squash*, solo cuenta el mensaje final: revisa que el título empiece por `feat:` cuando toque.

**Probar sin publicar:** en **Actions → Release → Run workflow**. Pasa el CI, calcula el número, construye la imagen y la prueba. No crea tags ni releases y no sube nada a GHCR.

**Si falla a medias,** usa **Re-run failed jobs** en esa misma ejecución: continúa donde estaba y no sobrescribe una versión existente. Mientras no se resuelva, la siguiente release se detiene porque ese número está reservado.
