!include nsDialogs.nsh
!include LogicLib.nsh

Var EditionDialog
Var RadioFull
Var RadioMinimal
Var CheckDesktop
Var ChosenEdition
Var CreateDesktop
Var RamGB
Var CpuCores
Var RecTextMinimal
Var RecTextFull

; Custom Setup Type page: Minimal vs Full (with live hardware recommendation) + Desktop Shortcut checkbox
Page custom EditionSelectPageCreate EditionSelectPageLeave

Function DetectSystemSpecs
  ; Read total physical RAM via GlobalMemoryStatusEx (64-byte MEMORYSTATUSEX struct)
  System::Alloc 64
  Pop $1
  System::Call "*$1(i 64)"
  System::Call "kernel32::GlobalMemoryStatusEx(p r1)"
  System::Call "*$1(i, i, l .r2)"
  System::Free $1
  ; Convert bytes ($2) to GB: bytes / 1073741824 (approx / 1048576 / 1024)
  System::Int64Op $2 / 1073741824
  Pop $RamGB
  ${If} $RamGB < 1
    StrCpy $RamGB "1"
  ${EndIf}

  ; Read CPU logical processor count via GetSystemInfo (dwNumberOfProcessors at offset 20 in 36-byte struct)
  System::Alloc 48
  Pop $1
  System::Call "kernel32::GetSystemInfo(p r1)"
  System::Call "*$1(i, i, i, p, p, p, i .r3)"
  System::Free $1
  StrCpy $CpuCores $3
  ${If} $CpuCores < 1
    StrCpy $CpuCores "1"
  ${EndIf}
FunctionEnd

Function EditionSelectPageCreate
  Call DetectSystemSpecs

  ${If} $ChosenEdition == ""
    ${If} $RamGB <= 4
    ${OrIf} $CpuCores <= 2
      StrCpy $ChosenEdition "minimal"
    ${Else}
      StrCpy $ChosenEdition "full"
    ${EndIf}
  ${EndIf}

  ${If} $CreateDesktop == ""
    StrCpy $CreateDesktop "1"
  ${EndIf}

  ${If} $RamGB <= 4
  ${OrIf} $CpuCores <= 2
    StrCpy $RecTextMinimal "Minimal Edition (Recommended for your PC)"
    StrCpy $RecTextFull "Full Edition"
  ${Else}
    StrCpy $RecTextMinimal "Minimal Edition (Best for Low-End PCs / <= 4 GB RAM)"
    StrCpy $RecTextFull "Full Edition (Recommended for your PC)"
  ${EndIf}

  nsDialogs::Create 1018
  Pop $EditionDialog
  ${If} $EditionDialog == error
    Abort
  ${EndIf}

  ${NSD_CreateLabel} 0 0 100% 22u "Detected System Specs: $RamGB GB RAM, $CpuCores CPU Cores. Choose your setup type (Speed, Security & Privacy are always prioritized):"
  Pop $0

  ${NSD_CreateRadioButton} 10u 26u 95% 16u "$RecTextMinimal"
  Pop $RadioMinimal
  ${NSD_CreateLabel} 24u 42u 90% 24u "Limits RAM-heavy features (90s tab sleep, max 4 active tabs in RAM, no blur/wallpapers, no background Mesh) while keeping Kattabomman, Incursion Alert & Ad Ghosting ON."
  Pop $0

  ${NSD_CreateRadioButton} 10u 70u 95% 16u "$RecTextFull"
  Pop $RadioFull
  ${NSD_CreateLabel} 24u 86u 90% 22u "Enables all features including Split View, AI Summary, LAN/Wi-Fi Mesh Hub, glass effects, and larger tab memory capacity."
  Pop $0

  ${NSD_CreateCheckbox} 10u 114u 95% 16u "Create a Desktop shortcut for .BROWSER"
  Pop $CheckDesktop
  ${If} $CreateDesktop == "1"
    ${NSD_Check} $CheckDesktop
  ${EndIf}

  ${If} $ChosenEdition == "minimal"
    ${NSD_Check} $RadioMinimal
  ${Else}
    ${NSD_Check} $RadioFull
  ${EndIf}

  nsDialogs::Show
FunctionEnd

Function EditionSelectPageLeave
  ${NSD_GetState} $RadioMinimal $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $ChosenEdition "minimal"
  ${Else}
    StrCpy $ChosenEdition "full"
  ${EndIf}

  ${NSD_GetState} $CheckDesktop $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $CreateDesktop "1"
  ${Else}
    StrCpy $CreateDesktop "0"
  ${EndIf}
FunctionEnd

!macro customInstall
  ${IfNot} ${Silent}
    FileOpen $0 "$INSTDIR\edition.json" w
    ${If} $ChosenEdition == "minimal"
      FileWrite $0 '{"edition":"minimal"}'
    ${Else}
      FileWrite $0 '{"edition":"full"}'
    ${EndIf}
    FileClose $0

    ${If} $CreateDesktop == "1"
      CreateShortCut "$DESKTOP\.BROWSER.lnk" "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
    ${EndIf}
  ${EndIf}
!macroend

!macro customUnInstall
  ${IfNot} ${Silent}
    Delete "$DESKTOP\.BROWSER.lnk"
  ${EndIf}
!macroend
