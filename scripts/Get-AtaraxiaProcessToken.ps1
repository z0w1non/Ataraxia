param([Parameter(Mandatory)][ValidateRange(1, 2147483647)][int]$ProcessId)

$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Security.Principal;

public static class AtaraxiaProcessToken {
    [DllImport("kernel32.dll", SetLastError=true)] static extern IntPtr OpenProcess(uint access, bool inherit, int id);
    [DllImport("advapi32.dll", SetLastError=true)] static extern bool OpenProcessToken(IntPtr process, uint access, out IntPtr token);
    [DllImport("advapi32.dll", SetLastError=true)] static extern bool GetTokenInformation(IntPtr token, int kind, IntPtr data, int length, out int required);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);

    static IntPtr ReadTokenInformation(IntPtr token, int kind) {
        int size;
        GetTokenInformation(token, kind, IntPtr.Zero, 0, out size);
        if (size <= 0) throw new Win32Exception(Marshal.GetLastWin32Error());
        IntPtr buffer = Marshal.AllocHGlobal(size);
        if (!GetTokenInformation(token, kind, buffer, size, out size)) {
            int error = Marshal.GetLastWin32Error();
            Marshal.FreeHGlobal(buffer);
            throw new Win32Exception(error);
        }
        return buffer;
    }

    public static int[] Read(int id) {
        IntPtr process = OpenProcess(0x1000, false, id);
        if (process == IntPtr.Zero) throw new Win32Exception(Marshal.GetLastWin32Error());
        IntPtr token = IntPtr.Zero;
        try {
            if (!OpenProcessToken(process, 0x0008, out token)) throw new Win32Exception(Marshal.GetLastWin32Error());
            IntPtr elevation = ReadTokenInformation(token, 20);
            int elevated;
            try { elevated = Marshal.ReadInt32(elevation); } finally { Marshal.FreeHGlobal(elevation); }
            IntPtr label = ReadTokenInformation(token, 25);
            int integrity;
            try {
                string sid = new SecurityIdentifier(Marshal.ReadIntPtr(label)).Value;
                integrity = Int32.Parse(sid.Substring(sid.LastIndexOf('-') + 1));
            } finally { Marshal.FreeHGlobal(label); }
            return new int[] { elevated, integrity, Process.GetProcessById(id).SessionId };
        } finally {
            if (token != IntPtr.Zero) CloseHandle(token);
            CloseHandle(process);
        }
    }
}
'@
$values = [AtaraxiaProcessToken]::Read($ProcessId)
@{ processId = $ProcessId; elevated = [bool]$values[0]; integrityRid = $values[1];
   sessionId = $values[2]; observerSessionId = (Get-Process -Id $PID).SessionId } | ConvertTo-Json -Compress
