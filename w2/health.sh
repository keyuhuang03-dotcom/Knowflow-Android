#!/bin/sh
set -eu
exec curl --noproxy '*' --fail --silent --show-error "http://127.0.0.1:${W2_PORT:-18765}/healthz"
