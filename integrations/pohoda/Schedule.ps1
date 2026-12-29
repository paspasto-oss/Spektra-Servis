# Shared by Install.ps1, Zapnut-ceny.ps1 and Nastavit-cas.cmd.
param([switch]$Ask,[string]$Time='19:00')
$ErrorActionPreference = 'Stop'
$TaskName = 'Spektra - synchronizacia POHODA'
function Set-EveningTask([string]$Time) {
    if ($Time -notmatch '^([01]?\d|2[0-3]):[0-5]\d$') { throw 'Cas zadajte v tvare 19:00.' }
    $dest = Join-Path $env:LOCALAPPDATA 'Spektra-PohodaSync'
    foreach ($file in @('Vecer.ps1','Sync.ps1','StockParser.ps1')) { Copy-Item -LiteralPath (Join-Path $PSScriptRoot $file) -Destination $dest -Force }
    $exe = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
    $at = [DateTime]::Today.AddHours([int]$Time.Split(':')[0]).AddMinutes([int]$Time.Split(':')[1])
    $action = New-ScheduledTaskAction -Execute $exe -Argument ('-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "'+(Join-Path $dest 'Vecer.ps1')+'"')
    $trigger = New-ScheduledTaskTrigger -Daily -At $at
    # StartWhenAvailable: a run missed because the computer was off starts after the next sign-in.
    $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 2) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
    $principal = New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
    Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Force | Out-Null
}
if ($Ask) {
    try {
        if (!(Test-Path (Join-Path $env:LOCALAPPDATA 'Spektra-PohodaSync\pohoda.credential.xml'))) { throw 'Najprv spustite Spustit-instalaciu.cmd.' }
        $answer = Read-Host 'O kolkej sa ma kazdy den aktualizovat? Enter = 19:00'
        if ([string]::IsNullOrWhiteSpace($answer)) { $answer = $Time }
        Set-EveningTask $answer.Trim()
        Write-Host ('HOTOVO. Aktualizacia prebehne raz denne o '+$answer.Trim()+'.') -ForegroundColor Green
    } catch { Write-Host $_.Exception.Message -ForegroundColor Red }
    Read-Host 'Enter na zatvorenie' | Out-Null
}
