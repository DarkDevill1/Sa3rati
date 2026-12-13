#!/usr/bin/env bash
# Iteratively build; fetch missing Maven artifacts via Python between rounds.
set -u
source "$HOME/workspace/sa3rati-apk/tools/env.sh"
cd "$HOME/workspace/sa3rati-apk/app/android"
TASK="${1:-assembleDebug}"
for round in $(seq 1 25); do
  echo "=== round $round: gradle $TASK ==="
  LD_PRELOAD="$HOME/workspace/sa3rati-apk/tools/loopback_shim.so" gradle "$TASK" --offline --no-daemon --no-watch-fs --max-workers=1 --console=plain > /tmp/build.log 2>&1
  code=$?
  tail -3 /tmp/build.log
  if [ $code -eq 0 ]; then echo "BUILD OK"; exit 0; fi
  MISSING=$(grep -oE "Could not (resolve|find) [a-zA-Z0-9._-]+:[a-zA-Z0-9._-]+:[a-zA-Z0-9._+-]+" /tmp/build.log \
    | sed -E 's/Could not (resolve|find) //; s/\.$//' | sort -u)
  EXACT=$(grep -oE "file:/[^ ]+\.(jar|aar)" /tmp/build.log | sort -u)
  if [ -z "$MISSING" ] && [ -z "$EXACT" ]; then
    echo "No missing artifacts parsed; failure is something else:"
    grep -A10 "What went wrong" /tmp/build.log | head -20
    exit 1
  fi
  echo "fetching: $MISSING"
  env -u LD_PRELOAD python3 "$HOME/workspace/sa3rati-apk/tools/maven_fetch.py" $MISSING 2>&1 | tail -2
  env -u LD_PRELOAD python3 - <<'PYEOF'
import re, importlib.util
spec = importlib.util.spec_from_file_location('mf', '/home/hatch/workspace/sa3rati-apk/tools/maven_fetch.py')
mf = importlib.util.module_from_spec(spec); spec.loader.exec_module(mf)
log = open('/tmp/build.log').read()
for p in sorted(set(re.findall(r'file:(/\S+\.(?:jar|aar))', log))):
    mf.fetch_exact(p)
PYEOF
done
echo "exceeded rounds"
exit 1
