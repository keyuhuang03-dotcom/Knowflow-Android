#!/bin/sh
set -eu
cd "$(dirname "$0")"
exec python3 mock.py --port "${W2_PORT:-18765}" "$@"
