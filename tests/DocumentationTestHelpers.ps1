function Read-AtaraxiaFunctionalSpecification([string]$Root) {
    $spec=Get-Content -LiteralPath (Join-Path $Root 'docs/SPECIFICATION.md') -Raw -Encoding UTF8
    $catalog=Get-Content -LiteralPath (Join-Path $Root 'docs/JSON_CONTRACTS.md') -Raw -Encoding UTF8
    if(-not $spec.Contains('](JSON_CONTRACTS.md)')){throw '仕様書からJSON構造カタログへの参照がありません。'}
    return $spec + [Environment]::NewLine + $catalog
}
