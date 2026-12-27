# 第三者ソフトウェアのライセンス通知

## 同梱フォント

| フォント | 版 | ライセンス |
|---|---|---|
| [BIZ UDゴシック](https://github.com/googlefonts/morisawa-biz-ud-gothic) | Google Fonts 固定コミット `6ce172f74aa355ea43eb964fa4a91570a4d3064d` | [SIL OFL 1.1](../licenses/biz-ud-gothic-OFL.txt) |
| [UDEV Gothic](https://github.com/yuru7/udev-gothic) | 2.2.0 通常版 | [SIL OFL 1.1](../licenses/udev-gothic-LICENSE.txt) |

配布元とファイルのハッシュは [フォント台帳](../assets/fonts/manifest.json) を参照する。

## 実行時依存関係

| パッケージ | 固定版 | ライセンス | 用途 | 同梱通知 |
|---|---:|---|---|---|
| `pdfjs-dist` | 6.5.438 | Apache-2.0 | PDFのテキスト層抽出 | [`pdfjs-dist`ライセンス](../licenses/pdfjs-dist-6.5.438-LICENSE.txt) |
| `fast-xml-parser` | 5.12.1 | MIT | EPUBコンテナ・OPF・XHTMLの解析 | [`fast-xml-parser`ライセンス](../licenses/fast-xml-parser-5.12.1-LICENSE.txt) |
| `@nodable/entities` | 3.1.0 | MIT | XML/HTML entity解析（推移依存） | [`@nodable/entities`ライセンス](../licenses/nodable-entities-3.1.0-LICENSE.txt) |
| `anynum` | 1.0.1 | MIT | XML数値処理（推移依存） | [`anynum`ライセンス](../licenses/anynum-1.0.1-LICENSE.txt) |
| `fast-xml-builder` | 1.3.2 | MIT | XML構築（推移依存） | [`fast-xml-builder`ライセンス](../licenses/fast-xml-builder-1.3.2-LICENSE.txt) |
| `is-unsafe` | 2.0.3 | MIT | XML parserの安全性判定（推移依存） | [`is-unsafe`ライセンス](../licenses/is-unsafe-2.0.3-LICENSE.txt) |
| `path-expression-matcher` | 1.6.2 | MIT | XML path式の照合（推移依存） | [`path-expression-matcher`ライセンス](../licenses/path-expression-matcher-1.6.2-LICENSE.txt) |
| `strnum` | 2.5.1 | MIT | XML数値・文字列変換（推移依存） | [`strnum`ライセンス](../licenses/strnum-2.5.1-LICENSE.txt) |
| `xml-naming` | 0.3.1 | MIT | XML名検証（推移依存） | [`xml-naming`ライセンス](../licenses/xml-naming-0.3.1-LICENSE.txt) |
| `proper-lockfile` | 4.1.2 | MIT | Electron/CLI間のSession排他実行 | [`proper-lockfile`ライセンス](../licenses/proper-lockfile-4.1.2-LICENSE.txt) |
| `graceful-fs` | 4.2.12 | BlueOak-1.0.0 | `proper-lockfile`のファイルシステム操作（推移依存） | [`graceful-fs`ライセンス](../licenses/graceful-fs-4.2.12-LICENSE.txt) |
| `retry` | 0.12.0 | MIT | `proper-lockfile`の内部再試行処理（推移依存） | [`retry`ライセンス](../licenses/retry-0.12.0-LICENSE.txt) |
| `signal-exit` | 3.0.7 | ISC | 正常終了時のSession lock解放（推移依存） | [`signal-exit`ライセンス](../licenses/signal-exit-3.0.7-LICENSE.txt) |
| `react` | 19.3.1 | MIT | Electron画面の描画 | [`react`ライセンス](../licenses/react-19.3.1-LICENSE.txt) |
| `react-dom` | 19.3.1 | MIT | ReactのDOM描画 | [`react-dom`ライセンス](../licenses/react-dom-19.3.1-LICENSE.txt) |
| `scheduler` | 0.28.0 | MIT | React DOMの描画スケジューリング（推移依存） | [`scheduler`ライセンス](../licenses/scheduler-0.28.0-LICENSE.txt) |

## 任意依存関係

| パッケージ | 固定版 | ライセンス | 用途 | 配置条件 |
|---|---:|---|---|---|
| `@napi-rs/canvas` | 1.2.1 | MIT | PDF.jsの任意Canvas処理 | 描画用の任意依存。配布時は除外する。使用する場合は該当platform packageの通知も必要 |

## 配布ビルド依存

| パッケージ | 固定版 | ライセンス | 用途 | ライセンス本文 |
|---|---:|---|---|---|
| `@electron/packager` | 20.3.1 | BSD-2-Clause | 各OS向けElectronアプリbundleの生成。製品の実行時依存へは含めない | [`@electron/packager`ライセンス](../licenses/electron-packager-20.3.1-LICENSE.txt) |
| `@electron/asar` | 4.3.4 | MIT | bundle内ASARの生成・内容検査。開発時のみ使用 | [`@electron/asar`ライセンス](../licenses/electron-asar-4.3.4-LICENSE.txt) |
| `rolldown` | 1.5.1 | MIT | React描画環境のローカルビルド。開発時のみ使用 | npmパッケージのライセンス本文 |

## Electron・Chromium・Node.js

| コンポーネント | 固定版 | ライセンス | 用途 | 同梱通知 |
|---|---:|---|---|---|
| `electron` | 45.6.1 | MIT | Chromium/Node.js/V8を含むデスクトップ実行環境 | [`Electron`ライセンス本文](../licenses/electron-45.6.1-LICENSE.txt)、runtime bundleにも上流`LICENSE`を保持 |

Electron 45.6.1の実行環境はnpmのElectron packageが取得するplatform bundleに含まれる。bundle内の`LICENSE`がElectronのMIT通知、`LICENSES.chromium.html`がChromiumと同梱Node.js/V8を含む第三者通知の正本であり、配布物へ改変せず保持する。これらはASARの外側にあるため、配布smokeで実際のbundle内ファイルとNode.js/Chromium項目を検査する。

Electron PackagerはNode.js 22.12以上を要求し、Windows、macOS、Linux向けの`.exe`／`.app`／Linux実行bundleを生成する。署名、公証、各OSのインストーラー生成はこのbundle工程に含めない。

`pdfjs-dist`はMozilla PDF.jsのNode配布物で、プロジェクトのMITライセンス表記は変更しない。Apache-2.0の著作権表示とライセンス本文を保持する。npm公開情報もApache-2.0と示している（[pdfjs-dist](https://www.npmjs.com/package/pdfjs-dist)）。

PDF.jsの任意依存`@napi-rs/canvas`はPDF描画用で、抽出処理では不要である。Reactビルドに必要なrolldownのOS別依存を取得するため、npmは任意依存を配置する。CanvasとそのOS別パッケージは配布から除外する。利用する場合は通知と配布条件を再確認する。

EPUBのXML解析には純JavaScriptの`fast-xml-parser`を用いる。`processEntities:false`とし、DTD／ENTITY宣言を拒否したうえでXML標準の組込み文字参照だけを復号する。ZIP展開とCRC検査にはNode.js標準ライブラリを使い、native moduleを追加しない。

プロジェクトのMITライセンスは、依存のライセンスによって変更されない。依存関係・lockfile・配布方式を変更した場合は、本番依存closureと実配布物を再監査し、ライセンス本文・NOTICE・SBOMを更新する。標準の本番依存表は`package-lock.json`の`dev:false`かつ`optional:false`項目と一致させる。Windows x64 bundleではこの文書とnpm依存のライセンス本文をASAR内へ含め、Electron/Chromium/Node.js通知はASAR外のElectron runtime側に保持する。macOS/Linux bundleの実物検査は未完了。

本番依存の検査は、収録本文をインストール済みnpm配布物のライセンスファイルとバイト単位で照合する。`@nodable/entities` 3.1.0のnpm配布物にはライセンスファイルがないため、収録済み本文のSHA-256を固定する。版または本文が変わる際は上流の著作権表示と許諾条件を再確認する。固定値は本文の出典を独立に証明するものではない。配布スモークではASAR内の通知と本文を収録元と照合する。
