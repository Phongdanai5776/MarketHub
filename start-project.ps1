$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

$bunExecutable = Join-Path $PSScriptRoot '.tools\bun-1.4.3\bun-windows-x64\bun.exe'
if (-not (Test-Path $bunExecutable)) {
    $bunExecutable = (Get-Command bun -ErrorAction Stop).Source
}
$bunVersion = & $bunExecutable --version
if ($bunVersion -ne '1.4.3') { throw "This project requires Bun 1.4.3. Found $bunVersion." }
$env:PATH = "$(Split-Path $bunExecutable);$env:PATH"

$dockerExecutable = Join-Path $env:ProgramFiles 'Docker\Docker\resources\bin\docker.exe'
if (-not (Test-Path $dockerExecutable)) {
    $dockerExecutable = (Get-Command docker -ErrorAction Stop).Source
}

if (-not (Test-Path .env)) {
    $projectEnv = Get-Content .env.example -Raw
    $localSecret = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
    $projectEnv = $projectEnv.Replace('change-me-to-a-long-random-string-at-least-32-chars', $localSecret)
    [IO.File]::WriteAllText((Join-Path $PSScriptRoot '.env'), $projectEnv)
}

& $bunExecutable install --frozen-lockfile
if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }

Write-Host 'Docker Desktop must be running. Starting local services...'
& $dockerExecutable compose up -d
if ($LASTEXITCODE -ne 0) { throw 'Open Docker Desktop, wait for the engine to start, then run this script again. A Windows restart is required after installing WSL.' }

$databaseReady = $false
for ($attempt = 0; $attempt -lt 30; $attempt++) {
    & $dockerExecutable compose exec -T postgres pg_isready -U app -d shop *> $null
    if ($LASTEXITCODE -eq 0) {
        $databaseReady = $true
        break
    }
    Start-Sleep -Seconds 2
}
if (-not $databaseReady) { throw 'PostgreSQL did not become ready. Check docker compose logs postgres.' }

# Seed only a new database; the seed script clears existing shopping data.
$publicTableCount = & $dockerExecutable compose exec -T postgres psql -U app -d shop -tAc "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public'"
if ($LASTEXITCODE -ne 0) { throw 'Could not inspect the local database.' }
$isNewDatabase = ($publicTableCount.Trim() -eq '0')

& $bunExecutable run db:migrate
if ($LASTEXITCODE -ne 0) { throw 'Database migration failed.' }
if ($isNewDatabase) {
    & $bunExecutable run db:seed
    if ($LASTEXITCODE -ne 0) { throw 'Initial database seed failed.' }
}

Write-Host 'Starting web, API and worker. Open http://localhost:3000 when Next.js is ready.'
& $bunExecutable run --bun dev
exit $LASTEXITCODE
