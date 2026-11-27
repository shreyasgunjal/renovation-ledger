#!/bin/sh
set -eu

upload_dir="${UPLOAD_DIR:-uploads}"
mkdir -p "$upload_dir"
chown app:app "$upload_dir"

exec runuser --user app -- "$@"
