using System;
using System.ComponentModel;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

// コンソールを必要とする一式実行ファイルに非表示コンソールを継承させる。
internal static class HiddenConsoleLauncher
{
    static volatile bool restartRequested;
    const uint NewConsole = 0x10, Suspended = 0x4, UseShowWindow = 0x1, UseStdHandles = 0x100;
    const uint KillOnJobClose = 0x2000, Infinite = 0xffffffff;
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct StartupInfo {
        public int cb;
        public string reserved, desktop, title;
        public uint x, y, xSize, ySize, xChars, yChars, fill, flags;
        public ushort show, reservedSize;
        public IntPtr reservedBytes, stdin, stdout, stderr;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct ProcessInfo { public IntPtr process, thread; public uint processId, threadId; }
    [StructLayout(LayoutKind.Sequential)]
    struct BasicLimits {
        public long processTime, jobTime;
        public uint flags;
        public UIntPtr minWorkingSet, maxWorkingSet;
        public uint activeProcessLimit;
        public UIntPtr affinity;
        public uint priority, scheduling;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct IoCounters { public ulong a, b, c, d, e, f; }
    [StructLayout(LayoutKind.Sequential)]
    struct ExtendedLimits {
        public BasicLimits basic;
        public IoCounters io;
        public UIntPtr processMemory, jobMemory, peakProcessMemory, peakJobMemory;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct JobAccounting {
        public long userTime, kernelTime, periodUserTime, periodKernelTime;
        public uint pageFaults, totalProcesses, activeProcesses, terminatedProcesses;
    }
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern bool CreateProcess(string application, StringBuilder command, IntPtr processAttributes,
        IntPtr threadAttributes, bool inherit, uint flags, IntPtr environment, string directory,
        ref StartupInfo startup, out ProcessInfo process);
    [DllImport("kernel32.dll")] static extern IntPtr GetStdHandle(int id);
    [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr CreateJobObject(IntPtr attributes, string name);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr OpenJobObject(uint access, bool inherit, string name);
    [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetProcessTimes(IntPtr process,
        out long created, out long exited, out long kernel, out long user);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool IsProcessInJob(IntPtr process, IntPtr job, out bool member);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetInformationJobObject(IntPtr job, int type, ref ExtendedLimits info, uint size);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool TerminateJobObject(IntPtr job, uint code);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool QueryInformationJobObject(IntPtr job, int type,
        out JobAccounting info, uint size, IntPtr returned);
    [DllImport("kernel32.dll", SetLastError = true)] static extern uint ResumeThread(IntPtr thread);
    [DllImport("kernel32.dll")] static extern uint WaitForSingleObject(IntPtr handle, uint timeout);
    [DllImport("kernel32.dll", SetLastError = true)] static extern uint WaitForMultipleObjects(uint count, IntPtr[] handles, bool all, uint timeout);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetExitCodeProcess(IntPtr process, out uint code);
    [DllImport("kernel32.dll")] static extern bool TerminateProcess(IntPtr process, uint code);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);

    static string Quote(string value) {
        var result = new StringBuilder("\"");
        int slashes = 0;
        foreach (char c in value) {
            if (c == '\\') { slashes++; continue; }
            if (c == '"') { result.Append('\\', slashes * 2 + 1); result.Append(c); }
            else { result.Append('\\', slashes); result.Append(c); }
            slashes = 0;
        }
        result.Append('\\', slashes * 2);
        return result.Append('"').ToString();
    }
    static int OwnProcess(string[] args) {
        uint pid;
        if (args.Length < 3 || !UInt32.TryParse(args[1], out pid) || pid == 0
            || !Path.IsPathRooted(args[2]) || !String.Equals(Path.GetExtension(args[2]), ".exe", StringComparison.OrdinalIgnoreCase)) return 2;
        IntPtr owner = IntPtr.Zero, job = IntPtr.Zero;
        try {
            owner = OpenProcess(0x00100000 | 0x1000 | 0x0100 | 0x0001, false, pid);
            long ownerCreated, launcherCreated, a, b, c;
            using (var self = System.Diagnostics.Process.GetCurrentProcess()) {
                if (owner == IntPtr.Zero || !GetProcessTimes(owner, out ownerCreated, out a, out b, out c)
                    || !GetProcessTimes(self.Handle, out launcherCreated, out a, out b, out c)
                    || ownerCreated > launcherCreated || WaitForSingleObject(owner, 0) != 258) return 1;
            }
            job = CreateJobObject(IntPtr.Zero, null);
            if (job == IntPtr.Zero) return 1;
            var limits = new ExtendedLimits();
            limits.basic.flags = KillOnJobClose;
            if (!SetInformationJobObject(job, 9, ref limits, (uint)Marshal.SizeOf(typeof(ExtendedLimits)))
                || !AssignProcessToJobObject(job, owner)) return 1;
            using (var writer = new StreamWriter(Console.OpenStandardOutput())) {
                writer.WriteLine("ATARAXIA_OWNER_READY");
                writer.Flush();
            }
            var reader = new System.Threading.Thread(() => {
                try {
                    using (var input = new StreamReader(Console.OpenStandardInput())) {
                        if (input.ReadLine() == "RELAUNCH") restartRequested = true;
                    }
                } catch (IOException) { }
            });
            reader.IsBackground = true;
            reader.Start();
            if (WaitForSingleObject(owner, Infinite) != 0) return 1;
            reader.Join(2000);
            // 所有ジョブだけを終了し、子孫の終了を確認してから再起動する。
            if (!TerminateJobObject(job, 1)) return 1;
            var deadline = System.Diagnostics.Stopwatch.StartNew();
            for (;;) {
                JobAccounting accounting;
                if (!QueryInformationJobObject(job, 1, out accounting, (uint)Marshal.SizeOf(typeof(JobAccounting)), IntPtr.Zero)) return 1;
                if (accounting.activeProcesses == 0) break;
                if (deadline.ElapsedMilliseconds >= 10000) return 1;
                System.Threading.Thread.Sleep(10);
            }
            CloseHandle(job); job = IntPtr.Zero;
            if (restartRequested) {
                var command = new StringBuilder();
                for (int i = 3; i < args.Length; i++) {
                    if (i != 3) command.Append(' ');
                    command.Append(Quote(args[i]));
                }
                var start = new System.Diagnostics.ProcessStartInfo(args[2], command.ToString());
                start.UseShellExecute = false;
                start.CreateNoWindow = true;
                using (var launched = System.Diagnostics.Process.Start(start)) { }
            }
            return 0;
        } catch (Exception) {
            return 1;
        } finally {
            if (job != IntPtr.Zero) CloseHandle(job);
            if (owner != IntPtr.Zero) CloseHandle(owner);
        }
    }
    static int Main(string[] args) {
        if (args.Length >= 1 && args[0] == "--ataraxia-own-process") return OwnProcess(args);
        if (args.Length == 3 && args[0] == "--ataraxia-check-job-member") {
            Guid id; uint pid;
            if (!Guid.TryParseExact(args[1], "D", out id) || !UInt32.TryParse(args[2], out pid) || pid == 0) return 2;
            IntPtr jobHandle = OpenJobObject(0x0004, false, @"Local\Ataraxia-" + id.ToString("D"));
            if (jobHandle == IntPtr.Zero) return 2;
            IntPtr processHandle = OpenProcess(0x1000, false, pid);
            try {
                bool member;
                if (processHandle == IntPtr.Zero || !IsProcessInJob(processHandle, jobHandle, out member)) return 2;
                return member ? 0 : 1;
            } finally {
                if (processHandle != IntPtr.Zero) CloseHandle(processHandle);
                CloseHandle(jobHandle);
            }
        }
        bool reportPid = args.Length > 0 && args[0] == "--ataraxia-report-child-pid";
        int offset = reportPid ? 1 : 0;
        string jobName = null;
        if (reportPid && args.Length > offset + 1 && args[offset] == "--ataraxia-job-id") {
            Guid id;
            if (!Guid.TryParseExact(args[offset + 1], "D", out id)) return 2;
            jobName = @"Local\Ataraxia-" + id.ToString("D");
            offset += 2;
        }
        uint ownerPid = 0;
        if (args.Length > offset + 1 && args[offset] == "--ataraxia-owner-pid") {
            if (!UInt32.TryParse(args[offset + 1], out ownerPid) || ownerPid == 0) return 2;
            offset += 2;
        }
        if (args.Length <= offset || !Path.IsPathRooted(args[offset]) ||
            !String.Equals(Path.GetExtension(args[offset]), ".exe", StringComparison.OrdinalIgnoreCase)) return 2;
        IntPtr job = IntPtr.Zero, owner = IntPtr.Zero;
        var process = new ProcessInfo();
        try {
            if (ownerPid != 0) {
                // 同じ PID が再利用された場合は、ランチャーより新しい所有者を拒否する。
                owner = OpenProcess(0x00100000 | 0x1000, false, ownerPid);
                long ownerCreated, launcherCreated, a, b, c;
                using (var self = System.Diagnostics.Process.GetCurrentProcess()) {
                    if (owner == IntPtr.Zero || !GetProcessTimes(owner, out ownerCreated, out a, out b, out c)
                        || !GetProcessTimes(self.Handle, out launcherCreated, out a, out b, out c)
                        || ownerCreated > launcherCreated || WaitForSingleObject(owner, 0) != 258)
                        throw new Win32Exception(5);
                }
            }
            job = CreateJobObject(IntPtr.Zero, jobName);
            if (job == IntPtr.Zero) throw new Win32Exception();
            if (jobName != null && Marshal.GetLastWin32Error() == 183) throw new Win32Exception(183);
            var limits = new ExtendedLimits();
            limits.basic.flags = KillOnJobClose;
            if (!SetInformationJobObject(job, 9, ref limits, (uint)Marshal.SizeOf(typeof(ExtendedLimits)))) throw new Win32Exception();
            var startup = new StartupInfo();
            startup.cb = Marshal.SizeOf(typeof(StartupInfo));
            startup.flags = UseShowWindow | UseStdHandles;
            startup.show = 0;
            startup.stdin = GetStdHandle(-10);
            startup.stdout = GetStdHandle(-11);
            startup.stderr = GetStdHandle(-12);
            var command = new StringBuilder();
            for (int i = offset; i < args.Length; i++) {
                if (i != offset) command.Append(' ');
                command.Append(Quote(args[i]));
            }
            if (!CreateProcess(args[offset], command, IntPtr.Zero, IntPtr.Zero, true, NewConsole | Suspended,
                IntPtr.Zero, Environment.CurrentDirectory, ref startup, out process)) throw new Win32Exception();
            if (!AssignProcessToJobObject(job, process.process)) throw new Win32Exception();
            if (owner != IntPtr.Zero && WaitForSingleObject(owner, 0) != 258) throw new Win32Exception(5);
            if (reportPid) {
                using (var writer = new StreamWriter(Console.OpenStandardError())) {
                    writer.WriteLine("ATARAXIA_CHILD_PID:{0}", process.processId);
                    writer.Flush();
                }
            }
            if (ResumeThread(process.thread) == 0xffffffff) throw new Win32Exception();
            if (owner == IntPtr.Zero) {
                if (WaitForSingleObject(process.process, Infinite) != 0) throw new Win32Exception();
            } else {
                uint result = WaitForMultipleObjects(2, new IntPtr[] { process.process, owner }, false, Infinite);
                if (result == 1) return 1; // ジョブを閉じて子孫も終了する。
                if (result != 0) throw new Win32Exception();
            }
            uint code;
            if (!GetExitCodeProcess(process.process, out code)) throw new Win32Exception();
            return unchecked((int)code);
        } catch (Win32Exception error) {
            if (process.process != IntPtr.Zero) TerminateProcess(process.process, 1);
            try { using (var writer = new StreamWriter(Console.OpenStandardError())) {
                writer.WriteLine("Hidden console launch failed (Win32 {0}).", error.NativeErrorCode);
            } } catch { }
            return 1;
        } finally {
            if (process.thread != IntPtr.Zero) CloseHandle(process.thread);
            if (process.process != IntPtr.Zero) CloseHandle(process.process);
            if (job != IntPtr.Zero) CloseHandle(job);
            if (owner != IntPtr.Zero) CloseHandle(owner);
        }
    }
}
