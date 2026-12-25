using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;

// Windows のジョブに所属する検証プロセスだけを計測する。
public static class WindowsTestResourceProfiler
{
    public static int Main(string[] args)
    {
        try
        {
            if (args.Length != 3) throw new ArgumentException("node, suite, root");
            string command;
            switch (args[1])
            {
                case "regular": command = "tests-node/run-test-and-prune.js --suite all --partition regular"; break;
                case "links": command = "tests-node/run-test-and-prune.js --suite all --partition links"; break;
                case "ui": command = "tests-node/run-ui-tests.js"; break;
                case "media": command = "tests-node/run-ui-tests.js --changed-path src/electron/gui-smoke-media.js"; break;
                case "conversation": command = "tests-node/run-electron-hidden-ui-smoke.js conversation"; break;
                case "common":
                    string runner = Environment.GetEnvironmentVariable("ATARAXIA_PROFILE_CORPUS_RUNNER");
                    if (String.IsNullOrEmpty(runner) || !System.IO.Path.IsPathRooted(runner) || runner.IndexOf('"') >= 0
                        || !System.IO.File.Exists(runner)) throw new ArgumentException("Invalid common corpus runner");
                    command = "\"" + runner + "\"";
                    break;
                default: throw new ArgumentException("Unknown suite");
            }
            Console.WriteLine("RESOURCE_PROFILE:" + Run(args[0], command, args[2]));
            return 0;
        }
        catch (Exception error)
        {
            Console.Error.WriteLine(error.Message);
            return 1;
        }
    }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct StartupInfo
    {
        public int cb;
        public string reserved, desktop, title;
        public uint x, y, xSize, ySize, xChars, yChars, fill, flags;
        public short show, reservedSize;
        public IntPtr reservedPtr, stdin, stdout, stderr;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct ProcessInfo { public IntPtr process, thread; public uint processId, threadId; }
    [StructLayout(LayoutKind.Sequential)]
    struct Accounting
    {
        public long user, kernel, periodUser, periodKernel;
        public uint faults, totalProcesses, activeProcesses, terminatedProcesses;
        public ulong readOps, writeOps, otherOps, readBytes, writeBytes, otherBytes;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct MemoryCounters
    {
        public uint cb, faults;
        public UIntPtr peakWorkingSet, workingSet, quotaPeakPaged, quotaPaged,
            quotaPeakNonPaged, quotaNonPaged, pagefile, peakPagefile;
    }
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern IntPtr CreateJobObject(IntPtr attributes, string name);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern bool CreateProcess(string application, StringBuilder command, IntPtr processAttributes,
        IntPtr threadAttributes, bool inherit, uint flags, IntPtr environment, string directory,
        ref StartupInfo startup, out ProcessInfo process);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern uint ResumeThread(IntPtr thread);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool TerminateProcess(IntPtr process, uint code);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern uint WaitForSingleObject(IntPtr handle, uint milliseconds);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool GetExitCodeProcess(IntPtr process, out uint code);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool QueryInformationJobObject(IntPtr job, int type, IntPtr buffer, int size, out int returned);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern IntPtr OpenProcess(uint access, bool inherit, uint processId);
    [DllImport("kernel32.dll")]
    static extern bool CloseHandle(IntPtr handle);
    [DllImport("kernel32.dll")]
    static extern IntPtr GetStdHandle(int id);
    [DllImport("psapi.dll", SetLastError = true)]
    static extern bool GetProcessMemoryInfo(IntPtr process, ref MemoryCounters counters, uint size);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool GetSystemTimes(out long idle, out long kernel, out long user);

    static Exception Error(string operation)
    {
        return new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error(), operation);
    }
    static ulong SampleWorkingSet(IntPtr job, IntPtr buffer, int size)
    {
        int returned;
        if (!QueryInformationJobObject(job, 3, buffer, size, out returned)) throw Error("Job process list");
        int count = Marshal.ReadInt32(buffer, 4);
        if (count < 0 || 8L + (long)count * IntPtr.Size > size) throw new Exception("Invalid process list");
        ulong total = 0;
        for (int i = 0; i < count; i++)
        {
            uint id = unchecked((uint)Marshal.ReadIntPtr(buffer, 8 + i * IntPtr.Size).ToInt64());
            IntPtr process = OpenProcess(0x1010, false, id);
            if (process == IntPtr.Zero) continue; // 終了済みのプロセスは次の標本に含めない。
            try
            {
                var counters = new MemoryCounters();
                counters.cb = (uint)Marshal.SizeOf(typeof(MemoryCounters));
                if (GetProcessMemoryInfo(process, ref counters, counters.cb)) total += counters.workingSet.ToUInt64();
            }
            finally { CloseHandle(process); }
        }
        return total;
    }
    public static string Run(string node, string arguments, string directory)
    {
        IntPtr job = CreateJobObject(IntPtr.Zero, null);
        if (job == IntPtr.Zero) throw Error("Create job");
        IntPtr buffer = Marshal.AllocHGlobal(65536);
        var process = new ProcessInfo();
        bool created = false, resumed = false;
        try
        {
            long idleBefore, kernelBefore, userBefore;
            bool systemBefore = GetSystemTimes(out idleBefore, out kernelBefore, out userBefore);
            var startup = new StartupInfo();
            startup.cb = Marshal.SizeOf(typeof(StartupInfo));
            startup.flags = 0x100;
            startup.stdin = GetStdHandle(-10);
            startup.stdout = GetStdHandle(-11);
            startup.stderr = GetStdHandle(-12);
            if (!CreateProcess(node, new StringBuilder("\"" + node + "\" " + arguments), IntPtr.Zero, IntPtr.Zero,
                true, 4, IntPtr.Zero, directory, ref startup, out process)) throw Error("Create process");
            created = true;
            if (!AssignProcessToJobObject(job, process.process)) throw Error("Assign job");
            if (ResumeThread(process.thread) == UInt32.MaxValue) throw Error("Resume process");
            resumed = true;
            var watch = Stopwatch.StartNew();
            ulong peak = 0;
            int samples = 0;
            while (true)
            {
                ulong current = SampleWorkingSet(job, buffer, 65536);
                if (current > peak) peak = current;
                samples++;
                uint wait = WaitForSingleObject(process.process, 200);
                if (wait == 0) break;
                if (wait != 258) throw Error("Wait process");
            }
            watch.Stop();
            int size = Marshal.SizeOf(typeof(Accounting)), bytes;
            if (!QueryInformationJobObject(job, 8, buffer, size, out bytes)) throw Error("Job accounting");
            var accounting = (Accounting)Marshal.PtrToStructure(buffer, typeof(Accounting));
            uint exit;
            if (!GetExitCodeProcess(process.process, out exit)) throw Error("Exit code");
            long idleAfter, kernelAfter, userAfter;
            bool systemAfter = GetSystemTimes(out idleAfter, out kernelAfter, out userAfter);
            long total = (kernelAfter - kernelBefore) + (userAfter - userBefore);
            long idle = idleAfter - idleBefore;
            string busy = systemBefore && systemAfter && total > 0 && idle >= 0 && idle <= total
                ? ((double)(total - idle) / total).ToString("R", System.Globalization.CultureInfo.InvariantCulture) : "null";
            // GetSystemTimes と Job の CPU 時間を同じ 100ns 単位で返す。複数 CPU グループでは差分を使わない。
            bool comparableSystem = systemBefore && systemAfter && total > 0 && idle >= 0 && idle <= total
                && Environment.ProcessorCount <= 64;
            string totalUs = comparableSystem ? (total / 10).ToString(System.Globalization.CultureInfo.InvariantCulture) : "null";
            string busyUs = comparableSystem ? ((total - idle) / 10).ToString(System.Globalization.CultureInfo.InvariantCulture) : "null";
            return String.Format(System.Globalization.CultureInfo.InvariantCulture,
                "{{\"exit_code\":{0},\"elapsed_ms\":{1},\"cpu_us\":{2},\"peak_working_set_bytes\":{3}," +
                "\"read_bytes\":{4},\"write_bytes\":{5},\"read_ops\":{6},\"write_ops\":{7},\"samples\":{8},\"system_busy_fraction\":{9}," +
                "\"system_total_us\":{10},\"system_busy_us\":{11}}}",
                exit, watch.ElapsedMilliseconds, (accounting.user + accounting.kernel) / 10, peak,
                accounting.readBytes, accounting.writeBytes, accounting.readOps, accounting.writeOps, samples, busy, totalUs, busyUs);
        }
        finally
        {
            if (created && !resumed) TerminateProcess(process.process, 1);
            if (process.thread != IntPtr.Zero) CloseHandle(process.thread);
            if (process.process != IntPtr.Zero) CloseHandle(process.process);
            Marshal.FreeHGlobal(buffer);
            CloseHandle(job);
        }
    }
}
