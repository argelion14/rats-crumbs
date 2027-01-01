---
name: probar-imagen
description: Construir y probar la imagen Docker de Rat's Crumbs en local sin tocar el diario real. Úsala al cambiar Dockerfile, compose, scripts/arrancar.sh, dependencias o tablas, o si el contenedor no arranca.
---

# Probar la imagen en local

El contenedor `rats-crumbs`, el puerto 8420 y `datos/` pueden ser el diario real. No los pares, borres ni reutilices.

## Prueba rápida

```sh
export MSYS_NO_PATHCONV=1   # Git Bash en Windows: si no, cambia /datos por una ruta de Windows
docker build --build-arg VERSION=0.0.0-prueba -t rats-crumbs:prueba .
bash .github/scripts/smoke.sh rats-crumbs:prueba 0.0.0-prueba
```

Arranca con datos vacíos, comprueba `/health` y que `/api/version` pide sesión, y limpia al terminar.

## Verla en el navegador

```sh
docker run -d --name rats-crumbs-prueba --init -p 127.0.0.1:18420:8420 \
  -v rats-crumbs-prueba:/datos -e UPDATE_CHECK_ENABLED=false rats-crumbs:prueba
```

Abre `http://127.0.0.1:18420`. Al terminar:

```sh
docker rm -f rats-crumbs-prueba && docker volume rm rats-crumbs-prueba && docker rmi rats-crumbs:prueba
```

## Si cambian las tablas

Arranca antes la última imagen publicada (`ghcr.io/argelion14/rats-crumbs:latest`) con ese volumen de prueba, crea contraseña y una nota, y cámbiala por la nueva con el mismo volumen. La nota debe seguir ahí.

## Fallos conocidos

- `set: Illegal option -`: `scripts/arrancar.sh` tiene CRLF. Conviértelo a LF y reconstruye.
- `EACCES … mkdir '/datos'` en Git Bash: falta `MSYS_NO_PATHCONV=1`.
