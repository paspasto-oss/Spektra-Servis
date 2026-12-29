# End-to-end test of Sync.ps1 with stand-ins for POHODA mServer and the cloud. No real data or network.
$ErrorActionPreference='Stop'
$dir=Join-Path ([IO.Path]::GetTempPath()) ('sync-test-'+[Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory $dir | Out-Null
function Assert-True($value,$message) { if (!$value) { throw $message } }
$server=$null
try {
    foreach ($f in @('Sync.ps1','StockParser.ps1')) { Copy-Item (Join-Path $PSScriptRoot $f) $dir }
    $sync=Join-Path $dir 'Sync.ps1'
    $text=[IO.File]::ReadAllText($sync)
    $text=$text -replace 'https://[a-z]+\.supabase\.co','http://localhost:8099' -replace 'http://localhost:8080','http://localhost:8099'
    [IO.File]::WriteAllText($sync,$text,(New-Object Text.UTF8Encoding($true)))
    $secret=ConvertTo-SecureString 'test' -AsPlainText -Force
    foreach ($n in @('pohoda','spektra')) { New-Object Management.Automation.PSCredential('test',$secret) | Export-Clixml (Join-Path $dir ($n+'.credential.xml')) }
    $server=Start-Job -ArgumentList $dir -ScriptBlock {
        param($dir)
        $l=New-Object Net.HttpListener; $l.Prefixes.Add('http://localhost:8099/'); $l.Start(); Set-Content (Join-Path $dir 'ready') '1'
        while ($true) {
            $c=$l.GetContext(); $path=$c.Request.Url.AbsolutePath; $code=200; $type='application/json; charset=utf-8'
            $body=(New-Object IO.StreamReader($c.Request.InputStream,[Text.Encoding]::UTF8)).ReadToEnd()
            $mode=Get-Content (Join-Path $dir 'mode')
            if ($path -eq '/stop') { $c.Response.Close(); $l.Stop(); return }
            Add-Content (Join-Path $dir 'calls') $path
            if ($path -eq '/status') { $type='text/xml'; $out='<mServer><companyDetail><databaseName>53690036_2027.mdb</databaseName><year>2027</year></companyDetail></mServer>' }
            elseif ($path -eq '/xml') { $type='text/xml'; $out='<rsp:responsePack xmlns:rsp="http://www.stormware.cz/schema/version_2/response.xsd" xmlns:lst="http://www.stormware.cz/schema/version_2/list_stock.xsd" xmlns:stk="http://www.stormware.cz/schema/version_2/stock.xsd" ico="53690036" state="ok"><rsp:responsePackItem state="ok"><lst:listStock state="ok" dateTimeStamp="2027-01-05T08:00:00"><lst:stock><stk:stockHeader><stk:id>1</stk:id><stk:code>MK3</stk:code><stk:name>Montaz</stk:name><stk:purchasingPrice>150.5</stk:purchasingPrice><stk:sellingPrice>350</stk:sellingPrice><stk:count>0</stk:count></stk:stockHeader></lst:stock></lst:listStock></rsp:responsePackItem></rsp:responsePack>' }
            elseif ($path -eq '/auth/v1/token') { $out='{"access_token":"t"}' }
            elseif ($path -eq '/rest/v1/rpc/spektra_sync_stocks') { Set-Content (Join-Path $dir 'stock.json') $body; $out='{"status":"published","count":1}' }
            elseif ($path -eq '/rest/v1/rpc/spektra_sync_quote_catalog') {
                Set-Content (Join-Path $dir 'prices.json') $body
                if ($mode -eq 'missing') { $code=404; $out='{}' }
                elseif ($mode -eq 'blocked') { $out='{"status":"blocked","reason":"TEST-REASON"}' }
                elseif (($body | ConvertFrom-Json).p_dry_run) { $out='{"status":"preview","count":1,"prices_changed":1,"new":0,"skipped":0,"price_samples":[{"code":"MK3","name":"Montaz","old_sell":300,"sell":350}]}' }
                else { $out='{"status":"published","count":1,"prices_changed":1,"new":0,"skipped":0}' }
            } else { $code=204; $out='' }
            $c.Response.StatusCode=$code; $c.Response.ContentType=$type
            $b=[Text.Encoding]::UTF8.GetBytes($out); if ($b.Length) { $c.Response.OutputStream.Write($b,0,$b.Length) }; $c.Response.Close()
        }
    }
    for ($i=0;$i -lt 100 -and !(Test-Path (Join-Path $dir 'ready'));$i++) { Start-Sleep -Milliseconds 200 }
    function Invoke-Sync([string]$mode,[string[]]$extra) {
        Set-Content (Join-Path $dir 'mode') $mode
        foreach ($f in @('stock.json','prices.json','calls')) { Remove-Item (Join-Path $dir $f) -ErrorAction SilentlyContinue }
        $script:out=(& powershell.exe -NoProfile -ExecutionPolicy Bypass -File $sync -Interactive @extra | Out-String)
        Write-Host $script:out
        return $LASTEXITCODE
    }
    $has={ param($n) Test-Path (Join-Path $dir $n) }
    $flag=Join-Path $dir 'ceny-zapnute.txt'

    Assert-True ((Invoke-Sync 'ok' @()) -eq 0) 'Stock only run failed'
    Assert-True ((& $has 'stock.json') -and !(& $has 'prices.json')) 'Prices sent before approval'
    Assert-True (!(Get-Content (Join-Path $dir 'stock.json') -Raw).Contains('"sell"')) 'Prices leaked to stock rows'

    Assert-True ((Invoke-Sync 'ok' @('-PreviewPrices')) -eq 0) 'Preview failed'
    Assert-True (!(& $has 'stock.json')) 'Preview wrote stocks'
    Assert-True ((Get-Content (Join-Path $dir 'prices.json') -Raw | ConvertFrom-Json).p_dry_run -eq $true) 'Preview was not a dry run'
    Assert-True ($script:out.Contains('MK3') -and $script:out.Contains('300 -> 350')) 'Preview output incomplete'
    Assert-True ((Get-Content (Join-Path $dir 'calls') -Raw).Contains('/auth/v1/logout')) 'Session not closed after preview'
    Assert-True ((Invoke-Sync 'missing' @('-PreviewPrices')) -eq 1) 'Missing database change not reported'

    Set-Content $flag '1'
    Assert-True ((Invoke-Sync 'ok' @()) -eq 0) 'Publishing failed'
    $sent=Get-Content (Join-Path $dir 'prices.json') -Raw | ConvertFrom-Json
    Assert-True ($sent.p_dry_run -eq $false -and $sent.p_year -eq 2027 -and @($sent.p_rows).Count -eq 1 -and $sent.p_rows[0].buy -eq 150.5 -and $sent.p_rows[0].sell -eq 350) 'Wrong price payload'
    Assert-True ((Invoke-Sync 'blocked' @()) -eq 2) 'Blocked prices not reported'
    Assert-True ((& $has 'stock.json') -and $script:out.Contains('TEST-REASON')) 'Stock transfer lost or reason hidden'
    $held=[IO.File]::Open((Join-Path $dir 'sync.lock'),'OpenOrCreate','ReadWrite','None')
    try { Assert-True ((Invoke-Sync 'ok' @('-PreviewPrices')) -eq 3) 'Busy sync looked like a successful preview' } finally { $held.Dispose() }
    Assert-True (!(Test-Path (Join-Path $dir 'export.tmp.xml'))) 'Temporary export left behind'
    Write-Host 'Sync tests passed.'
} finally {
    if ($server) { try { Invoke-WebRequest -UseBasicParsing 'http://localhost:8099/stop' -TimeoutSec 5 | Out-Null } catch {}; Wait-Job $server -Timeout 10 | Out-Null; Remove-Job $server -Force }
    Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue
}
# The last child process intentionally ended with code 3.
exit 0
