# Despliegue en AWS

Guía para dejar VeraLab Connect en una EC2, de cero a funcionando. Se sigue en orden; cada
paso dice dónde se hace: en la **consola de AWS** (navegador) o en el **servidor** (por SSH).

Lo que vas a crear:

```
Navegador ──HTTPS (IP pública)──> Nginx ──/api──> API Node (PM2) ──> MySQL (127.0.0.1)
    │                               └── sirve la interfaz (/srv/veralab/www)
    └──── subida y descarga directas con URL firmada ────> S3 privado (pedidos/, respaldos/)
```

Archivos de este repositorio que se usan: `deploy/deploy.sh`, `deploy/respaldo.sh`,
`deploy/ecosystem.config.cjs`, `deploy/nginx/*` y `deploy/aws/*`.

**Costo aproximado:** una t3.small con 20 GB de disco, su IP pública y S3 rondan los 20 USD
al mes con precios bajo demanda; los créditos de la capa gratuita de AWS lo cubren durante el
proyecto. Apaga la instancia si no la usarán por varios días (la IP elástica se conserva).

**Antes de empezar:** el script de despliegue publica la rama `main`. Lleva primero el código a
`main` por pull request (feature → `develop` → `main`), como indica CLAUDE.md.

Valores que vas a ir anotando y que esta guía escribe en MAYÚSCULAS:

| Valor | Ejemplo | Dónde sale |
|---|---|---|
| `IP_PUBLICA` | `3.85.120.44` | Paso 1 (IP elástica) |
| `REGION` | `us-east-1` | La región elegida en la consola |
| `NOMBRE_BUCKET` | `veralab-connect-archivos-7k2p` | Paso 3 (debe ser único en todo AWS) |
| Contraseñas de MySQL | — | Paso 5, con `openssl rand -hex 24` |

## 1. Instancia EC2 e IP elástica (consola)

1. **EC2 → Lanzar instancia**:
   - Nombre: `veralab-connect`.
   - Imagen: **Ubuntu Server 24.04 LTS** (x86_64).
   - Tipo: **t3.small**.
   - Par de claves: crea uno nuevo (`veralab.pem`) y guárdalo; sin él no podrás entrar.
   - Red → Grupo de seguridad nuevo `veralab-web` con tres reglas de entrada:
     - SSH (22) **solo desde Mi IP**.
     - HTTP (80) desde cualquier lugar: Let's Encrypt valida por aquí.
     - HTTPS (443) desde cualquier lugar.
   - Almacenamiento: 20 GB, gp3.
2. **EC2 → Direcciones IP elásticas → Asignar** y luego **Asociar** a la instancia. Esa es tu
   `IP_PUBLICA` definitiva: la de la instancia cambia si la apagas; la elástica no.

## 2. Rol de IAM para la EC2 (consola)

La API y los respaldos usan S3 con un rol, sin llaves guardadas en el servidor.

1. **IAM → Políticas → Crear política → JSON**: pega `deploy/aws/politica-ec2.json`
   cambiando `NOMBRE_BUCKET` (tres veces). Nombre: `veralab-s3`.
   - Permite leer, escribir y borrar en `pedidos/`, subir a `respaldos/` y listar el bucket
     (sin listar, S3 responde 403 en lugar de 404 cuando un archivo aún no llega, y la
     confirmación de subidas falla).
2. **IAM → Roles → Crear rol** → Servicio de AWS → **EC2** → agrega `veralab-s3`.
   Nombre: `veralab-ec2`.
3. **EC2 → tu instancia → Acciones → Seguridad → Modificar rol de IAM** → `veralab-ec2`.

## 3. Bucket de S3 (consola)

1. **S3 → Crear bucket**: nombre `NOMBRE_BUCKET`, en la misma `REGION` que la EC2.
   - Deja activado **Bloquear todo el acceso público** (los archivos solo se ven con URL firmada).
   - Cifrado predeterminado: SSE-S3.
2. Bucket → **Permisos → CORS** → pega `deploy/aws/cors.json` cambiando `IP_PUBLICA`.
   Así el navegador puede subir y descargar directo desde `https://IP_PUBLICA`.
3. Bucket → **Administración → Crear regla de ciclo de vida**, dos reglas, iguales a
   `deploy/aws/ciclo-de-vida.json`:
   - `respaldos-30-dias`: prefijo `respaldos/`, vencer objetos a los 30 días.
   - `subidas-incompletas`: todo el bucket, eliminar cargas multiparte incompletas a 1 día.

## 4. Preparar el servidor (SSH)

Entra desde tu equipo (en Windows, PowerShell):

```powershell
ssh -i .\veralab.pem ubuntu@IP_PUBLICA
```

En el servidor:

```bash
sudo apt update && sudo apt -y upgrade
sudo timedatectl set-timezone America/Mexico_City   # para que cron y los logs usen hora local

# 2 GB de swap: npm y la compilación del frontend lo agradecen en 2 GB de RAM
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# Node.js 24 LTS, Git, Nginx, MySQL 8 y rsync
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt -y install nodejs git nginx mysql-server rsync
sudo npm install -g pm2

# AWS CLI (para los respaldos) y Certbot 5.3 o posterior (certificado para IP)
sudo snap install aws-cli --classic
sudo snap install --classic certbot && sudo ln -sf /snap/bin/certbot /usr/bin/certbot

node --version     # v24.x
certbot --version  # 5.3 o mayor
aws sts get-caller-identity   # debe mostrar el rol veralab-ec2
```

## 5. MySQL (SSH)

MySQL ya escucha solo en `127.0.0.1` (así viene en Ubuntu). Genera tres contraseñas con
`openssl rand -hex 24` y crea la base con tres usuarios: la app (solo datos), las migraciones
(esquema) y los respaldos (solo lectura).

```bash
sudo mysql
```

```sql
CREATE DATABASE veralab CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

CREATE USER 'veralab_app'@'127.0.0.1' IDENTIFIED BY 'CONTRASEÑA_APP';
GRANT SELECT, INSERT, UPDATE, DELETE ON veralab.* TO 'veralab_app'@'127.0.0.1';

CREATE USER 'veralab_migraciones'@'127.0.0.1' IDENTIFIED BY 'CONTRASEÑA_MIGRACIONES';
GRANT ALL PRIVILEGES ON veralab.* TO 'veralab_migraciones'@'127.0.0.1';

CREATE USER 'veralab_respaldo'@'127.0.0.1' IDENTIFIED BY 'CONTRASEÑA_RESPALDO';
GRANT SELECT, SHOW VIEW, TRIGGER, LOCK TABLES ON veralab.* TO 'veralab_respaldo'@'127.0.0.1';
EXIT;
```

## 6. Código y configuración (SSH)

```bash
sudo mkdir -p /srv/veralab/www && sudo chown -R ubuntu:ubuntu /srv/veralab
git clone https://github.com/ItsMarioArt/VeraLabConnect_by_DevWeb.git /srv/veralab/app
```

Si el repositorio es privado, crea antes una *deploy key* de solo lectura: `ssh-keygen -t
ed25519` en el servidor, pega `~/.ssh/id_ed25519.pub` en GitHub → Settings → Deploy keys, y
clona con `git@github.com:ItsMarioArt/VeraLabConnect_by_DevWeb.git`.

Crea `/srv/veralab/app/backend/.env` (con `nano`) y llénalo:

```ini
NODE_ENV=production
HOST=127.0.0.1
PORT=3000
APP_ORIGIN=https://IP_PUBLICA
LOG_LEVEL=info
TRUST_PROXY=1
DATABASE_URL=mysql://veralab_app:CONTRASEÑA_APP@127.0.0.1:3306/veralab
MIGRACIONES_DATABASE_URL=mysql://veralab_migraciones:CONTRASEÑA_MIGRACIONES@127.0.0.1:3306/veralab
DB_POOL_SIZE=5
AWS_REGION=REGION
S3_BUCKET=NOMBRE_BUCKET
SEED_ADMIN_EMAIL=correo.del.primer.admin@ejemplo.mx
```

- Sin `AWS_ACCESS_KEY_ID` ni `AWS_SECRET_ACCESS_KEY`: las credenciales salen del rol.
- Sin `AWS_ENDPOINT_URL_S3`: es solo para el S3 local; la API no arranca en producción si
  está definida.

Y el archivo del usuario de respaldos, `/srv/veralab/respaldo.cnf`:

```ini
[client]
user=veralab_respaldo
password=CONTRASEÑA_RESPALDO
host=127.0.0.1
```

```bash
chmod 600 /srv/veralab/app/backend/.env /srv/veralab/respaldo.cnf
```

## 7. Nginx y certificado HTTPS para la IP (SSH)

Let's Encrypt emite certificados para direcciones IP solo con el perfil `shortlived`: duran
unos **6 días** y Certbot los renueva solo, dos veces al día. Primero se pide el certificado
con una configuración mínima, y después se instala la definitiva.

```bash
cd /srv/veralab/app
IP=IP_PUBLICA; BUCKET=NOMBRE_BUCKET; REGION=REGION

# 7.1 Configuración temporal y certificado
sudo mkdir -p /var/www/certbot
sudo cp deploy/nginx/veralab-inicial.conf /etc/nginx/sites-available/veralab
sudo ln -sf /etc/nginx/sites-available/veralab /etc/nginx/sites-enabled/veralab
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx

sudo certbot certonly --dry-run --webroot -w /var/www/certbot \
  --preferred-profile shortlived --ip-address "$IP" --register-unsafely-without-email --agree-tos
# Si la prueba dice "The dry run was successful", pide el real:
sudo certbot certonly --webroot -w /var/www/certbot \
  --preferred-profile shortlived --ip-address "$IP" --register-unsafely-without-email --agree-tos \
  --deploy-hook "systemctl reload nginx"

# 7.2 Configuración definitiva: HTTPS, interfaz, /api y cabeceras de seguridad
sed "s/IP_PUBLICA/$IP/g" deploy/nginx/veralab.conf | sudo tee /etc/nginx/sites-available/veralab >/dev/null
sed "s#S3_ORIGEN#https://$BUCKET.s3.$REGION.amazonaws.com https://$BUCKET.s3.amazonaws.com#" \
  deploy/nginx/cabeceras.conf | sudo tee /etc/nginx/snippets/veralab-cabeceras.conf >/dev/null
sudo nginx -t && sudo systemctl reload nginx

sudo certbot renew --dry-run   # comprueba que la renovación automática funcionará
```

La CSP de `cabeceras.conf` (qué puede cargar y a dónde puede conectarse la página) ya se probó
en local con el build de producción: `npm run test:e2e:produccion` en `frontend`.

## 8. Primer despliegue (SSH)

```bash
cd /srv/veralab/app
./deploy/deploy.sh

# Primer ADMIN: imprime UNA SOLA VEZ su contraseña temporal; guárdala.
cd backend && npm run db:seed

# Que PM2 arranque la API al reiniciar el servidor (copia y ejecuta el comando que imprime)
pm2 startup systemd -u ubuntu --hp /home/ubuntu
pm2 save
pm2 install pm2-logrotate   # rota los logs para que no llenen el disco
```

`deploy.sh` hace, en orden: trae `main` (solo si avanza sin conflictos), instala dependencias
del backend, aplica migraciones con el usuario de migraciones, compila el frontend y lo copia a
`/srv/veralab/www`, recarga la API con PM2 sin cortar el servicio y verifica `/api/salud`.

## 9. Tareas nocturnas (SSH)

```bash
crontab -e
```

Agrega al final:

```cron
# VeraLab Connect: respaldo de MySQL a S3 y limpieza de sesiones y subidas abandonadas
30 2 * * * /srv/veralab/app/deploy/respaldo.sh >> /srv/veralab/respaldo.log 2>&1
0 3 * * * cd /srv/veralab/app/backend && /usr/bin/node scripts/limpieza.js >> /srv/veralab/limpieza.log 2>&1
```

Pruébalas una vez a mano:

```bash
/srv/veralab/app/deploy/respaldo.sh
cd /srv/veralab/app/backend && node scripts/limpieza.js
```

**Restaurar un respaldo** (sobrescribe la base; detén antes la API con `pm2 stop veralab-api`):

```bash
aws s3 ls s3://NOMBRE_BUCKET/respaldos/
aws s3 cp s3://NOMBRE_BUCKET/respaldos/veralab-AAAA-MM-DDTHHMMZ.sql.gz - | gunzip \
  | mysql -h 127.0.0.1 -u veralab_migraciones -p veralab
pm2 start veralab-api
```

## 10. Verificación final

Con el ADMIN recién creado, en `https://IP_PUBLICA`:

- [ ] El navegador muestra el candado (certificado válido) y la pantalla de acceso.
- [ ] Entra, crea su contraseña y da de alta un consultorio y un usuario.
- [ ] Con el usuario del consultorio, envía un pedido **con una foto** y descárgala. Esto
      prueba de una vez el rol de IAM, el CORS del bucket y la CSP.
- [ ] Como ADMIN: precio, costo, avance hasta Entregado; aparece en Movimientos y en el Resumen.
- [ ] `pm2 status` muestra `veralab-api` en `online`; `sudo certbot certificates` muestra el
      certificado de la IP.
- [ ] Al día siguiente existe un archivo en `s3://NOMBRE_BUCKET/respaldos/`.

## 11. Despliegues siguientes

Cuando `main` tenga cambios nuevos (PR de `develop` a `main` al cierre del sprint):

```bash
ssh -i .\veralab.pem ubuntu@IP_PUBLICA
/srv/veralab/app/deploy/deploy.sh
```

## 12. Si algo falla

| Síntoma | Causa probable | Qué revisar |
|---|---|---|
| `502 Bad Gateway` | La API no está corriendo | `pm2 status`, `pm2 logs veralab-api --lines 50` |
| La API no arranca: «Configuración inválida» | Falta o sobra una variable en `.env` | El mensaje dice cuál |
| Entra y lo regresa al acceso, o «Origen no permitido» | `APP_ORIGIN` no es exactamente `https://IP_PUBLICA` | `.env` y luego `pm2 restart veralab-api` |
| La subida falla con error de CORS en la consola del navegador | CORS del bucket sin la IP correcta | Paso 3.2 |
| «El almacenamiento rechazó el archivo» o 403 de S3 | Rol de IAM sin asignar o política con otro bucket | Paso 2; `aws sts get-caller-identity` |
| «Refused to connect» por CSP en la consola | `S3_ORIGEN` mal reemplazado | `/etc/nginx/snippets/veralab-cabeceras.conf` |
| Certificado vencido | La renovación no corrió | `sudo certbot renew`, `systemctl list-timers \| grep certbot`, puerto 80 abierto |
| `deploy.sh` se detiene en «git merge --ff-only» | Alguien editó archivos en el servidor | `git status` en `/srv/veralab/app`; descarta esos cambios a propósito |
