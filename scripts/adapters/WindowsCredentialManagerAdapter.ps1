Set-StrictMode -Version Latest

function Initialize-AtaraxiaWindowsCredentialManager {
    if($env:OS -cne 'Windows_NT'){throw 'MCP credentials require the Windows Credential Manager.'}
    if('Ataraxia.Security.WindowsCredentialManager' -as [type]){return}
    Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Security;
using System.Text;

namespace Ataraxia.Security {
    public static class WindowsCredentialManager {
        private const uint Generic = 1;
        private const uint LocalMachine = 2;
        private const int NotFound = 1168;
        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        private struct NativeCredential {
            public uint Flags; public uint Type; public string TargetName; public string Comment;
            public System.Runtime.InteropServices.ComTypes.FILETIME LastWritten;
            public uint CredentialBlobSize; public IntPtr CredentialBlob;
            public uint Persist; public uint AttributeCount; public IntPtr Attributes;
            public string TargetAlias; public string UserName;
        }
        [DllImport("advapi32.dll", EntryPoint="CredReadW", CharSet=CharSet.Unicode, SetLastError=true)]
        private static extern bool CredRead(string target, uint type, uint flags, out IntPtr credential);
        [DllImport("advapi32.dll", EntryPoint="CredWriteW", CharSet=CharSet.Unicode, SetLastError=true)]
        private static extern bool CredWrite(ref NativeCredential credential, uint flags);
        [DllImport("advapi32.dll", EntryPoint="CredDeleteW", CharSet=CharSet.Unicode, SetLastError=true)]
        private static extern bool CredDelete(string target, uint type, uint flags);
        [DllImport("advapi32.dll", SetLastError=false)] private static extern void CredFree(IntPtr buffer);

        public static string Read(string target) {
            IntPtr pointer;
            if (!CredRead(target, Generic, 0, out pointer)) {
                int error=Marshal.GetLastWin32Error(); if(error==NotFound) return null; throw new Win32Exception(error);
            }
            try {
                NativeCredential value=(NativeCredential)Marshal.PtrToStructure(pointer, typeof(NativeCredential));
                if(value.CredentialBlobSize>4096) throw new InvalidOperationException("Stored MCP credential exceeds its size limit.");
                byte[] bytes=new byte[(int)value.CredentialBlobSize]; Marshal.Copy(value.CredentialBlob, bytes, 0, bytes.Length);
                try { return Encoding.ASCII.GetString(bytes); } finally { Array.Clear(bytes,0,bytes.Length); }
            } finally { CredFree(pointer); }
        }
        public static void Write(string target, string token) {
            byte[] bytes=Encoding.ASCII.GetBytes(token);
            if(bytes.Length==0 || bytes.Length>4096) throw new ArgumentOutOfRangeException("token");
            IntPtr blob=Marshal.AllocHGlobal(bytes.Length);
            try {
                Marshal.Copy(bytes,0,blob,bytes.Length);
                NativeCredential value=new NativeCredential(); value.Type=Generic; value.TargetName=target;
                value.CredentialBlobSize=(uint)bytes.Length; value.CredentialBlob=blob; value.Persist=LocalMachine;
                value.UserName=Environment.UserName; value.Comment="Ataraxia MCP bearer credential";
                if(!CredWrite(ref value,0)) throw new Win32Exception(Marshal.GetLastWin32Error());
            } finally { Marshal.Copy(new byte[bytes.Length],0,blob,bytes.Length); Marshal.FreeHGlobal(blob); Array.Clear(bytes,0,bytes.Length); }
        }
        public static void Delete(string target) {
            if(!CredDelete(target,Generic,0)) { int error=Marshal.GetLastWin32Error(); if(error!=NotFound) throw new Win32Exception(error); }
        }
    }
}
'@ -ErrorAction Stop
}

function New-AtaraxiaWindowsMcpCredentialVault {
    Initialize-AtaraxiaWindowsCredentialManager
    return [pscustomobject]@{
        read={param($Target)[Ataraxia.Security.WindowsCredentialManager]::Read([string]$Target)}.GetNewClosure()
        write={param($Target,$Token)[Ataraxia.Security.WindowsCredentialManager]::Write([string]$Target,[string]$Token)}.GetNewClosure()
        delete={param($Target)[Ataraxia.Security.WindowsCredentialManager]::Delete([string]$Target)}.GetNewClosure()
    }
}
