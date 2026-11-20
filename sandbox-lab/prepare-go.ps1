$ErrorActionPreference = 'Stop'
$labRoot = $PSScriptRoot
$toolRoot = [System.IO.Path]::GetFullPath((Join-Path $labRoot '.tools'))
if (-not $toolRoot.StartsWith($labRoot + [System.IO.Path]::DirectorySeparatorChar)) { throw 'Tools path outside lab' }
New-Item -ItemType Directory -Path $toolRoot -Force | Out-Null
$goRelease = Invoke-RestMethod -Uri 'https://go.dev/dl/?mode=json' -TimeoutSec 30
$goFile = $goRelease[0].files | Where-Object { $_.os -eq 'windows' -and $_.arch -eq 'amd64' -and $_.kind -eq 'archive' } | Select-Object -First 1
if (-not $goFile -or $goFile.filename -notmatch '^go[0-9.]+\.windows-amd64\.zip$') { throw 'Unexpected Go archive metadata' }
$archivePath = Join-Path $toolRoot $goFile.filename
& curl.exe --fail --location --max-time 120 --silent --show-error --output $archivePath ('https://dl.google.com/go/' + $goFile.filename)
if ($LASTEXITCODE -ne 0) { throw 'Go archive download failed' }
if ((Get-FileHash -LiteralPath $archivePath -Algorithm SHA256).Hash.ToLowerInvariant() -ne $goFile.sha256) { throw 'Go archive checksum mismatch' }
& tar.exe -xf $archivePath -C $toolRoot
if ($LASTEXITCODE -ne 0) { throw 'Go archive extraction failed' }
$goFile | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $toolRoot 'go-release.json') -Encoding UTF8
Push-Location (Join-Path $labRoot 'go-lab')
try {
    $goExe = Join-Path $toolRoot 'go/bin/go.exe'
    & $goExe mod download
    if ($LASTEXITCODE -ne 0) { throw 'Go module download failed' }
    & $goExe build -o kgx-go.exe .
    if ($LASTEXITCODE -ne 0) { throw 'Go build failed' }
} finally { Pop-Location }
