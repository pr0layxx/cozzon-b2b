$ErrorActionPreference = 'Stop'
$backend = Join-Path $PSScriptRoot 'cozzon-b2b-backend'
$panel = Join-Path $PSScriptRoot 'cozzon-admin-panel'
$shop = Join-Path $PSScriptRoot 'cozzon-b2b-frontend'

function Run-Npm([string]$folder, [string[]]$arguments) {
    Push-Location $folder
    try {
        & npm.cmd @arguments
        if ($LASTEXITCODE -ne 0) { throw "npm $arguments failed in $folder" }
    } finally {
        Pop-Location
    }
}
if (!(Test-Path "$backend/.env")) { throw 'Configure the backend .env using the backend README first.' }
foreach ($project in $backend,$panel,$shop) {
    if (!(Test-Path "$project/node_modules")) { Run-Npm $project @('ci') }
}
# npm ci can replace the generated Prisma client with a stub while dist still exists.
$schema = Join-Path $backend 'prisma/schema.prisma'
$client = Join-Path $backend 'node_modules/.prisma/client'
$generatedSchema = Join-Path $client 'schema.prisma'
if (!(Test-Path "$client/default.js") -or !(Test-Path "$client/index.js") -or
    !(Test-Path $generatedSchema) -or
    (Get-Item $schema).LastWriteTimeUtc -gt (Get-Item $generatedSchema).LastWriteTimeUtc) {
    Run-Npm $backend @('run','db:generate')
}
# Rebuild a local service when its source or build inputs have changed.
function Build-IfNeeded([string]$project, [string]$entry, [string[]]$inputs) {
    $target = Join-Path $project $entry
    if (Test-Path -LiteralPath $target) {
        $built = (Get-Item -LiteralPath $target).LastWriteTimeUtc
        $newer = foreach ($inputName in $inputs) {
            $item = Join-Path $project $inputName
            if (Test-Path -LiteralPath $item) {
                Get-ChildItem -LiteralPath $item -Recurse -File | Where-Object { $_.LastWriteTimeUtc -gt $built } | Select-Object -First 1
            }
        }
        if (!$newer) { return }
    }
    Run-Npm $project @('run','build')
}
$inputs = @('src','package.json','package-lock.json','tsconfig.json')
if (!(Test-Path "$backend/dist/worker.js")) {
    Run-Npm $backend @('run','build')
} else {
    Build-IfNeeded $backend 'dist/server.js' ($inputs + 'prisma/schema.prisma')
}
foreach ($ui in $panel,$shop) {
    $index = Join-Path $ui 'dist/index.html'
    if ((Test-Path $index) -and !(Test-Path "$ui/dist/assets/*.js")) {
        Run-Npm $ui @('run','build')
    } else {
        Build-IfNeeded $ui 'dist/index.html' ($inputs + @('../cozzon-theme','index.html','vite.config.ts','public'))
    }
}
$node = (Get-Command node.exe).Source
Push-Location $backend
try {
    $port = & $node -e "const env=require('dotenv').parse(require('fs').readFileSync('.env')); if(env.NODE_ENV==='production')process.exit(1); console.log(Number(env.PORT||3000))"
    if ($LASTEXITCODE -ne 0 -or $port -notmatch '^[0-9]+$') { throw 'A local backend configuration is required.' }
} finally {
    Pop-Location
}
$ffmpegTools = Join-Path (Split-Path $PSScriptRoot) 'work/cozzon-ffmpeg-tools'
if (!$env:FFMPEG_PATH -and (Test-Path $ffmpegTools)) {
    $ffmpeg = Get-ChildItem $ffmpegTools -Filter 'ffmpeg*.exe' -Recurse | Select-Object -First 1
    if ($ffmpeg) { $env:FFMPEG_PATH = $ffmpeg.FullName }
}
$processes = @()
try {
    foreach ($portNumber in @([int]$port,5174,5175)) {
        if ([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port -contains $portNumber) {
            throw "Port $portNumber is already in use."
        }
    }
    $api = Start-Process -FilePath $node -WorkingDirectory $backend -ArgumentList 'dist/server.js' -PassThru -NoNewWindow
    $processes += $api
    for ($attempt=0; $attempt -lt 25; $attempt++) {
        if ($api.HasExited) { throw 'The API exited during startup. Check the backend configuration.' }
        try {
            $health = Invoke-RestMethod "http://127.0.0.1:$port/health/ready" -TimeoutSec 2
            if ($health.data.status -eq "ready") { break }
        } catch { Start-Sleep -Milliseconds 600 }
    }
    if ($health.data.status -ne "ready") { throw 'The database readiness check failed. Check MySQL.' }
    $processes += Start-Process -FilePath $node -WorkingDirectory $backend -ArgumentList 'dist/worker.js' -PassThru -NoNewWindow
    $previousTarget = $env:COZZON_API_TARGET
    try {
        $env:COZZON_API_TARGET = "http://127.0.0.1:$port"
        $processes += Start-Process -FilePath $node -WorkingDirectory $panel -ArgumentList 'node_modules/vite/bin/vite.js preview' -PassThru -NoNewWindow
        $processes += Start-Process -FilePath $node -WorkingDirectory $shop -ArgumentList 'node_modules/vite/bin/vite.js preview' -PassThru -NoNewWindow
    } finally {
        $env:COZZON_API_TARGET = $previousTarget
    }
    Write-Host 'Buyer storefront: http://127.0.0.1:5175'
    Write-Host 'Open http://127.0.0.1:5174 in your browser. Press Ctrl+C here to stop the local workspace.'
    while ($true) {
        Start-Sleep -Seconds 2
        foreach ($process in $processes) {
            if ($process.HasExited) { throw "A local service exited with code $($process.ExitCode)." }
        }
    }
} finally {
    foreach ($process in $processes) {
        if (!$process.HasExited) { Stop-Process -Id $process.Id }
    }
}
