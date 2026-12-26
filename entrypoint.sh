#!/bin/sh
set -eu

echo "Substituting environment variables in index.html..."

CSP_FRAME_SOURCES="${CSP_FRAME_SOURCES}"
if ! printf '%s' "$CSP_FRAME_SOURCES" | grep -Eq '^https://[A-Za-z0-9._:-]+( https://[A-Za-z0-9._:-]+)*$'; then
  echo "Invalid CSP_FRAME_SOURCES. Use space-separated HTTPS origins without paths." >&2
  exit 1
fi
sed -i "s|PLACEHOLDER_CSP_FRAME_SOURCES|${CSP_FRAME_SOURCES}|g" /etc/nginx/conf.d/default.conf

# The page only talks to the API and (optionally) OpenObserve; logins with Authentik
# are full-page redirects and the backend exchanges the tokens.
origin_of() {
  printf '%s' "$1" | sed -E 's#^(https?://[^/]+).*$#\1#'
}
CSP_CONNECT_SOURCES="$(origin_of "${VITE_API_URL:-}")"
if [ "${VITE_OPENOBSERVE_ENABLED:-true}" != "false" ] && [ -n "${VITE_OPENOBSERVE_SITE:-}" ]; then
  OO_HOST="$(printf '%s' "${VITE_OPENOBSERVE_SITE}" | sed -E 's#^https?://##')"
  # The page never sends plain HTTP from https:// (mixed content), so HTTPS is always allowed.
  # INSECURE_HTTP=true additionally allows http:// for a page served over HTTP (local setups).
  CSP_CONNECT_SOURCES="${CSP_CONNECT_SOURCES} $(origin_of "https://${OO_HOST}")"
  if [ "${VITE_OPENOBSERVE_INSECURE_HTTP:-false}" = "true" ]; then
    echo "Warning: VITE_OPENOBSERVE_INSECURE_HTTP=true. Pages served over HTTPS still use https://${OO_HOST}." >&2
    CSP_CONNECT_SOURCES="${CSP_CONNECT_SOURCES} $(origin_of "http://${OO_HOST}")"
  fi
fi
CSP_CONNECT_SOURCES="$(printf '%s' "$CSP_CONNECT_SOURCES" | sed -E 's/^ +| +$//g')"

# Images come from the site itself and from the API (profile photos, forum uploads) only;
# posts cannot embed images from other hosts.
CSP_IMG_SOURCES="$(origin_of "${VITE_API_URL:-}")"
if ! printf '%s' "$CSP_IMG_SOURCES" | grep -Eq '^https?://[A-Za-z0-9._:-]+$'; then
  echo "Invalid CSP image source '${CSP_IMG_SOURCES}'. Check VITE_API_URL." >&2
  exit 1
fi
sed -i "s|PLACEHOLDER_CSP_IMG_SOURCES|${CSP_IMG_SOURCES}|g" /etc/nginx/conf.d/default.conf
if ! printf '%s' "$CSP_CONNECT_SOURCES" | grep -Eq '^(https?://[A-Za-z0-9._:-]+)( https?://[A-Za-z0-9._:-]+)*$'; then
  echo "Invalid CSP connect sources '${CSP_CONNECT_SOURCES}'. Check VITE_API_URL and VITE_OPENOBSERVE_SITE." >&2
  exit 1
fi
sed -i "s|PLACEHOLDER_CSP_CONNECT_SOURCES|${CSP_CONNECT_SOURCES}|g" /etc/nginx/conf.d/default.conf

# The settings live in the meta tag of index.html (src/helper/config.ts), never in /assets: browsers keep
# those files for good and would miss a changed setting. The page is rewritten in place: the user of this
# image may change the file but not create one next to it, as sed -i does.
page="$(cat /usr/share/nginx/html/index.html)"
for name in \
  VITE_API_URL \
  VITE_OIDC_AUTHORITY \
  VITE_OIDC_CLIENT_ID \
  VITE_OIDC_REDIRECT_URI \
  VITE_IMMICH_PROXY_URL \
  VITE_IMMICH_KIOSK_URL \
  VITE_OPENOBSERVE_SITE \
  VITE_OPENOBSERVE_RUM_KEY \
  VITE_OPENOBSERVE_APP_ID \
  VITE_OPENOBSERVE_ORG \
  VITE_OPENOBSERVE_INSECURE_HTTP \
  VITE_OPENOBSERVE_ENABLED
do
  eval "value=\${$name}"
  # Escaped twice: for the HTML attribute, then for the replacement side of sed.
  value="$(printf '%s' "$value" | sed -e 's/&/\&amp;/g' -e 's/"/\&quot;/g' -e 's/</\&lt;/g' | sed -e 's/[\\&|]/\\&/g')"
  page="$(printf '%s\n' "$page" | sed "s|PLACEHOLDER_${name}\"|${value}\"|g")"
done
printf '%s\n' "$page" > /usr/share/nginx/html/index.html

# Compress the static files once.
for file in /usr/share/nginx/html/assets/*.js /usr/share/nginx/html/assets/*.css; do
  if [ -f "$file" ]; then
    gzip -6 -c < "$file" > "$file.gz"
    touch -r "$file" "$file.gz"
  fi
done

echo "Starting nginx..."
exec "$@"
