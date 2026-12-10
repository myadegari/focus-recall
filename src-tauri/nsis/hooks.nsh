; Installer hooks for the Tauri NSIS template.
;
; The template installs a LZMA-solid payload, so NSIS cannot measure how much room the app
; needs and the "Space required" line on the directory page would read 0. AddSize tells it:
; the release binary is ~4.5 MB and the uninstaller it writes adds ~0.2 MB.
!macro NSIS_HOOK_PREINSTALL
  AddSize 4800
!macroend

; Remove the daily reminder task. The app creates it with schtasks (see reminders.rs),
; so the uninstaller must delete it too, or Windows keeps a task that points at a deleted exe.
; Skip this on an in-place update: the new install re-creates the task on its next start.
; If the task does not exist, schtasks reports an error and the uninstall simply continues.
!macro NSIS_HOOK_PREUNINSTALL
  ${If} $UpdateMode <> 1
    nsExec::ExecToLog 'schtasks.exe /Delete /F /TN "Focus Recall daily reminder"'
  ${EndIf}
!macroend
