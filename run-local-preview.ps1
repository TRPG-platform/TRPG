$ErrorActionPreference = 'Stop'
$taskNode = (Get-Command node.exe -ErrorAction Stop).Source
$taskRoot = $PSScriptRoot
$taskServer = Join-Path $taskRoot 'server'
$taskClient = Join-Path $taskRoot 'client'
foreach ($taskPort in @(3001, 5173)) {
  $taskProbe = [Net.Sockets.TcpClient]::new()
  try {
    $taskProbe.Connect('127.0.0.1', $taskPort)
    throw "Port $taskPort is already in use. Stop that service and try again."
  } catch [System.Net.Sockets.SocketException] {
    # The port is free.
  } finally { $taskProbe.Dispose() }
}
$taskPassword = Read-Host 'Enter local PostgreSQL postgres password' -AsSecureString
$taskPtr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($taskPassword)
$taskBackend = $null
$taskFrontend = $null
$taskLog = Join-Path ([IO.Path]::GetTempPath()) ("takoyaki-preview-" + [guid]::NewGuid().ToString('N') + '.log')
$taskErrLog = Join-Path ([IO.Path]::GetTempPath()) ("takoyaki-preview-" + [guid]::NewGuid().ToString('N') + '.err.log')
try {
  $taskPlain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($taskPtr)
  $taskEncoded = [Uri]::EscapeDataString($taskPlain)
  $env:DATABASE_URL = "postgresql://postgres:${taskEncoded}@127.0.0.1:5432/takoyaki_integration_test?schema=public"
  $env:NODE_ENV = 'development'
  $env:PORT = '3001'
  $env:VITE_DATA_SOURCE = 'api'
  $env:ROOM_DEV_AUTH = 'false'
  $taskTsx = Join-Path $taskRoot 'node_modules\tsx\dist\cli.mjs'
  $taskVite = Join-Path $taskRoot 'node_modules\vite\bin\vite.js'
  $taskBackend = Start-Process -FilePath $taskNode -ArgumentList @($taskTsx, 'src/index.ts') -WorkingDirectory $taskServer -WindowStyle Hidden -PassThru -RedirectStandardOutput $taskLog -RedirectStandardError $taskErrLog
  $taskReady = $false
  for ($taskAttempt = 0; $taskAttempt -lt 20; $taskAttempt++) {
    try { Invoke-RestMethod 'http://127.0.0.1:3001/api/health' -TimeoutSec 1 | Out-Null; $taskReady = $true; break } catch { Start-Sleep -Milliseconds 500 }
  }
  if (-not $taskReady) { throw 'Backend did not start.' }
  & $taskNode (Join-Path $taskServer 'scripts\seed-integration-preview.mjs')
  if ($LASTEXITCODE -ne 0) { throw 'Could not prepare test accounts and script.' }
  $taskFrontend = Start-Process -FilePath $taskNode -ArgumentList @($taskVite, '--host', '127.0.0.1', '--port', '5173', '--strictPort') -WorkingDirectory $taskClient -WindowStyle Hidden -PassThru
  $taskReady = $false
  for ($taskAttempt = 0; $taskAttempt -lt 20; $taskAttempt++) {
    try { Invoke-WebRequest 'http://127.0.0.1:5173/' -TimeoutSec 1 -UseBasicParsing | Out-Null; $taskReady = $true; break } catch { Start-Sleep -Milliseconds 500 }
  }
  if (-not $taskReady) { throw 'Frontend did not start.' }
  Write-Host 'Preview: http://127.0.0.1:5173/'
  Write-Host "Local test verification codes (not emailed): $taskLog"
  Read-Host 'Press Enter here to stop the local preview' | Out-Null
} finally {
  if ($taskFrontend -and -not $taskFrontend.HasExited) { Stop-Process -Id $taskFrontend.Id }
  if ($taskBackend -and -not $taskBackend.HasExited) { Stop-Process -Id $taskBackend.Id }
  Remove-Item -LiteralPath $taskLog, $taskErrLog -ErrorAction SilentlyContinue
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($taskPtr)
  Remove-Item Env:DATABASE_URL, Env:ROOM_DEV_AUTH, Env:PORT, Env:NODE_ENV, Env:VITE_DATA_SOURCE -ErrorAction SilentlyContinue
  $taskPlain = $null
  $taskEncoded = $null
}
