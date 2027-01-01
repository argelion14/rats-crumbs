# Rat's Crumbs

Diario personal con notas, fotos y vídeos, para un solo usuario y un servidor doméstico (ZimaBoard 2, amd64). SvelteKit 3 + Svelte 5, TypeScript, SQLite (`better-sqlite3`) y Docker. El README explica instalación, despliegue y releases.

## Comandos

```sh
npm ci --ignore-scripts   # better-sqlite3 y sharp ya traen binario; sin la opción, npm compila SQLite
npm run dev
npm run check && npm run lint && npm test   # lo mismo que exige el CI
npx vitest run tests/temas.test.ts          # un solo archivo
```

## Dónde está cada cosa

- `src/hooks.server.ts`: sesión, permisos, rechazo de peticiones de otras webs, cabeceras y tema. `/api` y `/media` responden 401 o 403 en vez de redirigir.
- `src/lib/server/access.ts`: qué rutas son públicas y cuáles puede usar un lector. Una ruta nueva queda solo para el administrador. `tests/rutas.test.ts` exige una fila por ruta y acción.
- `src/lib/server/`: lo que toca disco, base de datos o red. `db.ts` crea las tablas de la primera versión y `migrations.ts` aplica los cambios posteriores.
- `src/lib/`: código compartido con el navegador. `src/lib/themes.ts` y `src/app.css` definen los temas.
- `src/lib/server/export.typ`: plantilla de los PDF. Los textos le llegan en `data.json`, nunca dentro de la plantilla.
- `.github/scripts/`: cálculo de versión, prueba de la imagen y publicación.

## Convenciones

- Código e identificadores en inglés. Textos de la interfaz, comentarios, rutas, variables de `.env`, commits y documentación, en español.
- Tabuladores. Los comentarios explican el porqué, no lo que hace la línea.
- Imports con `#lib/…` y extensión `.ts`; no se usa `$lib`.
- Svelte 5 con runas. `{@attach enhance(…)}` en vez de `use:enhance`, y `class={[…]}` o `class={{…}}` en vez de `class:`: `npm run check` avisa de las formas antiguas.
- Los colores salen de las variables de `src/app.css`. No escribas colores sueltos en componentes, salvo sobre fotos y vídeos.

## Cuidado con

- **Datos reales.** `datos/` y el contenedor `rats-crumbs` (puerto 8420) pueden ser el diario del usuario. Para probar, usa otra `DATA_DIR`, otro puerto y otro nombre de contenedor.
- **Notas «Solo para mí».** Toda consulta que llegue a un lector recibe `locals.scope`. No pases `'all'` desde una ruta que él pueda abrir.
- **Borradores.** `Composer.svelte` usa `src/lib/autosave.ts`. Todo cambio en una nota sube `entries.revision`, que es lo que detecta ediciones en dos dispositivos: hazlo también si añades otra forma de modificarla.
- **Papelera.** Lee de la vista `notes`, que no incluye las notas borradas. La tabla `entries` es solo para escribir y para la papelera.
- **Cambiar tablas.** Hay instalaciones con datos. Añade un paso al final de `MIGRATIONS`, sin tocar los anteriores ni las tablas de `db.ts`, y pruébalo con una base de la versión publicada. Que solo añada: así se puede volver a la versión anterior.
- **Se entra por HTTP** desde la red de casa. No hay `navigator.clipboard` ni otras API que exigen HTTPS, y las cookies no pueden ser siempre `secure`.
- **Ubicaciones.** Lo puesto a mano (`place_edited`) manda sobre los metadatos. A OpenStreetMap solo se le piden teselas; no le envíes coordenadas, textos ni fotos.
- **`GITHUB_TOKEN` y el token y el chat de Telegram** no deben llegar al navegador ni a los registros. Los de Telegram se guardan en `settings` (clave `telegram`) o en `.env`: la página solo sabe de dónde salen. No registres el error original de `fetch`: puede incluir la cabecera o, en Telegram, la dirección con el token. A Telegram no se le envía contenido de las notas.
- **Fin de línea.** Los `.sh` van con LF (`.gitattributes`); con CRLF el contenedor no arranca.

## Ramas y versiones

- **No crees ramas nuevas.** La única que puedes crear es `development`, y ahí van todos los commits, sin ramas por tarea ni worktrees. Lo impide `.claude/hooks/ramas.mjs`; no lo esquives ni lo cambies sin que el usuario lo pida.
- Se trabaja en `development`. **Todo push a `main` publica una versión**: no lo hagas sin que el usuario lo pida.
- El número sale de los commits (Conventional Commits): `feat:` sube MINOR, `feat!:` o `BREAKING CHANGE:` sube MAJOR y lo demás PATCH. No se edita a mano la versión de `package.json` ni se crean tags.
