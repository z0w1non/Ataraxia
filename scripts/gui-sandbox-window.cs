using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

// 接続先のウィンドウを入力デスクトップに表示しない。デスクトップの切替は行わない。
public static class AtaraxiaSandboxWindow
{
    private delegate bool WindowCallback(IntPtr window, IntPtr state);
    [StructLayout(LayoutKind.Sequential)]
    private struct WindowRect { public int Left, Top, Right, Bottom; }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct StartupInfo
    {
        public int cb;
        public string lpReserved;
        public string lpDesktop;
        public string lpTitle;
        public int dwX, dwY, dwXSize, dwYSize, dwXCountChars, dwYCountChars;
        public int dwFillAttribute, dwFlags;
        public short wShowWindow, cbReserved2;
        public IntPtr lpReserved2, hStdInput, hStdOutput, hStdError;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct ProcessInfo
    {
        public IntPtr hProcess, hThread;
        public int dwProcessId, dwThreadId;
    }

    [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr CreateDesktopW(string name, IntPtr device, IntPtr devMode,
        int flags, uint access, IntPtr security);
    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool CloseDesktop(IntPtr desktop);
    [DllImport("user32.dll", SetLastError = true)]
    private static extern IntPtr GetThreadDesktop(uint threadId);
    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool SetThreadDesktop(IntPtr desktop);
    [DllImport("kernel32.dll")]
    private static extern uint GetCurrentThreadId();
    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool EnumDesktopWindows(IntPtr desktop, WindowCallback callback, IntPtr state);
    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr window, out uint processId);
    [DllImport("user32.dll")]
    private static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")]
    private static extern IntPtr GetWindow(IntPtr window, uint command);
    [DllImport("user32.dll", EntryPoint = "GetWindowLongW")]
    private static extern int GetWindowLong(IntPtr window, int index);
    [DllImport("user32.dll")]
    private static extern bool GetWindowRect(IntPtr window, out WindowRect rect);
    [DllImport("user32.dll")]
    private static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")]
    private static extern bool ShowWindowAsync(IntPtr window, int command);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool CreateProcessW(string application, StringBuilder commandLine, IntPtr processAttributes,
        IntPtr threadAttributes, bool inheritHandles, uint flags, IntPtr environment, string directory,
        ref StartupInfo startup, out ProcessInfo process);
    [DllImport("kernel32.dll")]
    private static extern bool CloseHandle(IntPtr handle);

    public static void ConnectMinimized(string executable, string sandboxId)
    {
        // PowerShell のスレッドにデスクトップの関連付けを残さない。
        Exception failure = null;
        Thread worker = new Thread(delegate()
        {
            try { ConnectOnWorker(executable, sandboxId); }
            catch (Exception error) { failure = error; }
        });
        worker.Start();
        worker.Join();
        if (failure != null) throw new InvalidOperationException(failure.Message, failure);
    }

    private static void ConnectOnWorker(string executable, string sandboxId)
    {
        Guid parsed;
        if (!Guid.TryParseExact(sandboxId, "D", out parsed) || String.IsNullOrEmpty(executable)
            || executable.Contains("\""))
            throw new ArgumentException("Sandboxの接続引数が不正です。");

        string name = "AtaraxiaSandbox-" + Guid.NewGuid().ToString("N");
        string desktopName = "WinSta0\\" + name;
        IntPtr original = GetThreadDesktop(GetCurrentThreadId());
        if (original == IntPtr.Zero) throw new InvalidOperationException("SANDBOX_VIEWER_DESKTOP_FAILED",
            new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error()));
        IntPtr desktop = CreateDesktopW(name, IntPtr.Zero, IntPtr.Zero, 0, 0x000F01FF, IntPtr.Zero);
        if (desktop == IntPtr.Zero) throw new InvalidOperationException("SANDBOX_VIEWER_DESKTOP_FAILED",
            new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error()));
        try
        {
            if (!SetThreadDesktop(original)) throw new InvalidOperationException("SANDBOX_VIEWER_DESKTOP_FAILED",
                new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error()));
            StartupInfo startup = new StartupInfo();
            startup.cb = Marshal.SizeOf(typeof(StartupInfo));
            startup.lpDesktop = desktopName;
            startup.dwFlags = 1; // STARTF_USESHOWWINDOW
            startup.wShowWindow = 7; // SW_SHOWMINNOACTIVE
            ProcessInfo process;
            // CREATE_NO_WINDOW は CLI のコンソール表示も抑止する。
            StringBuilder command = new StringBuilder("\"" + executable + "\" connect --id " + parsed.ToString("D") + " --raw");
            if (!CreateProcessW(executable, command,
                IntPtr.Zero, IntPtr.Zero, false, 0x08000000, IntPtr.Zero, null, ref startup, out process))
                throw new InvalidOperationException("SANDBOX_VIEWER_CONNECT_FAILED");
            CloseHandle(process.hThread);
            CloseHandle(process.hProcess);

            Stopwatch elapsed = Stopwatch.StartNew();
            while (elapsed.ElapsedMilliseconds < 25000)
            {
                IntPtr viewer = IntPtr.Zero;
                int primaryWindowCount = 0;
                IntPtr primaryWindow = IntPtr.Zero;
                bool enumerated = EnumDesktopWindows(desktop, delegate(IntPtr window, IntPtr state)
                {
                    uint id;
                    GetWindowThreadProcessId(window, out id);
                    if (!IsWindowVisible(window)) return true;
                    try
                    {
                        using (Process candidate = Process.GetProcessById((int)id))
                        {
                            if (String.Equals(candidate.ProcessName, "WindowsSandboxRemoteSession",
                                StringComparison.OrdinalIgnoreCase))
                            {
                                // 分離デスクトップ上の通常の主ウィンドウだけを候補にする。
                                if (GetWindow(window, 4) == IntPtr.Zero && (GetWindowLong(window, -20) & 0x80) == 0)
                                {
                                    WindowRect rect;
                                    bool sized = GetWindowRect(window, out rect) && rect.Right - rect.Left >= 100 && rect.Bottom - rect.Top >= 100;
                                    bool caption = (GetWindowLong(window, -16) & 0x00C00000) == 0x00C00000;
                                    if (sized && caption) { primaryWindow = window; primaryWindowCount++; }
                                }
                            }
                        }
                    }
                    catch (ArgumentException) { }
                    catch (InvalidOperationException) { }
                    return true;
                }, IntPtr.Zero);
                if (!enumerated)
                {
                    int error = Marshal.GetLastWin32Error();
                    if (error == 0) { Thread.Sleep(250); continue; }
                    throw new InvalidOperationException("SANDBOX_VIEWER_ENUM_FAILED_" + error);
                }
                if (primaryWindowCount > 1) throw new InvalidOperationException("SANDBOX_VIEWER_AMBIGUOUS");
                if (primaryWindowCount == 1)
                {
                    viewer = primaryWindow;
                    // SW_SHOWMINNOACTIVE はウィンドウをアクティブ化しない。
                    if (!IsIconic(viewer) && !ShowWindowAsync(viewer, 7))
                        throw new InvalidOperationException("SANDBOX_VIEWER_MINIMIZE_FAILED");
                    for (int i = 0; i < 50; i++)
                    {
                        if (IsIconic(viewer)) return;
                        Thread.Sleep(100);
                    }
                    throw new InvalidOperationException("SANDBOX_VIEWER_MINIMIZE_FAILED");
                }
                Thread.Sleep(250);
            }
            throw new InvalidOperationException("SANDBOX_VIEWER_NOT_FOUND");
        }
        finally { CloseDesktop(desktop); }
    }
}
