$p = 'c:\Users\jbati\AntiGravity\projeto-fila\.claude\worktrees\loving-franklin\public\uiadmin\modals.js'
$c = Get-Content $p
$c[0..839] | Set-Content $p
