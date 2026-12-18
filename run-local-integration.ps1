$ErrorActionPreference = 'Stop'
$taskNode = (Get-Command node.exe -ErrorAction Stop).Source
$taskRoot = $PSScriptRoot
$taskServer = Join-Path $taskRoot 'server'
$taskPortProbe = [Net.Sockets.TcpClient]::new()
try {
  $taskPortProbe.Connect('127.0.0.1', 5391)
  throw '測試用埠 5391 已被使用，請不要執行測試。'
} catch [System.Net.Sockets.SocketException] {
  # 沒有服務使用此埠。
} finally { $taskPortProbe.Dispose() }
$taskPassword = Read-Host '請輸入本機 PostgreSQL postgres 密碼（不會顯示）' -AsSecureString
$taskPtr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($taskPassword)
try {
  $taskPlain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($taskPtr)
  $taskEncoded = [Uri]::EscapeDataString($taskPlain)
  $env:DATABASE_URL = "postgresql://postgres:${taskEncoded}@127.0.0.1:5432/takoyaki_integration_test?schema=public"
  $env:ROOM_DEV_AUTH = 'true'
  $env:NODE_ENV = 'development'
  $env:PORT = '5391'
  $env:ROOM_TEST_ORIGIN = 'http://127.0.0.1:5391'
  Push-Location $taskServer
  try {
    & npm.cmd exec -- prisma migrate deploy
    if ($LASTEXITCODE -ne 0) { throw '資料表建立失敗；請保留畫面供檢查。' }
    $taskTsx = Join-Path $taskRoot 'node_modules\tsx\dist\cli.mjs'
    $taskProcess = Start-Process -FilePath $taskNode -ArgumentList @($taskTsx, 'src/index.ts') -WorkingDirectory $taskServer -WindowStyle Hidden -PassThru
    try {
      $taskReady = $false
      for ($taskAttempt = 0; $taskAttempt -lt 20; $taskAttempt++) {
        try { Invoke-RestMethod 'http://127.0.0.1:5391/api/health' -TimeoutSec 1 | Out-Null; $taskReady = $true; break } catch { Start-Sleep -Milliseconds 500 }
      }
      if (-not $taskReady) { throw '本機測試伺服器未能啟動。' }
      & $taskNode --test (Join-Path $taskServer 'tests\room-api-live.test.mjs')
      if ($LASTEXITCODE -ne 0) { throw '房間 API 資料庫測試未通過。' }
      & $taskNode --test (Join-Path $taskServer 'tests\account-delete-live.test.mjs') (Join-Path $taskServer 'tests\room-cover-live.test.mjs')
      if ($LASTEXITCODE -ne 0) { throw '刪除帳號或房間封面測試未通過。' }
      & $taskNode --test (Join-Path $taskServer 'tests\integration-auth-live.test.mjs')
      if ($LASTEXITCODE -ne 0) { throw '帳號與房間串接測試未通過。' }
      & $taskNode --test (Join-Path $taskServer 'tests\script-assets-live.test.mjs')
      if ($LASTEXITCODE -ne 0) { throw '劇本素材與收藏測試未通過。' }
      & $taskNode --test (Join-Path $taskServer 'tests\admin-live.test.mjs')
      if ($LASTEXITCODE -ne 0) { throw '管理後台測試未通過。' }
    } finally {
      if ($taskProcess -and -not $taskProcess.HasExited) { Stop-Process -Id $taskProcess.Id }
    }
  } finally { Pop-Location }
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($taskPtr)
  Remove-Item Env:DATABASE_URL, Env:ROOM_DEV_AUTH, Env:ROOM_TEST_ORIGIN, Env:PORT, Env:NODE_ENV -ErrorAction SilentlyContinue
  $taskPlain = $null
  $taskEncoded = $null
}
