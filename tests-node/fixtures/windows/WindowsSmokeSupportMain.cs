using System;
using System.Diagnostics;
using System.IO;
using System.Management;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using System.Threading;

internal static class AtaraxiaSessionLockState {
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct SessionInfoLevel1 {
        public uint SessionId;
        public int SessionState, SessionFlags;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 33)] public string WinStationName;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 21)] public string UserName;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 18)] public string DomainName;
        public long LogonTime, ConnectTime, DisconnectTime, LastInputTime, CurrentTime;
        public uint IncomingBytes, OutgoingBytes, IncomingFrames, OutgoingFrames, IncomingCompressedBytes, OutgoingCompressedBytes;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct SessionInfo {
        public uint Level;
        public SessionInfoLevel1 Data;
    }

    [DllImport("wtsapi32.dll", EntryPoint = "WTSQuerySessionInformationW", CharSet = CharSet.Unicode, ExactSpelling = true)]
    private static extern bool Query(IntPtr server, uint sessionId, int infoClass, out IntPtr buffer, out uint bytes);
    [DllImport("wtsapi32.dll")]
    private static extern void WTSFreeMemory(IntPtr buffer);

    public static string Read() {
        uint sessionId = (uint)Process.GetCurrentProcess().SessionId;
        if (sessionId == 0) return "unknown";
        IntPtr buffer;
        uint bytes;
        // WTSSessionInfoEx = 25. 現行 Windows のフラグ 0 はロック、1 は解除。
        if (!Query(IntPtr.Zero, sessionId, 25, out buffer, out bytes)) return "unknown";
        try {
            if (buffer == IntPtr.Zero || bytes < Marshal.SizeOf(typeof(SessionInfo))) return "unknown";
            var info = (SessionInfo)Marshal.PtrToStructure(buffer, typeof(SessionInfo));
            if (info.Level != 1 || info.Data.SessionId != sessionId || info.Data.SessionState != 0) return "unknown";
            if (info.Data.SessionFlags == 0) return "locked";
            if (info.Data.SessionFlags == 1) return "unlocked";
            return "unknown";
        } finally {
            if (buffer != IntPtr.Zero) WTSFreeMemory(buffer);
        }
    }
}

internal static class WindowsSmokeSupport {
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct ProcessEntry {
        public uint size, usage, id;
        public IntPtr heap;
        public uint module, threads, parent;
        public int priority;
        public uint flags;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string executable;
    }
    [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr CreateToolhelp32Snapshot(uint flags, uint id);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool Process32First(IntPtr snapshot, ref ProcessEntry entry);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool Process32Next(IntPtr snapshot, ref ProcessEntry entry);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);

    static uint Parent(int id) {
        IntPtr snapshot = CreateToolhelp32Snapshot(2, 0);
        if (snapshot == new IntPtr(-1)) throw new InvalidOperationException("Process snapshot failed.");
        try {
            var entry = new ProcessEntry();
            entry.size = (uint)Marshal.SizeOf(typeof(ProcessEntry));
            if (Process32First(snapshot, ref entry)) do {
                if (entry.id == id) return entry.parent;
            } while (Process32Next(snapshot, ref entry));
            throw new InvalidOperationException("Process not found.");
        } finally { CloseHandle(snapshot); }
    }

    static void Picker(int id, string action, string picker, string fixture) {
        if (Parent(id) != Parent(Process.GetCurrentProcess().Id)) throw new InvalidOperationException("Unowned target.");
        string root = Path.GetDirectoryName(Path.GetFullPath(fixture));
        var match = Regex.Match(Path.GetFileName(root), "^ataraxia-native-picker-([a-f0-9]{32})$");
        if (!match.Success || Path.GetFileName(fixture) != "synthetic.json" || !File.Exists(fixture)
            || File.ReadAllText(Path.Combine(root, ".ataraxia-test-owner")) != match.Groups[1].Value)
            throw new InvalidOperationException("Invalid fixture.");
        using (var target = new ManagementObject("Win32_Process.Handle='" + id + "'")) {
            string command = Convert.ToString(target["CommandLine"]);
            if (command.IndexOf("--ataraxia-native-picker-probe", StringComparison.Ordinal) < 0
                || command.IndexOf(root, StringComparison.OrdinalIgnoreCase) < 0)
                throw new InvalidOperationException("Target is not the owned picker probe.");
        }
        string title;
        switch (picker) {
            case "File": title = "会話をインポート"; break;
            case "Directory": title = "Msty Prompt Libraryを取り込む"; break;
            case "BackgroundFile": title = "背景画像をインポート"; break;
            case "BackgroundDirectory": title = "背景画像フォルダを追加"; break;
            case "ConfirmationJa": title = "順番待ちの依頼"; break;
            case "ConfirmationEn": title = "Pending requests"; break;
            default: throw new ArgumentException("Invalid picker.");
        }
        if (action != "Select" && action != "Cancel" && action != "Close" && action != "Escape" && action != "Default")
            throw new ArgumentException("Invalid action.");
        var deadline = DateTime.UtcNow.AddSeconds(12);
        IntPtr window;
        do {
            window = NativePickerWindows.Find(id, title);
            if (window != IntPtr.Zero) break;
            Thread.Sleep(150);
        } while (DateTime.UtcNow < deadline);
        if (window == IntPtr.Zero) throw new InvalidOperationException("Dialog unavailable.");
        if (picker.StartsWith("Confirmation", StringComparison.Ordinal)) {
            if (action == "Escape" || action == "Default" || action == "Close") {
                if (NativePickerWindows.Find(id, title) != window) throw new InvalidOperationException("Dialog changed.");
                bool sent = action == "Close" ? NativePickerWindows.Close(window)
                    : NativePickerWindows.Key(window, action == "Escape" ? 0x1b : 0x0d);
                if (NativePickerWindows.Find(id, title) != window || !sent) throw new InvalidOperationException("Dialog action failed.");
                return;
            }
            string label = picker == "ConfirmationJa" ? (action == "Cancel" ? "キャンセル" : "破棄して終了")
                : (action == "Cancel" ? "Cancel" : "Discard and close");
            do {
                if (NativePickerWindows.Find(id, title) != window) throw new InvalidOperationException("Dialog changed.");
                if (NativePickerWindows.ClickButton(window, label)) return;
                Thread.Sleep(150);
            } while (DateTime.UtcNow < deadline);
            throw new InvalidOperationException("Button unavailable.");
        }
        if ((action != "Select" && action != "Cancel") || NativePickerWindows.Find(id, title) != window
            || !NativePickerWindows.Act(window, action == "Select")) throw new InvalidOperationException("Dialog action failed.");
    }

    static void Speech() {
        var assembly = Assembly.Load("System.Speech, Version=4.0.0.0, Culture=neutral, PublicKeyToken=31bf3856ad364e35");
        var type = assembly.GetType("System.Speech.Synthesis.SpeechSynthesizer", true);
        using (var synth = (IDisposable)Activator.CreateInstance(type))
        using (var wave = new MemoryStream()) {
            var voices = (System.Collections.IEnumerable)type.GetMethod("GetInstalledVoices", Type.EmptyTypes).Invoke(synth, null);
            string name = null;
            foreach (var voice in voices) {
                var vt = voice.GetType();
                var info = vt.GetProperty("VoiceInfo").GetValue(voice, null);
                var culture = (System.Globalization.CultureInfo)info.GetType().GetProperty("Culture").GetValue(info, null);
                if ((bool)vt.GetProperty("Enabled").GetValue(voice, null) && culture.Name == "en-US") {
                    name = (string)info.GetType().GetProperty("Name").GetValue(info, null); break;
                }
            }
            if (name == null) throw new InvalidOperationException("An enabled en-US voice is required.");
            type.GetMethod("SelectVoice", new Type[] { typeof(string) }).Invoke(synth, new object[] { name });
            type.GetMethod("SetOutputToWaveStream", new Type[] { typeof(Stream) }).Invoke(synth, new object[] { wave });
            type.GetMethod("Speak", new Type[] { typeof(string) }).Invoke(synth, new object[] { "Turn left at the next street." });
            type.GetMethod("SetOutputToNull").Invoke(synth, null);
            Console.Write(Convert.ToBase64String(wave.ToArray()));
        }
    }

    static int Main(string[] args) {
        try {
            if (args.Length == 1 && args[0] == "session-lock-state") Console.Write(AtaraxiaSessionLockState.Read());
            else if (args.Length == 2 && args[0] == "token") {
                int id = Int32.Parse(args[1]);
                string image;
                int[] values = AtaraxiaProcessToken.Read(id, out image);
                Console.Write("{\"processId\":" + id + ",\"elevated\":" + (values[0] != 0 ? "true" : "false")
                    + ",\"integrityRid\":" + values[1] + ",\"sessionId\":" + values[2]
                    + ",\"observerSessionId\":" + Process.GetCurrentProcess().SessionId + ",\"imagePath\":"
                    + "\"" + image.Replace("\\", "\\\\").Replace("\"", "\\\"") + "\"}");
            } else if (args.Length == 5 && args[0] == "picker") Picker(Int32.Parse(args[1]), args[2], args[3], args[4]);
            else if (args.Length == 1 && args[0] == "speech") Speech();
            else throw new ArgumentException("Invalid arguments.");
            return 0;
        } catch (Exception error) { Console.Error.WriteLine(error.Message); return 1; }
    }
}
