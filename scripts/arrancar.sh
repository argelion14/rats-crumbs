#!/bin/sh
# Docker crea la carpeta de datos como root; la app funciona con un usuario sin privilegios.
set -e
chown diario:diario /datos 2>/dev/null || echo 'Aviso: este disco no permite cambiar el dueño de /datos.'
exec setpriv --reuid=diario --regid=diario --init-groups node build
