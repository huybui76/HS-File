Unicode true
!include "MUI2.nsh"
Name "HS File 0.5.25 · Windows x64"
OutFile "..\..\outputs\HS-File-0.5.25-Windows-x64-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\HS File"
RequestExecutionLevel user
SetCompressor zlib
BrandingText "HS File 0.5.25"
Icon "app\icon.ico"
UninstallIcon "app\icon.ico"
VIProductVersion "0.5.25.0"
VIAddVersionKey "ProductName" "HS File"
VIAddVersionKey "FileDescription" "HS File Windows x64 Setup"
VIAddVersionKey "FileVersion" "0.5.25"
VIAddVersionKey "LegalCopyright" "HS File"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\HS File.exe"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Vietnamese"
Section "HS File"
 SetOutPath "$INSTDIR"
 File /r "dist\*.*"
 WriteUninstaller "$INSTDIR\Uninstall.exe"
 CreateShortcut "$DESKTOP\HS File.lnk" "$INSTDIR\HS File.exe" "" "$INSTDIR\resources\app\icon.ico"
 CreateShortcut "$SMPROGRAMS\HS File.lnk" "$INSTDIR\HS File.exe" "" "$INSTDIR\resources\app\icon.ico"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\HSFile" "DisplayName" "HS File"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\HSFile" "DisplayVersion" "0.5.25"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\HSFile" "DisplayIcon" "$INSTDIR\resources\app\icon.ico"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\HSFile" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd
Section "Uninstall"
 Delete "$DESKTOP\HS File.lnk"
 Delete "$SMPROGRAMS\HS File.lnk"
 DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\HSFile"
 !include "remove.nsh"
 Delete "$INSTDIR\Uninstall.exe"
 RMDir "$INSTDIR"
SectionEnd
