#!/usr/bin/env bash
# Drives the viewport-audit sweep with agent-browser. browsers.md has the usage.
set -euo pipefail

export AGENT_BROWSER_SESSION="${AGENT_BROWSER_SESSION:-viewport-audit}"
HERE="$(cd "$(dirname "$0")" && pwd)"

# The init script only registers when the session launches, so every open asks for it.
go() { agent-browser --init-script "$HERE/audit.js" open "$1" >/dev/null; }
js() { agent-browser eval "$1"; }
words() { js "$1" | tr -d '"'; }

usage() {
  cat >&2 <<'USAGE'
sweep.sh before|after <base-url> <dir> <route>...
sweep.sh shot <base-url> <route> <width>x<height> red|green <file.png> '<marks as JSON>'
sweep.sh cards <report-dir>
USAGE
  exit 2
}

case "${1:-}" in
  before | after)
    [ $# -ge 4 ] || usage
    run=$1 base=$2 dir=$3
    shift 3
    mkdir -p "$dir/$run"
    go "$base$1"
    if [ "$run" = after ]; then js "__viewportAudit.reset('after')" >/dev/null; fi
    viewports=$(words "__viewportAudit.breakpoints().viewports.map((v) => v.join('x')).join(' ')")
    for route in "$@"; do
      name="route$(printf %s "$route" | tr -c 'a-zA-Z0-9' '-')"
      for vp in $viewports; do
        agent-browser set viewport "${vp%x*}" "${vp#*x}" 1 >/dev/null
        go "$base$route"
        js "__viewportAudit.settle().then(() => __viewportAudit.probe({ run: '$run' }).line)"
        for y in $(words "__viewportAudit.screens().join(' ')"); do
          js "__viewportAudit.scroll($y)" >/dev/null
          agent-browser screenshot "$dir/$run/$name-$vp-$y.png" >/dev/null
        done
      done
    done
    js "__viewportAudit.digest('$run')"
    if [ "$run" = after ]; then js "__viewportAudit.compare()"; fi
    ;;
  shot)
    [ $# -eq 7 ] || usage
    base=$2 route=$3 vp=$4 color=$5 file=$6 marks=$7
    agent-browser set viewport "${vp%x*}" "${vp#*x}" 2 >/dev/null
    go "$base$route"
    js "__viewportAudit.settle().then(() => __viewportAudit.mark($marks, { color: '$color' }))"
    agent-browser screenshot "$file" >/dev/null
    ;;
  cards)
    [ $# -eq 2 ] || usage
    out=$2
    # A session that is already running was launched without access to file URLs.
    agent-browser close >/dev/null 2>&1 || true
    agent-browser --allow-file-access open "file://$out/index.html" >/dev/null
    agent-browser set viewport 1440 900 2 >/dev/null
    agent-browser open "file://$out/index.html" >/dev/null
    for card in $(words "[...document.querySelectorAll('article')].map((a) => a.id + '=' + a.dataset.card).join(' ')"); do
      agent-browser screenshot "#${card%%=*}" "$out/${card#*=}" >/dev/null
    done
    ;;
  *) usage ;;
esac
