using System;
using System.ComponentModel;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Security.Principal;
using System.Text;

public static class AtaraxiaProcessToken {
    [DllImport("kernel32.dll", SetLastError=true)] static extern IntPtr OpenProcess(uint access, bool inherit, int id);
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)] static extern bool QueryFullProcessImageName(IntPtr process, uint flags, StringBuilder name, ref int size);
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

    public static int[] Read(int id, out string imagePath) {
        IntPtr process = OpenProcess(0x1000, false, id);
        if (process == IntPtr.Zero) throw new Win32Exception(Marshal.GetLastWin32Error());
        IntPtr token = IntPtr.Zero;
        try {
            int capacity = 32768;
            StringBuilder image = new StringBuilder(capacity);
            if (!QueryFullProcessImageName(process, 0, image, ref capacity)) throw new Win32Exception(Marshal.GetLastWin32Error());
            imagePath = image.ToString();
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
public static class NativePickerWindows {
    private delegate bool EnumProc(IntPtr window, IntPtr parameter);
    [DllImport("user32.dll")] private static extern bool EnumWindows(EnumProc callback, IntPtr parameter);
    [DllImport("user32.dll")] private static extern bool EnumChildWindows(IntPtr parent, EnumProc callback, IntPtr parameter);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] private static extern int GetWindowText(IntPtr window, StringBuilder text, int count);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] private static extern int GetClassName(IntPtr window, StringBuilder text, int count);
    [DllImport("user32.dll", SetLastError=true)] private static extern bool PostMessage(IntPtr window, uint message, IntPtr wParam, IntPtr lParam);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] private static extern IntPtr SendMessageTimeout(
        IntPtr window, uint message, IntPtr wParam, StringBuilder lParam, uint flags, uint timeout, out IntPtr result);
    public static bool ClickButton(IntPtr parent, string label) {
        IntPtr found = IntPtr.Zero;
        EnumChildWindows(parent, (window, unused) => {
            var cls = new StringBuilder(128);
            GetClassName(window, cls, cls.Capacity);
            if (cls.ToString() != "Button") return true;
            var text = new StringBuilder(256);
            IntPtr result;
            if (SendMessageTimeout(window, 0x000D, new IntPtr(text.Capacity), text, 2, 500, out result) != IntPtr.Zero
                && text.ToString().Replace("&", "") == label) { found = window; return false; }
            return true;
        }, IntPtr.Zero);
        return found != IntPtr.Zero && PostMessage(found, 0x00F5, IntPtr.Zero, IntPtr.Zero);
    }
    public static bool Act(IntPtr window, bool select) {
        return PostMessage(window, 0x0111, new IntPtr(select ? 1 : 2), IntPtr.Zero);
    }
    public static bool Close(IntPtr window) {
        return PostMessage(window, 0x0010, IntPtr.Zero, IntPtr.Zero);
    }
    public static bool Key(IntPtr window, int key) {
        return PostMessage(window, 0x0100, new IntPtr(key), IntPtr.Zero)
            && PostMessage(window, 0x0101, new IntPtr(key), IntPtr.Zero);
    }
    public static IntPtr Find(int processId, string title) {
        IntPtr found = IntPtr.Zero;
        EnumWindows((window, unused) => {
            uint owner;
            GetWindowThreadProcessId(window, out owner);
            if (owner != processId || !IsWindowVisible(window)) return true;
            var text = new StringBuilder(512);
            var cls = new StringBuilder(128);
            GetWindowText(window, text, text.Capacity);
            GetClassName(window, cls, cls.Capacity);
            if (text.ToString() == title && cls.ToString() == "#32770") { found = window; return false; }
            return true;
        }, IntPtr.Zero);
        return found;
    }
}
