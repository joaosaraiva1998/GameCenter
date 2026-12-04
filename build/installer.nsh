; Remembers the language picked in the installer, so Game Hub opens in it on first run.
!macro customInstall
  WriteRegStr HKCU "Software\Game Hub" "Language" "$LANGUAGE"
!macroend
