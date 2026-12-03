# Creates "Planorwise.lnk" in the project folder: double-click it to start the
# app from source without a console window. To install Planorwise like a normal
# program instead, run "npm run dist" and use the setup file in dist\.
$root = Split-Path -Parent $PSScriptRoot
$exe = Join-Path $root 'node_modules\electron\dist\electron.exe'
if (-not (Test-Path $exe)) { Write-Error "Electron is not installed yet. Run 'npm install' first."; exit 1 }
$shell = New-Object -ComObject WScript.Shell
$path = Join-Path $root 'Planorwise.lnk'
$lnk = $shell.CreateShortcut($path)
$lnk.TargetPath = $exe
$lnk.Arguments = '"' + $root + '"'
$lnk.WorkingDirectory = $root
$lnk.IconLocation = (Join-Path $root 'assets\icon.ico') + ',0'
$lnk.Description = 'Planorwise'
$lnk.Save()
$old = Join-Path $root 'Focus Timer.lnk'
if (Test-Path $old) { Remove-Item $old }
Write-Output "Created: $path"
