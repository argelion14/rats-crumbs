# Rat's Crumbs

Las migas de cada día, guardadas en un diario personal con notas, fotos y vídeos. Se instala en tu propio servidor con Docker y se usa desde el navegador, en el ordenador o en el móvil.

## Instalar

Necesitas Docker con Compose.

```sh
git clone https://github.com/argelion14/rats-crumbs.git
cd rats-crumbs
cp .env.example .env    # elige aquí la carpeta de datos
docker compose up -d --build
```

Abre `http://IP-DEL-SERVIDOR:8420` y crea la contraseña. Hazlo nada más arrancar: hasta que exista, cualquiera de tu red podría crearla.

Las fotos y los vídeos ocupan mucho, así que en `CARPETA_DATOS` conviene poner una carpeta de un disco grande.

**No abras el puerto 8420 en el router.** La conexión de casa va sin cifrar y el acceso desde fuera necesita HTTPS o una red privada.

## Actualizar

```sh
git pull
docker compose up -d --build
```

## Copia de seguridad

Todo está en `CARPETA_DATOS`: la base de datos (`diario.db`), los archivos tal como los subiste (`originales`) y las versiones ligeras (`versiones`). Para la copia, para el diario, copia la carpeta entera a otro disco y vuelve a arrancarlo:

```sh
docker compose stop
cp -a datos /ruta/de/otro/disco/
docker compose start
```

## Si olvidas la contraseña

```sh
docker compose exec diario node scripts/borrar-contrasena.js
```

Al abrir el diario te pedirá una nueva. Las notas no se tocan.

## Cómo funciona

- **SvelteKit** sirve la web y **SQLite** guarda las notas.
- Los archivos se suben por partes con **tus**: si se corta la conexión, siguen donde iban.
- **FFmpeg** prepara de cada vídeo una versión de 720p, y **sharp** una versión ligera de cada foto. El original se conserva siempre y se puede descargar.
- Formatos: JPG, PNG, WebP, GIF, AVIF, HEIC, MP4, MOV, M4V, WebM, MKV, AVI y 3GP.

## Desarrollo

Necesitas Node 22 o posterior y FFmpeg.

```sh
npm install
npm run dev
npm run check
npm test
```
