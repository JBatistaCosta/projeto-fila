$p = 'c:\Users\jbati\AntiGravity\projeto-fila\.claude\worktrees\loving-franklin\public\css\global.css'
$c = Get-Content $p
$c[65] = '}'
$c | Set-Content $p
