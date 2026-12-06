# Batería completa de pruebas automáticas de VeraLab Connect (Windows, PowerShell).
# Uso, desde la raíz del repositorio:  ./probar-todo.ps1
# Requiere el MySQL de desarrollo (backend/scripts/mysql-dev.ps1) y backend/.env completo.
$ErrorActionPreference = 'Stop'
$raiz = $PSScriptRoot
$resultados = @()

function Invoke-Paso($nombre, $carpeta, $comando) {
  Write-Host "`n=== $nombre ===" -ForegroundColor Cyan
  Push-Location (Join-Path $raiz $carpeta)
  $inicio = Get-Date
  try {
    # cmd /c para que npm devuelva su código de salida sin que PowerShell lo convierta en excepción.
    cmd /c "$comando 2>&1"
    $ok = ($LASTEXITCODE -eq 0)
  } finally {
    Pop-Location
  }
  $script:resultados += [pscustomobject]@{
    Paso = $nombre
    Resultado = $(if ($ok) { 'OK' } else { 'FALLÓ' })
    Segundos = [int]((Get-Date) - $inicio).TotalSeconds
  }
}

Push-Location (Join-Path $raiz 'backend')
$estado = & ./scripts/mysql-dev.ps1 status
Pop-Location
if ($estado -notmatch 'Corriendo') {
  Write-Host 'El MySQL de desarrollo está detenido. Ejecuta primero: cd backend; ./scripts/mysql-dev.ps1 start' -ForegroundColor Yellow
  exit 1
}

Invoke-Paso 'Backend: API y base de datos (Vitest + Supertest)' 'backend' 'npm test'
Invoke-Paso 'Frontend: pruebas unitarias (Vitest)' 'frontend' 'npm test'
Invoke-Paso 'Frontend: compilación de producción' 'frontend' 'npm run build'
Invoke-Paso 'Recorrido en navegador (Playwright)' 'frontend' 'npm run test:e2e'
Invoke-Paso 'Recorrido con build de producción y CSP de Nginx' 'frontend' 'npm run test:e2e:produccion'

Write-Host "`n=== Resumen ===" -ForegroundColor Cyan
$resultados | Format-Table -AutoSize
if ($resultados.Resultado -contains 'FALLÓ') { exit 1 }
Write-Host 'Todas las pruebas pasaron.' -ForegroundColor Green
