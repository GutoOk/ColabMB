param(
  [switch]$Apply
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$config = Get-Content -Raw (Join-Path $root 'supabase/config.toml')
$match = [regex]::Match($config, 'project_id\s*=\s*"([a-z]+)"')
if (-not $match.Success) { throw 'project_id não encontrado em supabase/config.toml.' }
$projectRef = $match.Groups[1].Value

$projectsResult = npx --yes supabase@2.109.1 projects list --output-format json | ConvertFrom-Json
$projects = if ($projectsResult.projects) { @($projectsResult.projects) } else { @($projectsResult) }
$projectRefs = $projects | ForEach-Object { $_.ref }
if (-not ($projectRefs -contains $projectRef)) {
  throw "A conta Supabase autenticada não possui o projeto $projectRef. Execute 'npx supabase login' com a conta correta e tente novamente."
}

$baseline = Get-ChildItem (Join-Path $root 'supabase/migrations') -Filter '*.sql' |
  ForEach-Object { [regex]::Match($_.BaseName, '^(\d+)').Groups[1].Value } |
  Where-Object { $_ -and $_ -lt '20260712110000' } |
  Sort-Object -Unique

# M15-M17 foram aplicadas antes de os arquivos locais receberem seus timestamps
# canônicos. Os nomes foram conferidos no histórico remoto antes deste reparo.
$legacyAliases = @(
  '20260712174124',
  '20260712174132',
  '20260712174133'
)

$migrationState = npx --yes supabase@2.109.1 migration list --linked --output-format json | ConvertFrom-Json
$rows = @($migrationState.migrations)
$unexpectedRemote = $rows |
  Where-Object { -not $_.local -and $_.remote -and $_.remote -notin $legacyAliases }
if ($unexpectedRemote) {
  throw "Há migrations remotas sem arquivo local fora dos aliases conhecidos: $($unexpectedRemote.remote -join ', '). Revise manualmente."
}

$aliasesToRevert = @($rows |
  Where-Object { -not $_.local -and $_.remote -in $legacyAliases } |
  ForEach-Object { $_.remote })
$baselineToApply = @($rows |
  Where-Object { $_.local -in $baseline -and -not $_.remote } |
  ForEach-Object { $_.local })

Write-Host "Projeto confirmado: $projectRef"
Write-Host "Aliases remotos a remover: $($aliasesToRevert -join ', ')"
Write-Host "Versões locais a marcar como aplicadas: $($baselineToApply -join ', ')"

if (-not $Apply) {
  Write-Host 'Simulação apenas. Reexecute com -Apply após conferir a lista.'
  exit 0
}

npx --yes supabase@2.109.1 link --project-ref $projectRef
if ($aliasesToRevert.Count -gt 0) {
  npx --yes supabase@2.109.1 migration repair --linked --status reverted @aliasesToRevert --yes
}
if ($baselineToApply.Count -gt 0) {
  npx --yes supabase@2.109.1 migration repair --linked --status applied @baselineToApply --yes
}
npx --yes supabase@2.109.1 migration list --linked

Write-Host 'Histórico reconciliado. Revise a lista antes de executar db push.'
