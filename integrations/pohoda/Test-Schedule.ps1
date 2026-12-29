# Registers the real task for the CI user, checks it and removes it again.
$ErrorActionPreference='Stop'
function Assert-True($value,$message) { if (!$value) { throw $message } }
$old=$env:LOCALAPPDATA
$tmp=Join-Path ([IO.Path]::GetTempPath()) ('schedule-test-'+[Guid]::NewGuid().ToString('N'))
$env:LOCALAPPDATA=$tmp
$dest=Join-Path $tmp 'Spektra-PohodaSync'
New-Item -ItemType Directory $dest | Out-Null
. (Join-Path $PSScriptRoot 'Schedule.ps1')
try {
    Set-EveningTask '19:00'
    Set-EveningTask '20:30'
    $t=@(Get-ScheduledTask -TaskName $TaskName)
    Assert-True ($t.Count -eq 1 -and @($t[0].Triggers).Count -eq 1) 'Task or trigger duplicated'
    $trigger=$t[0].Triggers[0]
    Assert-True ($trigger.CimClass.CimClassName -eq 'MSFT_TaskDailyTrigger' -and $trigger.DaysInterval -eq 1) 'Not a daily trigger'
    Assert-True (([DateTime]$trigger.StartBoundary).ToString('HH:mm') -eq '20:30') 'Wrong time'
    Assert-True ([string]::IsNullOrEmpty($trigger.Repetition.Interval)) 'Old 15 minute repetition kept'
    Assert-True ($t[0].Settings.StartWhenAvailable) 'Missed run would be skipped'
    Assert-True ($t[0].Actions[0].Arguments.Contains('Vecer.ps1')) 'Wrong script'
    $failed=$false; try { Set-EveningTask '25:00' } catch { $failed=$true }; Assert-True $failed 'Invalid time accepted'
    # Retry: the stand-in fails twice, then succeeds.
    Set-Content (Join-Path $dest 'Sync.ps1') '$f=Join-Path $PSScriptRoot "n"; Add-Content $f "x"; if (@(Get-Content $f).Count -lt 3) { exit 1 }; exit 0'
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $dest 'Vecer.ps1') -Attempts 4 -PauseSeconds 0
    Assert-True ($LASTEXITCODE -eq 0 -and @(Get-Content (Join-Path $dest 'n')).Count -eq 3) 'Retry failed'
    Write-Host 'Schedule tests passed.'
} finally {
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
    $env:LOCALAPPDATA=$old; Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
}
exit 0
