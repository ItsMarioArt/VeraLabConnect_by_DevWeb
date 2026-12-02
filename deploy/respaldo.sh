#!/usr/bin/env bash
# Respaldo de la base a S3 (carpeta respaldos/ del bucket; la regla de ciclo de vida borra los
# de más de 30 días). Lo corre cron cada noche: ver docs/despliegue-aws.md, paso 9.
# Usa el usuario de MySQL de solo lectura definido en /srv/veralab/respaldo.cnf.
set -euo pipefail

BUCKET=$(grep -E '^S3_BUCKET=' /srv/veralab/app/backend/.env | cut -d= -f2-)
FECHA=$(date -u +%Y-%m-%dT%H%MZ)
ARCHIVO=$(mktemp --suffix=.sql.gz)
trap 'rm -f "$ARCHIVO"' EXIT

mysqldump --defaults-extra-file=/srv/veralab/respaldo.cnf \
  --single-transaction --no-tablespaces --routines --triggers --set-gtid-purged=OFF \
  veralab | gzip -9 > "$ARCHIVO"

aws s3 cp "$ARCHIVO" "s3://$BUCKET/respaldos/veralab-$FECHA.sql.gz" --only-show-errors
echo "Respaldo veralab-$FECHA.sql.gz subido a s3://$BUCKET/respaldos/"
