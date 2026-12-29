# Daily run. It happens once a day, so a short outage of mServer or the internet is retried.
param([int]$Attempts=4,[int]$PauseSeconds=900)
$exe = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$code = 1
for ($i=1; $i -le $Attempts; $i++) {
    & $exe -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'Sync.ps1')
    $code = $LASTEXITCODE
    if ($code -eq 0) { break }
    if ($i -lt $Attempts) { Start-Sleep -Seconds $PauseSeconds }
}
exit $code
