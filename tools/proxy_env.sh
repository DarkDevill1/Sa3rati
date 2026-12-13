# Source this to give Java/Gradle the egress proxy from the environment.
# Proxy credentials rotate per session, so refresh gradle.properties every time.
# Credentials stay in env vars / gradle-home only — never committed, never printed.
eval "$(python3 - <<'PY'
import os, urllib.parse
u = urllib.parse.urlparse(os.environ.get("https_proxy") or os.environ.get("HTTPS_PROXY") or "")
if u.hostname:
    print(f"export PROXY_HOST={u.hostname}")
    print(f"export PROXY_PORT={u.port or 3128}")
    print(f"export PROXY_USER={urllib.parse.unquote(u.username or '')}")
    print(f"export PROXY_PASS={urllib.parse.unquote(u.password or '')}")
PY
)"
if [ -n "${PROXY_HOST:-}" ] && [ -n "${GRADLE_USER_HOME:-}" ]; then
  mkdir -p "$GRADLE_USER_HOME"
  PROPS="$GRADLE_USER_HOME/gradle.properties"
  touch "$PROPS"
  # strip old proxy lines, keep everything else (jvmargs etc.)
  grep -vE '^systemProp\.(http|https)\.proxy' "$PROPS" > "$PROPS.tmp" || true
  mv "$PROPS.tmp" "$PROPS"
  cat >> "$PROPS" <<EOF
systemProp.http.proxyHost=$PROXY_HOST
systemProp.http.proxyPort=$PROXY_PORT
systemProp.http.proxyUser=$PROXY_USER
systemProp.http.proxyPassword=$PROXY_PASS
systemProp.https.proxyHost=$PROXY_HOST
systemProp.https.proxyPort=$PROXY_PORT
systemProp.https.proxyUser=$PROXY_USER
systemProp.https.proxyPassword=$PROXY_PASS
EOF
  chmod 600 "$PROPS"
fi
