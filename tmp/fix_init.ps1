$p = 'c:\Users\jbati\AntiGravity\projeto-fila\.claude\worktrees\loving-franklin\functions\index.js'
$c = Get-Content $p
$c[12] = 'initializeApp();'
$c | Set-Content $p
