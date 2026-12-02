#!/usr/bin/env bash
# Despliega la rama main en la EC2. Uso (como el usuario ubuntu):
#   /srv/veralab/app/deploy/deploy.sh
# Requisitos: instalación inicial hecha (docs/despliegue-aws.md) y backend/.env completo.
set -euo pipefail

APP=/srv/veralab/app
WWW=/srv/veralab/www
cd "$APP"

paso() { printf '\n== %s ==\n' "$1"; }

paso 'Código: main del repositorio'
git fetch --quiet origin main
git checkout --quiet main
# Solo avanza; si en el servidor hubiera cambios locales, se detiene en vez de borrarlos.
git merge --ff-only origin/main
git log --oneline -1

paso 'Backend: dependencias'
cd "$APP/backend"
npm ci --omit=dev --no-audit --no-fund   # postinstall genera el cliente de Prisma

paso 'Base de datos: migraciones'
# Las migraciones usan un usuario con permisos de esquema; la app, uno que solo lee y escribe datos.
MIGRACIONES_URL=$(grep -E '^MIGRACIONES_DATABASE_URL=' .env | cut -d= -f2- || true)
if [ -z "$MIGRACIONES_URL" ]; then
  echo 'Falta MIGRACIONES_DATABASE_URL en backend/.env' >&2
  exit 1
fi
DATABASE_URL="$MIGRACIONES_URL" npx prisma migrate deploy

paso 'Frontend: compilación'
cd "$APP/frontend"
npm ci --no-audit --no-fund
npm run build
rsync -a --delete dist/ "$WWW/"

paso 'API: reinicio sin cortar el servicio'
cd "$APP"
pm2 startOrReload deploy/ecosystem.config.cjs --update-env
pm2 save

paso 'Verificación'
for intento in 1 2 3 4 5 6 7 8 9 10; do
  if curl -fsS http://127.0.0.1:3000/api/salud >/dev/null; then
    echo "Desplegado: $(git log --oneline -1)"
    exit 0
  fi
  sleep 2
done
echo 'La API no respondió; revisa: pm2 logs veralab-api --lines 50' >&2
exit 1
