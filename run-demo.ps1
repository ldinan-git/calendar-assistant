<#
.SYNOPSIS
    Runs the calendar-agent demo: checks what it needs, installs packages the first time, and starts it.

.DESCRIPTION
    Run this from the project folder (the one that contains package.json).

    What it does, in order:
      1. Checks that the project files are all here.
      2. Checks Node.js (18 or newer) and npm.
      3. Runs "npm install" if the packages are not installed yet.
      4. Looks for Ollama (optional) and says what the demo will use to read your rules.
      5. Checks the port is free, then starts the demo and opens your browser.

    It does not change anything outside this folder, and it needs no API key or account.

.PARAMETER Port
    Port to run on. Default 8788.

.PARAMETER NoOpen
    Do not open the browser automatically.

.PARAMETER Model
    Which Ollama model the demo should use (for example llama3.1). Default: the best match that is installed.

.PARAMETER PullModel
    Download the Ollama model first (about 5 GB the first time). Needs Ollama installed.

.PARAMETER SkipInstall
    Do not run "npm install" even if packages look missing.

.PARAMETER RunChecks
    Run the project's automated checks instead of starting the demo.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\run-demo.ps1

.EXAMPLE
    .\run-demo.ps1 -Port 8800 -NoOpen

.EXAMPLE
    .\run-demo.ps1 -PullModel -Model llama3.1
#>
[CmdletBinding()]
param(
    [int]$Port = 8788,
    [switch]$NoOpen,
    [string]$Model = "",
    [switch]$PullModel,
    [switch]$SkipInstall,
    [switch]$RunChecks
)

$ErrorActionPreference = "Stop"

function Write-Step($message) {
    Write-Host ""
    Write-Host "== $message" -ForegroundColor Cyan
}
function Write-Ok($message) {
    Write-Host "   [ok] $message" -ForegroundColor Green
}
function Write-Note($message) {
    Write-Host "   [..] $message" -ForegroundColor Yellow
}
function Stop-Demo($message, $fix) {
    Write-Host ""
    Write-Host "   [x] $message" -ForegroundColor Red
    if ($fix) {
        Write-Host "       $fix"
    }
    exit 1
}
function Test-PortFree([int]$p) {
    $listener = $null
    try {
        $listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $p)
        $listener.Start()
        return $true
    }
    catch {
        return $false
    }
    finally {
        if ($listener) { $listener.Stop() }
    }
}

Write-Host ""
Write-Host "calendar-agent demo" -ForegroundColor White

# ---------------------------------------------------------------- 1. project files
Write-Step "1/5  Checking the project folder"
Set-Location $PSScriptRoot
$required = @("package.json", "demo/run.mjs", "muse/server/agent.js", "dashboard/server/api.js", "connector/server.js", "muse.html")
foreach ($f in $required) {
    if (-not (Test-Path $f)) {
        Stop-Demo "A project file is missing: $f" "Run this script from the calendar-agent folder (the one with package.json in it). If the folder looks incomplete, or this is an older copy, download the project again."
    }
}
Write-Ok "Project files found in $PSScriptRoot"

# ---------------------------------------------------------------- 2. node and npm
Write-Step "2/5  Checking Node.js and npm"
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Stop-Demo "Node.js is not installed (or PowerShell cannot find it)." "Install the LTS version from https://nodejs.org, then CLOSE and REOPEN PowerShell and run this script again."
}
$nodeVersion = (& node --version).Trim()
$nodeMajor = 0
if ($nodeVersion -match '^v(\d+)\.') { $nodeMajor = [int]$Matches[1] }
if ($nodeMajor -lt 18) {
    Stop-Demo "Node.js $nodeVersion is too old. The demo needs version 18 or newer." "Install the current LTS from https://nodejs.org (the demo was tested on Node 22 and 24), then reopen PowerShell."
}
if ($nodeMajor -eq 19) {
    Write-Note "Node.js 19 is not supported by one of the packages (Vite). If you see errors, install the LTS version."
}
Write-Ok "Node.js $nodeVersion"

# On Windows, call npm.cmd so PowerShell's script-execution policy cannot block npm.ps1.
$npm = "npm"
if (Get-Command npm.cmd -ErrorAction SilentlyContinue) { $npm = "npm.cmd" }
if (-not (Get-Command $npm -ErrorAction SilentlyContinue)) {
    Stop-Demo "npm was not found." "npm comes with Node.js. Reinstall Node.js from https://nodejs.org and reopen PowerShell."
}
$npmVersion = (& $npm --version).Trim()
Write-Ok "npm $npmVersion"

# ---------------------------------------------------------------- 3. packages
Write-Step "3/5  Packages"
$installed = (Test-Path "node_modules/vite") -and (Test-Path "node_modules/express") -and (Test-Path "node_modules/@modelcontextprotocol/sdk")
if ($installed) {
    Write-Ok "Packages already installed"
}
elseif ($SkipInstall) {
    Stop-Demo "Packages are not installed, and -SkipInstall was given." "Run the script again without -SkipInstall."
}
else {
    Write-Note "Running 'npm install' (first run only). It downloads about 80 MB and takes about a minute."
    & $npm install
    if ($LASTEXITCODE -ne 0) {
        Stop-Demo "'npm install' failed." "Check your internet connection. On a work or school network npm may need a proxy setting. The messages above say what went wrong."
    }
    Write-Ok "Packages installed"
}

if ($RunChecks) {
    Write-Step "Running the automated checks (about 30 seconds)"
    & $npm run check:all
    exit $LASTEXITCODE
}

# ---------------------------------------------------------------- 4. ollama (optional)
Write-Step "4/5  Looking for Ollama (optional)"
$ollamaUrl = $env:OLLAMA_URL
if (-not $ollamaUrl) { $ollamaUrl = "http://localhost:11434" }
$ollamaCmd = Get-Command ollama -ErrorAction SilentlyContinue

if ($PullModel) {
    if (-not $ollamaCmd) {
        Stop-Demo "-PullModel needs Ollama, and it is not installed." "Install it from https://ollama.com, reopen PowerShell, and run again."
    }
    $pullName = $Model
    if (-not $pullName) { $pullName = "llama3.1" }
    Write-Note "Downloading $pullName with Ollama (about 5 GB the first time)..."
    & ollama pull $pullName
    if ($LASTEXITCODE -ne 0) {
        Stop-Demo "'ollama pull $pullName' failed." "Make sure the Ollama app is running, then try again."
    }
}

$running = $false
$models = @()
try {
    $tags = Invoke-RestMethod -Uri "$ollamaUrl/api/tags" -TimeoutSec 3 -ErrorAction Stop
    $running = $true
    if ($tags.models) { $models = @($tags.models | ForEach-Object { $_.name }) }
}
catch {
    $running = $false
}

if ($Model) { $env:OLLAMA_MODEL = $Model }

if ($running -and $models.Count -gt 0) {
    Write-Ok "Ollama is running. Installed models: $($models -join ', ')"
    if ($Model -and -not ($models | Where-Object { $_ -like "$Model*" })) {
        Write-Note "The model '$Model' is not installed. Run:  ollama pull $Model   (until then the demo uses its built-in fixtures)"
    }
}
elseif ($running) {
    Write-Note "Ollama is running but has no models. Run:  ollama pull llama3.1   (until then the demo uses its built-in fixtures)"
}
elseif ($ollamaCmd) {
    Write-Note "Ollama is installed but not running. Open the Ollama app, or run 'ollama serve' in another window."
    Write-Note "The demo works either way and notices Ollama within a few seconds of it starting."
}
else {
    Write-Note "Ollama is not installed. That is fine: the demo uses its built-in fixtures to read the rules you type."
    Write-Note "To use a real local AI for that step, install Ollama from https://ollama.com and run:  ollama pull llama3.1"
}

# ---------------------------------------------------------------- 5. start
Write-Step "5/5  Starting the demo"
if (-not (Test-PortFree $Port)) {
    Stop-Demo "Port $Port is already in use." "Another copy of the demo may still be running (press Ctrl+C in that window), or something else is using the port. To use a different port:  .\run-demo.ps1 -Port 8800"
}
$env:PORT = "$Port"
$npmArgs = @("run", "demo")
if ($NoOpen) { $npmArgs += @("--", "--no-open") }

Write-Host ""
Write-Host "   Muse will be at  http://localhost:$Port" -ForegroundColor White
Write-Host "   Press Ctrl+C in this window to stop the demo."
Write-Host ""
& $npm @npmArgs
exit $LASTEXITCODE
