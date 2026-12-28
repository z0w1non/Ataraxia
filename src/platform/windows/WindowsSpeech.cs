using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Speech.AudioFormat;
using System.Speech.Synthesis;
using System.Text;
using System.Web.Script.Serialization;

internal static class WindowsSpeech {
    private static int Main() {
        try {
            Console.InputEncoding = new UTF8Encoding(false);
            Console.OutputEncoding = new UTF8Encoding(false);
            var json = new JavaScriptSerializer { MaxJsonLength = 64 * 1024 * 1024 };
            var request = json.Deserialize<Dictionary<string, object>>(Console.In.ReadToEnd());
            using (var synth = new SpeechSynthesizer()) {
                var voices = synth.GetInstalledVoices().Where(v => v.Enabled).ToArray();
                var operation = (string)request["operation"];
                if (operation == "voices") {
                    Console.Write(json.Serialize(voices.Select(v => new {
                        name = v.VoiceInfo.Name, culture = v.VoiceInfo.Culture.Name
                    }).ToArray()));
                } else if (operation == "synthesize") {
                    var name = (string)request["voice"];
                    if (voices.Count(v => v.VoiceInfo.Name == name) != 1) return 1;
                    var text = (string)request["text"];
                    if (String.IsNullOrWhiteSpace(text) || text.Length > 2000) return 1;
                    int rate = Convert.ToInt32(request["rate"]), volume = Convert.ToInt32(request["volume"]);
                    if (rate < -10 || rate > 10 || volume < 0 || volume > 100) return 1;
                    synth.SelectVoice(name); synth.Rate = rate; synth.Volume = volume;
                    using (var stream = new MemoryStream()) {
                        var format = new SpeechAudioFormatInfo(24000, AudioBitsPerSample.Sixteen, AudioChannel.Mono);
                        synth.SetOutputToAudioStream(stream, format); synth.Speak(text);
                        Console.Write(Convert.ToBase64String(stream.ToArray()));
                    }
                } else return 1;
            }
            return 0;
        } catch (Exception) { return 1; }
    }
}
