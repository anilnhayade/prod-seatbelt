# Render from the repo root: vhs docs/demo.tape
# Requires vhs, ttyd, and ffmpeg.

Output docs/demo.gif

Set Shell "bash"
Set FontSize 18
Set Width 1100
Set Height 680
Set Padding 24
Set Theme "Catppuccin Mocha"
Set TypingSpeed 30ms
Set Framerate 12

Hide
Type "npm run build >/dev/null && clear"
Enter
Sleep 3s
Show

Type "node dist/cli/bundle.js demo --pace"
Enter
Sleep 30s
