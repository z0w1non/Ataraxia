Set-StrictMode -Version Latest

function ConvertTo-AtaraxiaDwmColorRef([string]$HexColor) {
    if($HexColor -notmatch '^#[0-9A-Fa-f]{6}$'){throw 'DWM caption colors must be six-digit hexadecimal colors.'}
    $red=[Convert]::ToInt32($HexColor.Substring(1,2),16);$green=[Convert]::ToInt32($HexColor.Substring(3,2),16);$blue=[Convert]::ToInt32($HexColor.Substring(5,2),16)
    return [int]($red -bor ($green -shl 8) -bor ($blue -shl 16))
}

function Set-AtaraxiaWpfCaptionColorAttributes([IntPtr]$Handle,[string]$CaptionColor,[string]$TextColor,[scriptblock]$SetAttribute=$null) {
    if($Handle -eq [IntPtr]::Zero){return $false}
    $captionColorRef=ConvertTo-AtaraxiaDwmColorRef $CaptionColor;$textColorRef=ConvertTo-AtaraxiaDwmColorRef $TextColor
    if($null -eq $SetAttribute){
        if($null -eq ('AtaraxiaDwmWindowCaptionApi' -as [type])){
            Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class AtaraxiaDwmWindowCaptionApi {
    [DllImport("dwmapi.dll", PreserveSig=true)] private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attribute, ref int value, int valueSize);
    public static int SetColor(IntPtr hwnd, int attribute, int color) { return DwmSetWindowAttribute(hwnd, attribute, ref color, sizeof(int)); }
}
"@
        }
        $SetAttribute={param($WindowHandle,$Attribute,$Color)[AtaraxiaDwmWindowCaptionApi]::SetColor($WindowHandle,[int]$Attribute,[int]$Color)}
    }
    if($SetAttribute -isnot [scriptblock]){throw 'DWM caption attribute adapter must be a script block.'}
    $captionResult=& $SetAttribute $Handle 35 $captionColorRef;$textResult=& $SetAttribute $Handle 36 $textColorRef
    return ([int]$captionResult -eq 0 -and [int]$textResult -eq 0)
}

function Set-AtaraxiaWpfWindowCaptionTheme([object]$Window,[string]$CaptionColor,[string]$TextColor,[scriptblock]$SetAttribute=$null) {
    if($null -eq $Window){throw 'A WPF window is required to set its caption theme.'}
    $handle=([Windows.Interop.WindowInteropHelper]::new($Window)).EnsureHandle()
    return Set-AtaraxiaWpfCaptionColorAttributes $handle $CaptionColor $TextColor $SetAttribute
}
