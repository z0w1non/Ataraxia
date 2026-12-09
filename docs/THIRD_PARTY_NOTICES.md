# 第三者ソフトウェアのライセンス通知

## 実行時依存関係

| パッケージ | 固定版 | ライセンス | 用途 | 同梱通知 |
|---|---:|---|---|---|
| `pdfjs-dist` | 6.5.438 | Apache-2.0 | PDFのテキスト層抽出 | [`pdfjs-dist`ライセンス](../licenses/pdfjs-dist-6.5.438-LICENSE.txt) |
| `fast-xml-parser` | 5.12.1 | MIT | EPUBコンテナ・OPF・XHTMLの解析 | [`fast-xml-parser`ライセンス](../licenses/fast-xml-parser-5.12.1-LICENSE.txt) |
| `@napi-rs/canvas` | 1.2.1 | MIT | PDF.jsの任意Canvas処理。標準構成では未配置 | [`@napi-rs/canvas`ライセンス](../licenses/napi-rs-canvas-1.2.1-LICENSE.txt) |

## 配布ビルド依存

| パッケージ | 固定版 | ライセンス | 用途 | ライセンス本文 |
|---|---:|---|---|---|
| `@electron/packager` | 20.3.1 | BSD-2-Clause | 各OS向けElectronアプリbundleの生成。製品の実行時依存へは含めない | [`@electron/packager`ライセンス](../licenses/electron-packager-20.3.1-LICENSE.txt) |
| `@electron/asar` | 4.3.4 | MIT | bundle内ASARの生成・内容検査。開発時のみ使用 | [`@electron/asar`ライセンス](../licenses/electron-asar-4.3.4-LICENSE.txt) |

Electron PackagerはNode.js 22.12以上を要求し、Windows、macOS、Linux向けの`.exe`／`.app`／Linux実行bundleを生成する。署名、公証、各OSのインストーラー生成はこのbundle工程に含めない。

`pdfjs-dist`はMozilla PDF.jsのNode配布物で、プロジェクトのMITライセンス表記は変更しない。Apache-2.0の著作権表示とライセンス本文を保持する。npm公開情報もApache-2.0と示している（[pdfjs-dist](https://www.npmjs.com/package/pdfjs-dist)）。

PDF.jsの任意依存`@napi-rs/canvas`はPDF描画用で、抽出処理では不要である。`.npmrc`でnpmの任意依存を省き、OS別native canvas binaryを開発・配布環境へ入れない。ロックファイルには上流依存情報が記録されるが、通常の`npm install`／`npm ci`では配置しない。抽出テストは任意依存なしのWindows環境で成功している。

EPUBのXML解析には純JavaScriptの`fast-xml-parser`を用いる。`processEntities:false`とし、DTD／ENTITY宣言を拒否したうえでXML標準の組込み文字参照だけを復号する。ZIP展開とCRC検査にはNode.js標準ライブラリを使い、native moduleを追加しない。

依存関係や配布方式を変更した場合は実際に配布へ含めるパッケージを再監査し、必要なライセンス本文・NOTICE・SBOMを更新する。Windows x64 bundleでは`docs/THIRD_PARTY_NOTICES.md`とpackager/PDF.jsのライセンス本文をASAR内で確認した。全推移依存のnotice完全性とmacOS/Linuxの配布物は未検証。
