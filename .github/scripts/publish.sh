#!/usr/bin/env bash
# Borrador de la release → imagen en GHCR → release pública (que crea el tag).
# Se puede repetir para el mismo commit y nunca sobrescribe una versión.
# Necesita GH_TOKEN, GH_REPO, SHA, VERSION, IMAGE (destino) y LOCAL_IMAGE (ya probada).
set -euo pipefail
tag="v$VERSION"

fail() {
  echo "::error::$1"
  exit 1
}

# Se mira otra vez justo antes de escribir: puede ser una repetición de hace días.
tags=$(gh api --paginate "repos/$GH_REPO/git/matching-refs/tags/v" --jq '.[].ref | ltrimstr("refs/tags/")')
newest=$({ grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' <<< "$tags" || true; } | sort -V | tail -n 1)
if [[ -n "$newest" && "$(printf '%s\n' "$newest" "$tag" | sort -V | tail -n 1)" == "$newest" ]]; then
  fail "Ya existe $newest. No se publicará $tag."
fi

releases=$(gh api --paginate "repos/$GH_REPO/releases?per_page=100" \
  --jq '.[] | [.tag_name, .draft, .target_commitish] | @tsv')
found=$(awk -F '\t' -v tag="$tag" '$1 == tag { print $2, $3 }' <<< "$releases")
case "$found" in
  '') gh release create "$tag" --draft --target "$SHA" --title "$tag" --generate-notes ;;
  "true $SHA") echo "Se reanuda el borrador de $tag." ;;
  *) fail "$tag ya está publicada o su borrador es de otro commit." ;;
esac

if output=$(docker pull "$IMAGE:$VERSION" 2>&1); then
  revision=$(docker image inspect -f '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$IMAGE:$VERSION")
  [[ "$revision" == "$SHA" ]] || fail "$IMAGE:$VERSION ya existe y es de otro commit."
  echo "$IMAGE:$VERSION ya estaba subida. Se aprovecha."
elif grep -Eiq 'manifest unknown|name unknown|not found|denied' <<< "$output"; then
  docker tag "$LOCAL_IMAGE" "$IMAGE:$VERSION"
  docker push "$IMAGE:$VERSION"
else
  fail "No se ha podido comprobar si $IMAGE:$VERSION existe: $output"
fi

for alias in "${VERSION%.*}" latest; do
  docker tag "$IMAGE:$VERSION" "$IMAGE:$alias"
  docker push "$IMAGE:$alias"
done

gh release edit "$tag" --draft=false --latest
{
  echo "## Publicada $tag"
  echo "- Imagen: \`$IMAGE\` con las etiquetas \`$VERSION\`, \`${VERSION%.*}\` y \`latest\`"
  echo "- Notas: https://github.com/$GH_REPO/releases/tag/$tag"
} >> "$GITHUB_STEP_SUMMARY"
