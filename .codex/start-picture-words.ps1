$ErrorActionPreference = 'Stop'

$pictureWordsProjectRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$pictureWordsUrl = 'http://127.0.0.1:5173/'
$pictureWordsViteScript = Join-Path $pictureWordsProjectRoot 'node_modules\vite\bin\vite.js'

function Test-PictureWordsPage {
  try {
    $pictureWordsResponse = Invoke-WebRequest -Uri $pictureWordsUrl -UseBasicParsing -TimeoutSec 2
    return $pictureWordsResponse.StatusCode -eq 200 -and $pictureWordsResponse.Content -match '<title>[^<]*Picture Words</title>'
  } catch {
    return $false
  }
}

if (Test-PictureWordsPage) {
  exit 0
}

$pictureWordsPort = Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($pictureWordsPort) {
  throw 'Port 5173 is already in use by another application.'
}

if (-not (Test-Path -LiteralPath $pictureWordsViteScript)) {
  throw 'Vite was not found. Install the project dependencies first.'
}

$pictureWordsNodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
$pictureWordsNodeExecutable = if ($pictureWordsNodeCommand) {
  $pictureWordsNodeCommand.Source
} else {
  Join-Path $env:USERPROFILE '.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe'
}

if (-not (Test-Path -LiteralPath $pictureWordsNodeExecutable)) {
  throw 'Node.js was not found. Picture Words cannot start automatically.'
}

$pictureWordsProcess = Start-Process -FilePath $pictureWordsNodeExecutable -ArgumentList @(
  $pictureWordsViteScript,
  '--host',
  '127.0.0.1',
  '--port',
  '5173'
) -WorkingDirectory $pictureWordsProjectRoot -WindowStyle Hidden -PassThru

for ($pictureWordsAttempt = 0; $pictureWordsAttempt -lt 20; $pictureWordsAttempt++) {
  Start-Sleep -Milliseconds 250
  if ($pictureWordsProcess.HasExited) {
    throw 'The Picture Words process exited during startup.'
  }
  if (Test-PictureWordsPage) {
    exit 0
  }
}

throw 'Picture Words timed out during startup. Check port 5173 and the project dependencies.'
