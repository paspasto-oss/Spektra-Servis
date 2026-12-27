$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'StockParser.ps1')
$path=[IO.Path]::GetTempFileName()
function Assert-True($value,$message) { if (!$value) { throw $message } }
function Write-Fixture([string]$cards,[string]$ico='53690036') {
    $xml='<rsp:responsePack xmlns:rsp="http://www.stormware.cz/schema/version_2/response.xsd" xmlns:lst="http://www.stormware.cz/schema/version_2/list_stock.xsd" xmlns:stk="http://www.stormware.cz/schema/version_2/stock.xsd" ico="'+$ico+'" state="ok"><rsp:responsePackItem state="ok"><lst:listStock state="ok" dateTimeStamp="2026-11-03T20:08:57">'+$cards+'</lst:listStock></rsp:responsePackItem></rsp:responsePack>'
    [IO.File]::WriteAllText($path,$xml)
}
try {
    $a='<lst:stock><stk:stockHeader><stk:id>1</stk:id><stk:code>SAME</stk:code><stk:name>A</stk:name><stk:count>0</stk:count><stk:countIssue>-1.5</stk:countIssue></stk:stockHeader></lst:stock>'
    $b='<lst:stock><stk:stockHeader><stk:id>2</stk:id><stk:code>SAME</stk:code><stk:name>B</stk:name></stk:stockHeader></lst:stock>'
    Write-Fixture ($a+$b)
    $p=Convert-StockExport $path
    Assert-True ($p.p_rows.Count -eq 2) 'Same codes were merged'
    Assert-True ($p.p_rows[0].quantity_available -eq 0) 'Zero lost'
    Assert-True ($p.p_rows[0].quantity_issuable -eq -1.5) 'Decimal/negative lost'
    Assert-True ($null -eq $p.p_rows[1].quantity_available) 'Missing quantity became zero'
    Assert-True ($p.p_exported_at -eq '2026-11-03T19:08:57.0000000Z') 'Timezone incorrect'
    Assert-True (!$p.ContainsKey('catalog_rows')) 'Prices exported without request'
    Assert-True ($null -eq $p.p_rows[0].PSObject.Properties['sell']) 'Stock rows contain prices'
    $c='<lst:stock><stk:stockHeader><stk:id>3</stk:id><stk:code>C</stk:code><stk:name>C</stk:name><stk:weightedPurchasePrice>66.22</stk:weightedPurchasePrice><stk:purchasingPrice>61.49</stk:purchasingPrice><stk:sellingPrice>79.94</stk:sellingPrice><stk:count>2</stk:count></stk:stockHeader></lst:stock>'
    $d='<lst:stock><stk:stockHeader><stk:id>4</stk:id><stk:name>D</stk:name><stk:weightedPurchasePrice>5.5</stk:weightedPurchasePrice><stk:purchasingPrice>0</stk:purchasingPrice></stk:stockHeader></lst:stock>'
    Write-Fixture ($a+$c+$d)
    $p=Convert-StockExport $path 2027 -WithPrices
    Assert-True ($p.p_year -eq 2027) 'Year ignored'
    Assert-True ($p.catalog_rows.Count -eq 3) 'Catalog incomplete'
    Assert-True ($p.catalog_rows[1].buy -eq 61.49 -and $p.catalog_rows[1].sell -eq 79.94 -and $p.catalog_rows[1].quantity -eq 2) 'Prices wrong'
    Assert-True ($p.catalog_rows[2].buy -eq 5.5 -and $null -eq $p.catalog_rows[2].sell) 'Weighted fallback or missing price wrong'
    Assert-True ($null -eq $p.catalog_rows[0].buy) 'Missing purchase price became zero'
    $json=(@{p_rows=$p.catalog_rows} | ConvertTo-Json -Depth 5 -Compress)
    Assert-True ($json.Contains('"buy":61.49') -and $json.Contains('"sell":79.94')) 'Decimal comma or string in JSON'
    foreach ($kind in @('vat','duplicate','company','empty','malformed','dtd')) {
        switch($kind) {
            vat { Write-Fixture ($c.Replace('<stk:sellingPrice>','<stk:sellingPrice payVAT="true">')) }
            duplicate { Write-Fixture ($a+$a) }
            company { Write-Fixture $a '00000000' }
            empty { Write-Fixture '' }
            malformed { [IO.File]::WriteAllText($path,'<broken>') }
            dtd { [IO.File]::WriteAllText($path,'<!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/passwd">]><x>&e;</x>') }
        }
        $failed=$false
        try { Convert-StockExport $path -WithPrices | Out-Null } catch { $failed=$true }
        Assert-True $failed ('Accepted '+$kind)
    }
    Write-Host 'Parser tests passed: duplicate codes retained; unique IDs; quantities; timezone; wrong company, incomplete XML and DTD rejected.'
} finally { Remove-Item -LiteralPath $path -Force }
