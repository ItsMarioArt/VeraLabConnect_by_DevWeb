<#
.SYNOPSIS
  Instancia local de MySQL 8 solo para desarrollo y pruebas (Windows).

.DESCRIPTION
  Usa los binarios de MySQL ya instalados, pero con su propia carpeta de datos y su
  propio puerto, así que no toca otro servidor MySQL de la máquina. Escucha solo en
  127.0.0.1 y guarda las fechas en UTC.

  Acciones:
    init    Crea la carpeta de datos, arranca la instancia y crea el usuario y las
            bases veralab_dev y veralab_test. Imprime la DATABASE_URL para .env.
    start   Arranca la instancia.
    stop    La detiene.
    status  Dice si está corriendo.

.EXAMPLE
  ./scripts/mysql-dev.ps1 init
#>
param(
  [Parameter(Mandatory = $true)][ValidateSet('init', 'start', 'stop', 'status')][string]$Accion,
  [int]$Puerto = 3308,
  [string]$Bin = 'C:\Program Files\MySQL\MySQL Server 8.0\bin',
  [string]$Base = (Join-Path $env:LOCALAPPDATA 'VeraLabConnect\mysql-dev')
)

$ErrorActionPreference = 'Stop'
$mysqld = Join-Path $Bin 'mysqld.exe'
$mysql = Join-Path $Bin 'mysql.exe'
$datos = Join-Path $Base 'data'
$ini = Join-Path $Base 'my.ini'
$credenciales = Join-Path $Base 'credenciales.txt'
$pid_ = Join-Path $Base 'mysqld.pid'

# Se identifica la instancia por su PID, no por el puerto: otro servidor podría usarlo.
function Test-Corriendo {
  if (-not (Test-Path $pid_)) { return $false }
  $id = (Get-Content $pid_ -Raw).Trim()
  return [bool](Get-Process -Id $id -ErrorAction SilentlyContinue)
}

function Test-PuertoLibre {
  return -not (Get-NetTCPConnection -LocalPort $Puerto -State Listen -ErrorAction SilentlyContinue)
}

# PowerShell 5.1 convierte la salida de error de un ejecutable en excepción.
function Invoke-Nativo([string]$exe, [string[]]$argumentos) {
  $prev = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  & $exe @argumentos 2>&1 | ForEach-Object { "$_" }
  $codigo = $LASTEXITCODE
  $ErrorActionPreference = $prev
  if ($codigo -ne 0) { throw "$exe terminó con código $codigo" }
}

function Start-Instancia {
  if (Test-Corriendo) { Write-Output "Ya corre en 127.0.0.1:$Puerto"; return }
  if (-not (Test-PuertoLibre)) { throw "El puerto $Puerto lo usa otro programa. Usa -Puerto." }
  Start-Process -FilePath $mysqld -ArgumentList "--defaults-file=`"$ini`"" -WindowStyle Hidden
  for ($i = 0; $i -lt 60; $i++) {
    if ((Test-Corriendo) -and (Get-NetTCPConnection -LocalPort $Puerto -State Listen -ErrorAction SilentlyContinue)) {
      Write-Output "MySQL de desarrollo corriendo en 127.0.0.1:$Puerto"; return
    }
    Start-Sleep -Milliseconds 500
  }
  throw "No arrancó. Revisa $Base\error.log"
}

function Invoke-Root([string]$sql) {
  Invoke-Nativo $mysql @('--user=root', '--host=127.0.0.1', "--port=$Puerto", '--protocol=TCP', '-e', $sql)
}

switch ($Accion) {
  'init' {
    if (Test-Path $datos) { throw "Ya existe $datos. Usa 'start'." }
    if (-not (Test-PuertoLibre)) { throw "El puerto $Puerto lo usa otro programa. Usa -Puerto." }
    New-Item -ItemType Directory -Force $Base | Out-Null
    $baseIni = $Base -replace '\\', '/'
    @"
[mysqld]
basedir="$($Bin -replace '\\', '/')/.."
datadir="$baseIni/data"
port=$Puerto
bind-address=127.0.0.1
mysqlx=OFF
character-set-server=utf8mb4
collation-server=utf8mb4_0900_ai_ci
default-time-zone='+00:00'
default-storage-engine=InnoDB
log-error="$baseIni/error.log"
pid-file="$baseIni/mysqld.pid"
"@ | Set-Content -Encoding ascii $ini

    Invoke-Nativo $mysqld @("--defaults-file=$ini", '--initialize-insecure')
    Start-Instancia

    # root queda sin contraseña, pero solo escucha en 127.0.0.1 y solo es para desarrollo.
    $bytes = New-Object byte[] 18
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $clave = ([Convert]::ToBase64String($bytes) -replace '[+/=]', 'x')
    # ALL ON *.* porque prisma migrate dev crea y borra una base temporal (shadow).
    Invoke-Root @"
CREATE DATABASE veralab_dev CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE DATABASE veralab_test CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER 'veralab'@'localhost' IDENTIFIED BY '$clave';
CREATE USER 'veralab'@'127.0.0.1' IDENTIFIED BY '$clave';
GRANT ALL PRIVILEGES ON *.* TO 'veralab'@'localhost';
GRANT ALL PRIVILEGES ON *.* TO 'veralab'@'127.0.0.1';
"@
    $url = "mysql://veralab:$clave@127.0.0.1:$Puerto/veralab_dev"
    "DATABASE_URL=$url" | Set-Content -Encoding ascii $credenciales
    Write-Output ''
    Write-Output "Listo. Pon esto en backend/.env (también quedó en $credenciales):"
    Write-Output "DATABASE_URL=$url"
  }
  'start' { Start-Instancia }
  'stop' {
    if (-not (Test-Corriendo)) { Write-Output 'No está corriendo'; return }
    Invoke-Nativo (Join-Path $Bin 'mysqladmin.exe') @('--user=root', '--host=127.0.0.1', "--port=$Puerto", '--protocol=TCP', 'shutdown')
    Write-Output 'Detenida'
  }
  'status' { if (Test-Corriendo) { "Corriendo en 127.0.0.1:$Puerto" } else { 'Detenida' } }
}
