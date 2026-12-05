using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

namespace Ataraxia.Audio
{
    public static class WinMmCapture
    {
        private const uint WaveMapper = 0xffffffff;
        private const uint CallbackNull = 0;
        private const uint HeaderDone = 0x00000001;
        private const int BufferBytes = 4096;

        [StructLayout(LayoutKind.Sequential)]
        private struct WaveFormatEx
        {
            public ushort FormatTag;
            public ushort Channels;
            public uint SamplesPerSecond;
            public uint AverageBytesPerSecond;
            public ushort BlockAlign;
            public ushort BitsPerSample;
            public ushort ExtraSize;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct WaveHeader
        {
            public IntPtr Data;
            public uint BufferLength;
            public uint BytesRecorded;
            public UIntPtr User;
            public uint Flags;
            public uint Loops;
            public IntPtr Next;
            public UIntPtr Reserved;
        }

        [DllImport("winmm.dll", SetLastError = true)]
        private static extern uint waveInGetNumDevs();

        [DllImport("winmm.dll", SetLastError = true)]
        private static extern uint waveInOpen(out IntPtr handle, uint deviceId, ref WaveFormatEx format, IntPtr callback, IntPtr instance, uint flags);

        [DllImport("winmm.dll", SetLastError = true)]
        private static extern uint waveInPrepareHeader(IntPtr handle, IntPtr header, uint headerSize);

        [DllImport("winmm.dll", SetLastError = true)]
        private static extern uint waveInUnprepareHeader(IntPtr handle, IntPtr header, uint headerSize);

        [DllImport("winmm.dll", SetLastError = true)]
        private static extern uint waveInAddBuffer(IntPtr handle, IntPtr header, uint headerSize);

        [DllImport("winmm.dll", SetLastError = true)]
        private static extern uint waveInStart(IntPtr handle);

        [DllImport("winmm.dll", SetLastError = true)]
        private static extern uint waveInStop(IntPtr handle);

        [DllImport("winmm.dll", SetLastError = true)]
        private static extern uint waveInReset(IntPtr handle);

        [DllImport("winmm.dll", SetLastError = true)]
        private static extern uint waveInClose(IntPtr handle);

        public static int GetInputDeviceCount()
        {
            return checked((int)waveInGetNumDevs());
        }

        public static byte[] Capture(TimeSpan maximumDuration, WaitHandle stopEvent)
        {
            if (maximumDuration <= TimeSpan.Zero || maximumDuration > TimeSpan.FromSeconds(60))
                throw new ArgumentOutOfRangeException("maximumDuration");
            if (stopEvent == null)
                throw new ArgumentNullException("stopEvent");
            if (GetInputDeviceCount() == 0)
                throw new InvalidOperationException("No Windows waveform input device is available.");

            WaveFormatEx format = new WaveFormatEx
            {
                FormatTag = 1,
                Channels = 1,
                SamplesPerSecond = 16000,
                AverageBytesPerSecond = 32000,
                BlockAlign = 2,
                BitsPerSample = 16,
                ExtraSize = 0
            };

            IntPtr handle = IntPtr.Zero;
            IntPtr[] headers = new IntPtr[2];
            IntPtr[] buffers = new IntPtr[2];
            bool[] prepared = new bool[2];
            bool closeHandle = false;
            MemoryStream captured = new MemoryStream();
            try
            {
                Check(waveInOpen(out handle, WaveMapper, ref format, IntPtr.Zero, IntPtr.Zero, CallbackNull), "waveInOpen");
                for (int i = 0; i < headers.Length; i++)
                {
                    buffers[i] = Marshal.AllocHGlobal(BufferBytes);
                    headers[i] = Marshal.AllocHGlobal(Marshal.SizeOf(typeof(WaveHeader)));
                    WaveHeader header = new WaveHeader { Data = buffers[i], BufferLength = BufferBytes };
                    Marshal.StructureToPtr(header, headers[i], false);
                    Check(waveInPrepareHeader(handle, headers[i], (uint)Marshal.SizeOf(typeof(WaveHeader))), "waveInPrepareHeader");
                    prepared[i] = true;
                    Check(waveInAddBuffer(handle, headers[i], (uint)Marshal.SizeOf(typeof(WaveHeader))), "waveInAddBuffer");
                }
                Check(waveInStart(handle), "waveInStart");
                Stopwatch elapsed = Stopwatch.StartNew();
                while (elapsed.Elapsed < maximumDuration && !stopEvent.WaitOne(0))
                {
                    bool received = false;
                    for (int i = 0; i < headers.Length; i++)
                    {
                        WaveHeader header = (WaveHeader)Marshal.PtrToStructure(headers[i], typeof(WaveHeader));
                        if ((header.Flags & HeaderDone) == 0)
                            continue;
                        received = true;
                        if (header.BytesRecorded > BufferBytes)
                            throw new InvalidDataException("Waveform input returned a buffer larger than its allocation.");
                        if (header.BytesRecorded > 0)
                        {
                            byte[] chunk = new byte[checked((int)header.BytesRecorded)];
                            Marshal.Copy(buffers[i], chunk, 0, chunk.Length);
                            captured.Write(chunk, 0, chunk.Length);
                            if (captured.Length > 1920000)
                                throw new InvalidDataException("Waveform input exceeded the sixty-second capture bound.");
                        }
                        header.BytesRecorded = 0;
                        header.Flags &= ~HeaderDone;
                        Marshal.StructureToPtr(header, headers[i], false);
                        Check(waveInAddBuffer(handle, headers[i], (uint)Marshal.SizeOf(typeof(WaveHeader))), "waveInAddBuffer");
                    }
                    if (!received)
                        stopEvent.WaitOne(10);
                }
            }
            finally
            {
                if (handle != IntPtr.Zero)
                {
                    waveInStop(handle);
                    for (int i = 0; i < headers.Length; i++)
                    {
                        if (headers[i] == IntPtr.Zero) continue;
                        WaveHeader header = (WaveHeader)Marshal.PtrToStructure(headers[i], typeof(WaveHeader));
                        if ((header.Flags & HeaderDone) == 0 || header.BytesRecorded == 0 || header.BytesRecorded > BufferBytes) continue;
                        byte[] finalChunk = new byte[checked((int)header.BytesRecorded)];
                        Marshal.Copy(buffers[i], finalChunk, 0, finalChunk.Length);
                        captured.Write(finalChunk, 0, finalChunk.Length);
                    }
                    waveInReset(handle);
                    for (int i = 0; i < headers.Length; i++)
                    {
                        if (prepared[i])
                            waveInUnprepareHeader(handle, headers[i], (uint)Marshal.SizeOf(typeof(WaveHeader)));
                    }
                    uint closeResult = waveInClose(handle);
                    closeHandle = closeResult == 0;
                }
                if (closeHandle || handle == IntPtr.Zero)
                {
                    for (int i = 0; i < headers.Length; i++)
                    {
                        if (headers[i] != IntPtr.Zero) Marshal.FreeHGlobal(headers[i]);
                        if (buffers[i] != IntPtr.Zero) Marshal.FreeHGlobal(buffers[i]);
                    }
                }
                captured.Dispose();
            }
            byte[] result = captured.ToArray();
            if (result.Length == 0)
                throw new InvalidOperationException("No microphone audio was captured.");
            return result;
        }

        private static void Check(uint result, string operation)
        {
            if (result != 0)
                throw new InvalidOperationException(operation + " failed with WinMM error " + result + ".");
        }
    }
}
