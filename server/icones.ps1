# Cree une icone par application sur le Bureau et dans le menu Demarrer.
# La premiere erreur arrete tout, pour ne jamais annoncer un faux succes.
$ErrorActionPreference = 'Stop'
$noms = [ordered]@{ client = 'Teranga Food'; restaurant = 'Teranga Food Restaurant'; livreur = 'Teranga Food Livreur'; admin = 'Teranga Food Administration' }
$menu = Join-Path ([Environment]::GetFolderPath('Programs')) 'Teranga Food'
[void](New-Item -ItemType Directory -Force -Path $menu)
$systeme = New-Object -ComObject WScript.Shell
foreach ($lieu in [Environment]::GetFolderPath('Desktop'), $menu) {
  foreach ($a in $noms.Keys) {
    $r = $systeme.CreateShortcut((Join-Path $lieu ($noms[$a] + '.lnk')))
    $r.TargetPath = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
    $r.Arguments = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + (Join-Path $PSScriptRoot 'application.ps1') + '" -Application ' + $a
    $r.WorkingDirectory = $PSScriptRoot
    $r.IconLocation = (Join-Path $PSScriptRoot "icones\$a.ico") + ',0'
    $r.WindowStyle = 7
    $r.Save()
  }
}
