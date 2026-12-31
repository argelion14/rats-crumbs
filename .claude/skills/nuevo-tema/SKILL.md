---
name: nuevo-tema
description: Añadir, cambiar o quitar un tema de color de Rat's Crumbs (claro, oscuro, invernal, primaveral…). Úsala cuando se pida un tema nuevo, otra paleta o ajustar los colores de la interfaz.
---

# Temas de color

1. **Nombre:** añade la clave y el texto en `THEMES`, en `src/lib/themes.ts`. El selector y la validación salen de ahí.
2. **Colores:** añade en `src/app.css` un bloque `:root[data-theme='clave']` con `color-scheme` (`light` o `dark`) y las ocho variables:

   | Variable | Uso |
   | --- | --- |
   | `--ground` | Fondo de la página y texto de los botones |
   | `--sheet` | Fondo de campos y notas |
   | `--ink` | Texto principal y fondo de los botones |
   | `--fur` | Texto secundario |
   | `--line` | Separadores |
   | `--edge` | Borde de los campos, con 3:1 sobre `--ground` y `--sheet` |
   | `--crumb` | Migas del calendario; lleva encima un número oscuro fijo, así que debe ser un color claro |
   | `--tail` | Avisos, errores y foco |

   Si es oscuro, añade `--tiles: var(--night-tiles)` para el mapa, y cambia `schemeOf` en `src/lib/themes.ts`. Pon también el tema en `src/error.html`.

   Usa colores `#rrggbb` de seis cifras: el test los lee así.
3. **Dibujo de fondo (opcional):** `--pattern` admite un SVG en `url("data:…")`. Hay texto directamente encima, así que sus colores deben quedarse muy cerca de `--ground`.
4. **Contraste:** `npx vitest run tests/temas.test.ts` exige 4,5:1 en los textos y 3:1 en los bordes de los campos, en todos los temas. Si falla, cambia el color, no el umbral.
5. **Míralo** en el navegador, en móvil y escritorio: diario con notas, `/galeria`, `/acerca` y `/entrar`.
6. Actualiza la lista de la sección «Temas» del README.

Para quitar un tema, bórralo de los mismos sitios. Quien lo tuviera elegido pasa a «Según el dispositivo».
