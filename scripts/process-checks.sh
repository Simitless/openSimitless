#!/usr/bin/env bash
#
# The four `process` checks of .github/workflows/process.yml, run here.
#
#   scripts/process-checks.sh "fix(web): the pull request's title" [base] [body-file]
#
# `base` defaults to origin/main. `body-file` is the pull request's
# description, and is only read if the change is over the size limit.
#
# Why this exists: the org ran out of Actions credit on 2026-11-19, and a pull
# request still has to pass these before it is made ready. They were never part
# of the local gate, because CI ran them — which is how the gate came to have
# no secret scan in it the day CI stopped.
#
# It runs what the workflow runs rather than a copy of it. The gitleaks version
# is read from the workflow, and the size count is the workflow's own Python,
# lifted out of the file. A change to the rules there is a change here.

set -uo pipefail

cd "$(git rev-parse --show-toplevel)"

title="${1:-}"
base="${2:-origin/main}"
body_file="${3:-}"
workflow=".github/workflows/process.yml"

if [ -z "$title" ]; then
  echo "usage: scripts/process-checks.sh \"<pull request title>\" [base] [body-file]" >&2
  exit 2
fi

base_sha="$(git rev-parse "$base")" || exit 2
head_sha="$(git rev-parse HEAD)"
failed=0

report() {
  if [ "$2" -eq 0 ]; then
    echo "  passed  process / $1"
  else
    echo "  FAILED  process / $1"
    failed=1
  fi
}

echo "process checks, $base ($(git rev-parse --short "$base_sha")) to HEAD ($(git rev-parse --short "$head_sha"))"

# title — the repository's commitlint and its rules, which are the workflow's.
printf '%s\n' "$title" | npx --no -- commitlint >/tmp/process-title.$$ 2>&1
status=$?
[ "$status" -ne 0 ] && cat /tmp/process-title.$$
rm -f /tmp/process-title.$$
report title "$status"

# commits
npx --no -- commitlint --from "$base_sha" --to "$head_sha" >/tmp/process-commits.$$ 2>&1
status=$?
[ "$status" -ne 0 ] && cat /tmp/process-commits.$$
rm -f /tmp/process-commits.$$
report commits "$status"

# secrets — the workflow's gitleaks, at the workflow's version.
version="$(sed -n 's/^ *GITLEAKS_VERSION: *//p' "$workflow" | head -1)"
gitleaks_bin="$(command -v gitleaks || true)"
if [ -n "$gitleaks_bin" ] && ! "$gitleaks_bin" version 2>/dev/null | grep -q "$version"; then
  gitleaks_bin=""
fi
if [ -z "$gitleaks_bin" ]; then
  cache="${XDG_CACHE_HOME:-$HOME/.cache}/simitless/gitleaks-$version"
  gitleaks_bin="$cache/gitleaks"
  if [ ! -x "$gitleaks_bin" ]; then
    if [ "$(uname -s)-$(uname -m)" != "Linux-x86_64" ]; then
      echo "  gitleaks $version is not on the PATH, and this script only fetches it for Linux x86_64." >&2
      gitleaks_bin=""
    else
      mkdir -p "$cache"
      curl -sSfL "https://github.com/gitleaks/gitleaks/releases/download/v${version}/gitleaks_${version}_linux_x64.tar.gz" |
        tar -xz -C "$cache" gitleaks || gitleaks_bin=""
    fi
  fi
fi
if [ -z "$gitleaks_bin" ] || [ ! -x "$gitleaks_bin" ]; then
  echo "  could not run gitleaks $version" >&2
  report secrets 1
else
  "$gitleaks_bin" git --redact --verbose --no-banner --log-opts="$base_sha..$head_sha" . >/tmp/process-secrets.$$ 2>&1
  status=$?
  [ "$status" -ne 0 ] && cat /tmp/process-secrets.$$
  rm -f /tmp/process-secrets.$$
  report secrets "$status"
fi

# size — the Python in the workflow's `size` job, taken from the file.
size_script="$(awk '
  /python3 - <<.EOF.$/ { inside = 1; next }
  inside && /^ *EOF$/ { inside = 0 }
  inside { sub(/^          /, ""); print }
' "$workflow")"
if [ -z "$size_script" ]; then
  echo "  could not find the size count in $workflow" >&2
  report size 1
else
  body=""
  [ -n "$body_file" ] && body="$(cat "$body_file")"
  BASE_SHA="$base_sha" HEAD_SHA="$head_sha" PR_BODY="$body" python3 -c "$size_script" | sed 's/^/  /'
  report size "${PIPESTATUS[0]}"
fi

exit "$failed"
