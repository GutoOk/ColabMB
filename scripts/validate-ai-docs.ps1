$ErrorActionPreference = 'Stop'

$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$errors = [System.Collections.Generic.List[string]]::new()

$markdown = Get-ChildItem -Path $root -Recurse -Filter '*.md' -File |
  Where-Object { $_.FullName -notmatch '[\\/](node_modules|dist|\.git)[\\/]' }

foreach ($file in $markdown) {
  $content = Get-Content -Raw -LiteralPath $file.FullName
  foreach ($match in [regex]::Matches($content, '\[[^\]]+\]\(([^)]+)\)')) {
    $target = $match.Groups[1].Value
    if ($target -match '^(https?://|mailto:|#|<)') { continue }
    $relative = ($target -split '#')[0]
    if (-not $relative) { continue }
    $resolved = Join-Path $file.DirectoryName $relative
    if (-not (Test-Path -LiteralPath $resolved)) {
      $errors.Add("Link inexistente: $($file.FullName) -> $target")
    }
  }
}

$currentPath = Join-Path $root 'docs\ai\CURRENT.md'
$tasksPath = Join-Path $root 'docs\ai\tasks'
$current = Get-Content -Raw -LiteralPath $currentPath
$activeSection = ([regex]::Match(
  $current,
  '(?s)## Tarefas ativas\s+(.*?)(?=\n## |\z)'
)).Groups[1].Value

foreach ($task in Get-ChildItem -Path $tasksPath -Filter '*.md' -File) {
  $content = Get-Content -Raw -LiteralPath $task.FullName
  $statusMatch = [regex]::Match($content, '\*\*Status:\*\*\s*([a-z]+)')
  if (-not $statusMatch.Success) {
    $errors.Add("Tarefa sem Status: $($task.FullName)")
    continue
  }
  $status = $statusMatch.Groups[1].Value
  $linked = $activeSection -match [regex]::Escape("tasks/$($task.Name)")
  if ($status -in @('active', 'blocked')) {
    if (-not $linked) { $errors.Add("Tarefa $status ausente do CURRENT: $($task.Name)") }
  } elseif ($linked) {
    $errors.Add("Tarefa $status listada como ativa no CURRENT: $($task.Name)")
  }
}

if ($errors.Count -gt 0) {
  $errors | ForEach-Object { Write-Error $_ }
  exit 1
}

Write-Output "OK: $($markdown.Count) arquivos Markdown; links e indice de tarefas consistentes."
