param(
  [switch]$Apply
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$config = Get-Content -Raw (Join-Path $root 'supabase/config.toml')
$match = [regex]::Match($config, 'project_id\s*=\s*"([a-z]+)"')
if (-not $match.Success) { throw 'project_id não encontrado em supabase/config.toml.' }
$projectRef = $match.Groups[1].Value

$projects = npx --yes supabase@2.109.1 projects list --output json | ConvertFrom-Json
if (-not ($projects.projects.ref -contains $projectRef)) {
  throw "A conta Supabase autenticada não possui o projeto $projectRef. Execute 'npx supabase login' com a conta correta e tente novamente."
}

$baseline = Get-ChildItem (Join-Path $root 'supabase/migrations') -Filter '*.sql' |
  ForEach-Object { [regex]::Match($_.BaseName, '^(\d+)').Groups[1].Value } |
  Where-Object { $_ -and $_ -lt '20260712100000' } |
  Sort-Object -Unique

Write-Host "Projeto confirmado: $projectRef"
Write-Host "Versões baseline a marcar como aplicadas: $($baseline -join ', ')"

if (-not $Apply) {
  Write-Host 'Simulação apenas. Reexecute com -Apply após conferir a lista.'
  exit 0
}

npx --yes supabase@2.109.1 link --project-ref $projectRef
npx --yes supabase@2.109.1 migration repair --linked --status applied @baseline --yes
npx --yes supabase@2.109.1 migration list --linked

Write-Host 'Histórico reconciliado. Revise a lista antes de executar db push.'
