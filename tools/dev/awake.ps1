# Asks Windows not to turn the display off while GPU jobs run (display-off suspends this laptop's GPU).
# Process-scoped: changes no settings, simulates no input, ends with the process or after 10 h.
Add-Type -Namespace W -Name P -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint f);'
$end = (Get-Date).AddHours(10); $f = [uint32]2147483651
while ((Get-Date) -lt $end) { [void][W.P]::SetThreadExecutionState($f); Start-Sleep 60 }
