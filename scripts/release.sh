#!/usr/bin/env bash
# B151 — cut a release: a version that moves, a tag, and the notes.
#
#   scripts/release.sh prepare 0.2.0      bump every package to 0.2.0 on a
#                                          release branch, for a pull request
#   scripts/release.sh tag 0.2.0           tag main once that has merged
#   scripts/release.sh tag 0.2.0 --security   ...and mark it a security release
#
# Two steps because main takes changes only through pull requests: the bump
# is reviewed like any other change, and the tag names the commit that
# actually merged rather than one on a branch. Pushing the tag starts
# .github/workflows/release.yml, which checks the tag against the version and
# publishes the GitHub release that simitless.org/latest.json reads.
#
# Every package moves together, as docs/PUBLISHING.md §Versioning says they
# do: the server reports apps/server's version, and a release in which the
# packages disagreed about what they are would only make that harder to read.
set -euo pipefail

usage() {
  sed -n '4,7p' "$0" | sed 's/^# \{0,1\}//'
  exit 2
}

[ $# -ge 2 ] || usage
command=$1
version=${2#v}
security=no
[ "${3:-}" = "--security" ] && security=yes

if ! printf '%s' "$version" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$'; then
  echo "not a version: $2 (expected 1.2.3 or 1.2.3-rc.1)" >&2
  exit 2
fi

root=$(git rev-parse --show-toplevel)
cd "$root"

current() {
  node -p 'require("./apps/server/package.json").version'
}

case "$command" in
  prepare)
    if [ -n "$(git status --porcelain)" ]; then
      echo "the working tree has changes; commit or stash them first" >&2
      exit 1
    fi
    from=$(current)
    if [ "$from" = "$version" ]; then
      echo "already at $version — nothing to prepare; tag it once it is on main" >&2
      exit 1
    fi
    git fetch --quiet origin main
    git switch --quiet -c "chore/release-$version" origin/main
    # Every package.json the workspace owns, and nothing under legacy/ or
    # node_modules: only the files git tracks.
    git ls-files '*package.json' | grep -v '^legacy/' | while read -r file; do
      sed -i.bak "s/\"version\": \"$from\"/\"version\": \"$version\"/" "$file" && rm -f "$file.bak"
    done
    git commit --quiet -am "chore(release): v$version"
    echo "Bumped $from to $version on chore/release-$version."
    echo "Push it, open the pull request, and after it merges run:"
    echo "  scripts/release.sh tag $version"
    ;;
  tag)
    git fetch --quiet origin main --tags
    git switch --quiet --detach origin/main
    on_main=$(current)
    if [ "$on_main" != "$version" ]; then
      echo "main is at $on_main, not $version — merge the release pull request first" >&2
      exit 1
    fi
    if git rev-parse --quiet --verify "refs/tags/v$version" >/dev/null; then
      echo "v$version is already tagged" >&2
      exit 1
    fi
    message="v$version"
    # The workflow reads this line to title the release, and latest.json
    # reads the title. One marker, written once, in the place a person
    # cutting the release already is.
    [ "$security" = yes ] && message="$message [security]"
    git tag -a "v$version" -m "$message"
    git push origin "v$version"
    echo "Tagged and pushed v$version. The release workflow publishes its notes."
    ;;
  *)
    usage
    ;;
esac
