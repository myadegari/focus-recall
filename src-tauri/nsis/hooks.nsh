; Installer hooks for the Tauri NSIS template.
;
; The template installs a LZMA-solid payload, so NSIS cannot measure how much room the app
; needs and the "Space required" line on the directory page would read 0. AddSize tells it:
; the release binary is ~4.6 MB and the uninstaller it writes adds ~0.2 MB.
!macro NSIS_HOOK_PREINSTALL
  AddSize 4800
!macroend

; Remove a leftover scheduled task from older versions that had a daily reminder.
; The current app creates no scheduled task (it deletes any leftover on start), so this
; hook only runs on a plain uninstall, never on an in-place update.
; If the task does not exist, schtasks reports an error and the uninstall simply continues.
!macro NSIS_HOOK_PREUNINSTALL
  ${If} $UpdateMode <> 1
    nsExec::ExecToLog 'schtasks.exe /Delete /F /TN "Focus Recall daily reminder"'
  ${EndIf}
!macroend
