@echo off
chcp 65001 >nul
title Raccourci Bureau - Etudes Lignes MT-BT (Logo SRM)
echo.
echo  Creation du raccourci Bureau avec le logo SRM-TTA...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$desktop=[Environment]::GetFolderPath('Desktop'); $s=(New-Object -ComObject WScript.Shell).CreateShortcut($desktop + '\Etudes Lignes MT-BT.lnk'); $s.TargetPath='%~dp0index.html'; $s.WorkingDirectory='%~dp0'; $s.IconLocation='%~dp0favicon.ico,0'; $s.Description='SRM TTA - Etudes Lignes MT-BT'; $s.Save()"
if errorlevel 1 (
  echo  Echec : creez le raccourci manuellement - voir README.md
) else (
  echo  OK : raccourci cree sur le Bureau avec l'icone du logo SRM.
)
echo.
pause
