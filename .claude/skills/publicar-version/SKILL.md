---
name: publicar-version
description: Preparar una versión de Rat's Crumbs o recuperar una release que ha fallado. Úsala cuando se pida publicar, pasar development a main, saber qué número saldrá o arreglar el workflow Release.
---

# Publicar una versión

Un push a `main` publica la imagen y la release sin más pasos. Fusionar en `main` es publicar: hazlo solo si el usuario lo ha pedido de forma expresa.

## Antes

1. `git fetch --tags` y revisa lo que entra: `git log --oneline origin/main..origin/development`.
2. Calcula el número que saldría, sin escribir nada en el repositorio:

   ```sh
   SHA=$(git rev-parse HEAD) GITHUB_OUTPUT=/dev/stdout GITHUB_STEP_SUMMARY=/dev/stdout node .github/scripts/version.ts
   ```

   En Git Bash de Windows, usa archivos temporales en vez de `/dev/stdout`.
3. Comprueba que el número corresponde a los cambios. Con *squash* solo cuenta el título final: debe empezar por `feat:` si hay algo nuevo.
4. `npm run check && npm run lint && npm test`. Si cambian Docker o las tablas, sigue también la skill `probar-imagen`.
5. Si cambia `compose.yaml` o `.env.example`, dilo en el PR: en el servidor hará falta `git pull` además del comando de actualizar.

Abre el PR de `development` a `main` y espera a **CI / required**. Para ensayar sin publicar: **Actions → Release → Run workflow**.

## Después

Comprueba que Release ha terminado bien y que existen la release y las etiquetas `X.Y.Z`, `X.Y` y `latest` en GHCR.

## Si falla

- **CI en rojo:** no se publica nada. Se arregla con otro commit.
- **Release a medias:** usa **Re-run failed jobs** en la misma ejecución. Reanuda el borrador y no sobrescribe la imagen.
- **«Su borrador es de otro commit»:** una release anterior quedó a medias. Repite primero esa.
- No borres tags, releases ni imágenes para desbloquearlo sin preguntar.
