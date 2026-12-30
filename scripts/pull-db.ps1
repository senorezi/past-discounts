# Copies the server's private database to this PC, then rebuilds the local public one, so
# `npm run dev` shows the same data as the live site. The server holds the main copy; this
# PC only receives. Reads the server, never changes its data.
#
# From the project folder, in PowerShell 7:  .\scripts\pull-db.ps1
#
# Needs both databases' addresses in ingest/.env (see docs/discount-tracker.md, "Setting up Postgres
# on the PC"). They're replaced whole, so it only accepts databases on this PC.
# Needs the `discount-tracker` SSH alias too.
param([string]$Server = "discount-tracker")
$ErrorActionPreference = "Stop"
$PSNativeCommandUseErrorActionPreference = $true

$root = Split-Path -Parent $PSScriptRoot
$tracker = Join-Path $root ".venv\Scripts\tracker.exe"

function Get-Address([string]$Name) {
    $file = Join-Path $root "ingest\.env"
    $line = if (Test-Path $file) { Get-Content $file } else { $null }
    $line = $line | Where-Object { $_ -match "^\s*$Name\s*=\s*\S" } | Select-Object -Last 1
    if (-not $line) { throw "$Name isn't set in ingest/.env (see docs/discount-tracker.md, Setting up Postgres on the PC): nothing was changed" }
    $url = ($line -split "=", 2)[1].Trim()
    # This replaces a whole database, so only ever one on this PC.
    if ($url -notmatch "^postgres(ql)?://([^@/?]*@)?(localhost|127\.0\.0\.1)(:\d+)?/\w+$") {
        throw "$Name in ingest/.env isn't a database on this PC: nothing was changed"
    }
    return $url
}

$private = Get-Address "TRACKER_PRIVATE_DATABASE_URL"
$null = Get-Address "TRACKER_PUBLIC_DATABASE_URL" # `tracker publish` below fills it

# The download holds your full emails, so it's deleted even after a failure.
$dump = New-TemporaryFile
try {
    Write-Host "Downloading the server's database..."
    ssh $Server "cd / && sudo -u tracker pg_dump --host=/run/postgresql --format=custom --no-owner --no-privileges discounts_private" > $dump.FullName
    Write-Host "Replacing this PC's copy..."
    # One transaction: if anything fails, the PC keeps the copy it had.
    & "C:\Program Files\PostgreSQL\18\bin\pg_restore.exe" --clean --if-exists --no-owner --no-privileges --no-comments --single-transaction --dbname=$private $dump.FullName
} finally {
    Remove-Item $dump.FullName
}
Push-Location $root
try {
    & $tracker migrate # the code here may be newer than the server's
    & $tracker publish
} finally { Pop-Location }
