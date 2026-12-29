# Compatible with Windows PowerShell 5.1. No network or credentials here.
function Read-SafeXml([string]$Path) {
    $settings = New-Object System.Xml.XmlReaderSettings
    $settings.DtdProcessing = [System.Xml.DtdProcessing]::Prohibit
    $settings.XmlResolver = $null
    $reader = [System.Xml.XmlReader]::Create($Path, $settings)
    $doc = New-Object System.Xml.XmlDocument
    $doc.XmlResolver = $null
    try { $doc.Load($reader) } finally { $reader.Dispose() }
    return ,$doc
}
function Get-StockNumber($Node,$Ns,[string]$Name) {
    $v = $Node.SelectSingleNode('stk:'+$Name,$Ns)
    if ($null -eq $v -or [string]::IsNullOrWhiteSpace($v.InnerText)) { return $null }
    return [decimal]::Parse($v.InnerText,[Globalization.NumberStyles]::Float,[Globalization.CultureInfo]::InvariantCulture)
}
# Same purchase price rule as the manual import: current price first, weighted price as fallback.
function Convert-CatalogRow($Header,$Ns,$Stock) {
    $buy = Get-StockNumber $Header $Ns 'purchasingPrice'
    if ($null -eq $buy -or $buy -le 0) { $buy = Get-StockNumber $Header $Ns 'weightedPurchasePrice' }
    if ($null -ne $buy -and $buy -le 0) { $buy = $null }
    foreach ($name in @('sellingPrice','purchasingPrice')) {
        $node = $Header.SelectSingleNode('stk:'+$name,$Ns)
        if ($node -and $node.GetAttribute('payVAT') -eq 'true') { throw 'Karta ma cenu zadanu s DPH; prenos cien vyzaduje ceny bez DPH.' }
    }
    $ean = $Header.SelectSingleNode('stk:EAN',$Ns)
    return [pscustomobject][ordered]@{
        id=$Stock.id;code=$Stock.code;plu=$Stock.plu;ean=$(if($ean){$ean.InnerText}else{$null});name=$Stock.name;unit=$Stock.unit
        storage_ref=$Stock.storage_ref;storage_name=$Stock.storage_name;quantity=$Stock.quantity_available
        buy=$buy;sell=(Get-StockNumber $Header $Ns 'sellingPrice')
    }
}
# -WithPrices adds catalog_rows for the quotes price list; the stock rows never contain prices.
function Convert-StockExport([string]$Path,[int]$Year=2026,[switch]$WithPrices) {
    $doc = Read-SafeXml $Path
    $ns = New-Object System.Xml.XmlNamespaceManager($doc.NameTable)
    foreach ($pair in @(@('rsp','response'),@('lst','list_stock'),@('stk','stock'),@('typ','type'))) {
        $ns.AddNamespace($pair[0], ('http://www.stormware.cz/schema/version_2/' + $pair[1] + '.xsd'))
    }
    $root = $doc.SelectSingleNode('/rsp:responsePack', $ns)
    if (!$root -or $root.GetAttribute('ico') -ne '53690036' -or $root.GetAttribute('state') -ne 'ok') { throw 'Neplatny export alebo nespravne ICO.' }
    $items = @($root.SelectNodes('rsp:responsePackItem',$ns))
    $lists = @($root.SelectNodes('rsp:responsePackItem/lst:listStock',$ns))
    if ($items.Count -ne 1 -or $lists.Count -ne 1) { throw 'Export nema presne jeden uplny zoznam zasob.' }
    foreach ($node in ($items + $lists)) { if ($node.GetAttribute('state') -ne 'ok') { throw 'POHODA vratila chybu exportu.' } }
    $rawTime = $lists[0].GetAttribute('dateTimeStamp')
    $localTime = [DateTime]::ParseExact($rawTime,'yyyy-MM-ddTHH:mm:ss',[Globalization.CultureInfo]::InvariantCulture)
    $zone = [TimeZoneInfo]::FindSystemTimeZoneById('Central Europe Standard Time')
    $exported = [TimeZoneInfo]::ConvertTimeToUtc([DateTime]::SpecifyKind($localTime,[DateTimeKind]::Unspecified),$zone).ToString('o')
    $seen = New-Object 'System.Collections.Generic.HashSet[string]'
    $rows = New-Object 'System.Collections.Generic.List[object]'
    $catalog = New-Object 'System.Collections.Generic.List[object]'
    foreach ($h in $lists[0].SelectNodes('lst:stock/stk:stockHeader',$ns)) {
        $r = [ordered]@{}
        foreach ($pair in @(@('id','stk:id'),@('code','stk:code'),@('plu','stk:PLU'),@('name','stk:name'),@('unit','stk:unit'),@('storage_ref','stk:storage/typ:id'),@('storage_name','stk:storage/typ:ids'))) {
            $v = $h.SelectSingleNode($pair[1],$ns)
            $r[$pair[0]] = if ($null -eq $v) { $null } else { $v.InnerText }
        }
        if ($r.id -notmatch '^\d+$' -or !$seen.Add($r.id) -or [string]::IsNullOrWhiteSpace($r.name)) { throw 'Neplatna karta alebo duplicitne ID POHODY.' }
        foreach ($pair in @(@('quantity_available','stk:count'),@('quantity_issuable','stk:countIssue'))) {
            $v = $h.SelectSingleNode($pair[1],$ns)
            $r[$pair[0]] = if ($null -eq $v) { $null } else { [decimal]::Parse($v.InnerText,[Globalization.NumberStyles]::Float,[Globalization.CultureInfo]::InvariantCulture) }
        }
        $rows.Add([pscustomobject]$r)
        if ($WithPrices) { $catalog.Add((Convert-CatalogRow $h $ns $r)) }
    }
    if ($rows.Count -lt 1) { throw 'Prazdny export nebude odoslany.' }
    $result = @{p_company='53690036';p_year=$Year;p_exported_at=$exported;p_rows=$rows.ToArray()}
    if ($WithPrices) { $result.catalog_rows = $catalog.ToArray() }
    return $result
}
