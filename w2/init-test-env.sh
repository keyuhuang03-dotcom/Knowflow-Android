#!/bin/sh
# Allocate a new isolated directory even if called twice. Never reuse a DB.
set -eu
umask 077
root=$(mktemp -d /tmp/knowflow-w2-test.XXXXXXXX)
mkdir "$root/attachments" "$root/attachments/tmp"
python3 -c 'import sqlite3,sys; c=sqlite3.connect(sys.argv[1]); c.execute("VACUUM"); c.close()' "$root/w2.sqlite"
cat > "$root/test.env" <<EOF
DATABASE_URL=file:$root/w2.sqlite
W2_PRIVATE_ATTACHMENTS=$root/attachments
W2_PRIVATE_TMP=$root/attachments/tmp
W2_WORKER_ENABLED=false
W2_LEGACY_ENABLED=false
EOF
echo "$root/test.env"
