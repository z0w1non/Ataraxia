using System;
using System.Diagnostics;
using System.Runtime.InteropServices;

internal static class ConsoleVisibilityProbe {
    [DllImport("kernel32.dll")] static extern IntPtr GetConsoleWindow();
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    static int Main(string[] args) {
        var console = GetConsoleWindow();
        Console.WriteLine("console=" + (console != IntPtr.Zero) + ",visible=" + IsWindowVisible(console));
        if (args.Length == 1 && args[0] == "nested") return 7;
        Console.WriteLine("argument=" + (args.Length == 0 ? "" : args[0]));
        var child = Process.Start(new ProcessStartInfo {
            FileName = Process.GetCurrentProcess().MainModule.FileName,
            Arguments = "nested", UseShellExecute = false
        });
        child.WaitForExit();
        Console.Error.WriteLine("probe-stderr");
        return child.ExitCode;
    }
}
