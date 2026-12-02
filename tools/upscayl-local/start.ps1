$ErrorActionPreference = 'Stop'
$toolRoot = $PSScriptRoot
$runtimeRoot = Join-Path $toolRoot '.runtime'
$nodePath = (Get-Command node.exe -ErrorAction SilentlyContinue).Source
if (-not $nodePath) { throw 'Node.js 24+ is required.' }
if (-not (Test-Path -LiteralPath (Join-Path $runtimeRoot 'manifest.json'))) {
  & $nodePath (Join-Path $toolRoot 'setup.mjs')
  if ($LASTEXITCODE -ne 0) { throw 'Upscayl setup failed.' }
}
$existing = $null
try { $existing = Invoke-RestMethod -Uri 'http://127.0.0.1:47831/api/health' -TimeoutSec 2 } catch {}
if ($existing -and $existing.service -eq 'jingzuo-upscayl-local') {
  Write-Output 'Upscayl already running: http://127.0.0.1:47831'
  exit 0
}
$serverPath = Join-Path $toolRoot 'server.mjs'
$processInfo = Start-Process -FilePath $nodePath -ArgumentList ('"' + $serverPath + '"') -WorkingDirectory $toolRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $runtimeRoot 'server.log') -RedirectStandardError (Join-Path $runtimeRoot 'server-error.log') -PassThru
Set-Content -LiteralPath (Join-Path $runtimeRoot 'server.pid') -Value $processInfo.Id -Encoding ASCII
for ($attempt = 0; $attempt -lt 30; $attempt++) {
  Start-Sleep -Milliseconds 300
  try {
    $health = Invoke-RestMethod -Uri 'http://127.0.0.1:47831/api/health' -TimeoutSec 2
    if ($health.service -eq 'jingzuo-upscayl-local') {
      Write-Output 'Upscayl ready: http://127.0.0.1:47831'
      exit 0
    }
  } catch {}
  if ($processInfo.HasExited) { break }
}
throw 'Upscayl did not start. Read .runtime/server-error.log.'
