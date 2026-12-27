$ErrorActionPreference = 'Stop'
# Upgrades an existing installation; stored credentials are kept.
try {
    $dest = Join-Path $env:LOCALAPPDATA 'Spektra-PohodaSync'
    if (!(Test-Path (Join-Path $dest 'pohoda.credential.xml'))) { throw 'Najprv spustite Spustit-instalaciu.cmd.' }
    foreach ($file in @('Sync.ps1','StockParser.ps1')) { Copy-Item -LiteralPath (Join-Path $PSScriptRoot $file) -Destination $dest -Force }
    $exe = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
    $sync = Join-Path $dest 'Sync.ps1'
    Write-Host 'Nacitavam ceny z POHODY a porovnavam ich s Cenovymi ponukami...'
    & $exe -NoProfile -ExecutionPolicy Bypass -File $sync -Interactive -PreviewPrices
    if ($LASTEXITCODE -ne 0) { throw 'Nahlad sa nepodaril. Ceny zostali bez zmeny.' }
    if ((Read-Host 'Zapisat tieto ceny a zapnut prenos raz denne o 19:00? Napiste ANO') -ne 'ANO') { Write-Host 'Ceny sa nezapli. Zasoby v Servise bezia dalej podla povodneho planu.'; Read-Host 'Enter na zatvorenie' | Out-Null; exit 0 }
    . (Join-Path $PSScriptRoot 'Schedule.ps1')
    Set-EveningTask '19:00'
    Set-Content -LiteralPath (Join-Path $dest 'ceny-zapnute.txt') -Value (Get-Date -Format o) -Encoding ASCII
    & $exe -NoProfile -ExecutionPolicy Bypass -File $sync -Interactive
    if ($LASTEXITCODE -ne 0) { throw 'Zapis cien zlyhal. Pozrite vypis vyssie; dalsi pokus prebehne automaticky.' }
    Write-Host 'HOTOVO. Ceny v Cenovych ponukach a zasoby sa obnovia raz denne o 19:00. Cas zmeni Nastavit-cas.cmd, okamzity prenos Synchronizovat-teraz.cmd.' -ForegroundColor Green
} catch { Write-Host $_.Exception.Message -ForegroundColor Red }
Read-Host 'Enter na zatvorenie' | Out-Null
