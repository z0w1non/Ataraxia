Languages: [日本語](../../../README.md) | English

# Ataraxia

Ataraxia is local software built with PowerShell and KoboldCpp. This README covers setup, the GUI, configuration, development, and the current conversation flow from a user query through a Core-generated workflow to role results and the reporter's final response. The former task persistence model has been retired; see the [technical specification](../../SPECIFICATION.md) for the current interaction and display model.

![Ataraxia project cover](../../../assets/splash/ataraxia-project-cover.png)

## Requirements

- Windows PowerShell 5.1 or PowerShell 7+
- KoboldCpp with a local GGUF model
- Windows desktop PowerShell for the built-in WPF GUI

No PowerShell modules or local web server are required. Available GUI and CLI functions are described in their current screens and command help.

## Configure

Copy `configs/config.example.json` to `configs/config.json`. The default project name is `Ataraxia`. Set the language and formatting options as needed. KoboldCpp connection, model, startup arguments, and generation parameters are in `configs/koboldcpp-settings.json`.

The GUI starts the separate initializer in the background when the configured KoboldCpp executable is missing. It downloads only KoboldCpp, not a model. If the executable is already installed, the GUI starts the server as it opens. It also starts the server when acquisition finishes. To acquire it manually instead, run:

```powershell
pwsh -File .\scripts\Initialize-KoboldCpp.ps1
```

The initializer defaults to `-Build auto`: it selects the CUDA build when Windows reports an NVIDIA display adapter, and the `nocuda` build otherwise. Override it with `-Build cuda`, `-Build nocuda`, or `-Build oldpc` when needed. Add `-Launch` to start KoboldCpp after download and model configuration.

Choose a model yourself, place it under `models/`, and set `paths.model_file`. Ataraxia does not download or recommend models. The repository includes Git-managed generation presets for major model families; user changes, selections, and additional presets are kept in `%LOCALAPPDATA%\Ataraxia\model-parameter-presets.json`, shared across projects and models. Same-stem JSON files beside model files are not loaded.

## GUI

Dialogs, confirmations, text prompts, and file/folder selection use Ataraxia's custom SVG-based interface. Their platform-neutral inputs and results are defined in `configs/gui-dialog-contracts.json`; `scripts/GuiDialogs.ps1` builds localized contracts and routes results through injected contract, text, result, renderer, and path-picker dependencies. `scripts/adapters/WpfDialogAdapter.ps1` only renders contracts and handles WPF interaction, while `scripts/adapters/PowerShellDialogPathAdapter.ps1` supplies filesystem entries. This keeps dialog behavior behind application abstractions while WPF remains the current GUI framework.

The main window and startup splash markup live in `scripts/presentation/` as standalone XAML assets. Project and session actions are coordinated by WPF independent functions in `scripts/GuiApplication.ps1`. `GuiPresentationPort.ps1` defines framework-neutral view updates, actions, deferred callbacks, periodic timers, and responsive delays, while `adapters/WpfGuiViewAdapter.ps1` maps them to WPF controls, events, and dispatcher scheduling and `adapters/WpfSmoothExpanderAdapter.ps1` owns smooth expander animations, `adapters/WpfThemeAdapter.ps1` applies neutral theme palettes to view resources, and `adapters/WpfIconAssetAdapter.ps1` owns SVG file access and WPF geometry conversion; the shell retains composition and remaining event wiring. This boundary currently covers conversation, session, and model lists, status messages, theme/model/session selection, named window and toolbar actions, dynamically registered project/session rows and model parameter events, goal input and conversation scrolling events, Enter submission with Shift+Enter preserved by the WPF adapter, deferred layout updates, process polling, and splash timing. Context menu actions, expansion state, and dynamic view targets are registered through the same port. WPF animation hooks are isolated in the smooth expander adapter. The GUI architecture and remaining migration work are tracked in [`docs/ARCHITECTURE_REDESIGN.md`](../../../docs/ARCHITECTURE_REDESIGN.md).



Launch the standard Windows WPF interface with the thin executable wrapper:

```powershell
.\Ataraxia.exe
```

The interface replaces Windows default control chrome with custom vector templates. The WPF window and taskbar use `assets/branding/ataraxia-app-icon.png`; the executable embeds an ICO generated from the same image. Action icons live in `assets/ui-icons/`; edit these SVG files to adjust their outlines. Every actionable icon control exposes an accessibility name matching its localized tooltip; dynamic controls use the shared Automation Name adapter. Text entry and selection remain native WPF controls for reliable keyboard and accessibility behavior.

The wrapper locates PowerShell 7 (`pwsh.exe`) or Windows PowerShell, then forwards its arguments to `scripts/Start-AtaraxiaGui.ps1`. PowerShell scripts use UTF-8 with BOM so Windows PowerShell 5.1 can read Japanese text correctly. Startup displays `assets/splash/ataraxia-project-cover.png`; branding artwork and the executable icon are stored under `assets/branding/`. Errors do not open dialogs. While the GUI is running, its status area shows the saved log path. Startup failures are written as UTF-8 logs containing PowerShell standard output, standard error, exit code, and exception details under `%LOCALAPPDATA%\Ataraxia\logs` (falling back to `%TEMP%\Ataraxia\logs`). The wrapper includes no PowerShell runtime or third-party library. To skip the startup cover:

If an agent run fails, summarize the latest GUI run without manually copying log lines:

```powershell
pwsh -File .\scripts\Get-AtaraxiaWorkflowDiagnosis.ps1
```

Use `-Path` to inspect another log file or `-AsJson` for machine-readable output. The diagnostic reads logs only and does not include conversation text in its summary.

```powershell
.\Ataraxia.exe -NoSplash
```

Only one GUI is opened for a given configuration file in the current Windows session. Launching it again requests activation of the existing window; a minimized window is restored. A different `-ConfigPath` identifies a separate GUI instance. The second launch does not replace the active window's configuration or other startup options.

Rebuild the wrapper and its classical serif “A” icon on Windows with the built-in .NET Framework C# compiler:

```powershell
pwsh -File .\tools\Build-Ataraxia.ps1
```

The left drawer lists project folders under `projects/`; its controls let you switch, create, or rename projects. Choose Light, Dark, or System for the monochrome interface theme. Status indicators are an exception: KoboldCpp is green when connected, amber while starting, stopping, or awaiting stop confirmation, and red when disconnected. A stop request immediately displays Stopping. If the managed process exits while the KoboldCpp API still responds, the UI shows the short label Stop unconfirmed and disables the action button; the tooltip explains that the API still responds. Connection readiness uses `GET /api/extra/version` to identify KoboldCpp and `GET /api/v1/model` to confirm a loaded text model, with no elapsed-time cutoff. Exiting the GUI also stops the KoboldCpp process that it started. The tracked palette values are defined separately in `configs/gui-themes.json`. The **Model parameters** section starts with `context_size` (1,024–16,384), followed by `max_tokens` (256–16,384). Both use 256-token increments and equally wide numeric inputs. It also provides coarse sliders, precise numeric inputs with increment/decrement buttons, and text inputs for generation settings. Parameter names match the API keys exactly; hover over a name to show its description at the mouse pointer. The context-size slider moves in 256-token steps; other sliders use parameter-specific coarse steps. Seed has no slider, and its input is wide enough to show every digit. Direct numeric entry and increment/decrement controls retain finer precision. Changes are saved to the referenced `configs/koboldcpp-settings.json`. Presets are shared across all projects and models. Built-in presets cannot be overwritten or deleted; those buttons are disabled while one is selected. Use Save as to keep parameter changes in a user preset. User presets can be created, saved, renamed, deleted, and switched. Model files with same-stem JSON files do not override presets.

The right side of the model-selection row holds the KoboldCpp connection indicator and one Start/Stop button. The indicator shows connected, starting, or disconnected. Click **Start KoboldCpp** to launch the configured local executable with the selected model and its settings. While this GUI manages an instance that is starting or running, the same button switches to **Stop KoboldCpp** and stops it. An already reachable API is shown as connected and is not stopped by the GUI. If the configured KoboldCpp executable is missing, the GUI downloads it in the background at startup through the separate initializer. This does not download a model or launch the server; set `paths.model_file` and use Start KoboldCpp when ready. A process started by the GUI is stopped when the GUI closes. An already reachable API is shown as connected and is not stopped by the GUI.

## Specified agent flow and display

Each turn passes prior user queries and reporter answers as Chat API `messages`; the current query and work data go in structured input. Core generates an ordered array of work role IDs and display names without a reporter stage. After validation, the script appends one reporter stage using the display name from its role definition, then invokes every stage in array order. Every role returns structured output with the common `result` field. At invocation, the GUI adds a named, collapsible role result with an empty body. After completion, the shared output field `role_text` appears in that body. The reporter also has a role result, then displays its `response_text` as separate selectable final-answer text. See the [technical specification](../../SPECIFICATION.md) and [declarative requirements](../../REQUIREMENTS.md) for details.
## Architecture and policy

The previous persisted task model is retired. `AgentHarness.ps1` applies workspace safety checks and the configured command allowlist. WPF-independent GUI processing lives in modules such as `GuiApplication.ps1`.

Context compression stops with a specific error when its summary does not reduce token count. Workspace file snapshots and supported media share one directory inventory per prompt build.

The architecture target uses cohesive domain and application modules, explicit ports for external effects, adapters for infrastructure, and CLI/GUI composition roots. Domain rules remain independent of WPF, filesystems, HTTP, and processes. The process runner is the first explicit port/adapter slice: `AgentHarness.ps1` validates and delegates, `PowerShellProcessRunner.ps1` owns OS process creation, and `Invoke-Agent.ps1` wires them. GUI redirected-output temp paths, incremental line selection, and cleanup are isolated in `PowerShellGuiProcessOutputAdapter.ps1`; KoboldCpp endpoint interpretation and reachability checks use the application model and `TcpConnectionAdapter.ps1`, while its GUI launch plan is assembled in the application model; Windows system theme detection is isolated in `WindowsSystemThemeAdapter.ps1`; project/session drawer controls and model parameter controls are rendered by `WpfProjectDrawerAdapter.ps1` and `WpfModelParameterAdapter.ps1`; dialog result interpretation is framework-neutral, WPF rendering and path enumeration are in separate adapters. The current large scripts are scheduled for incremental vertical-slice decomposition; the target layers, dependency rules, current module assessment, and migration gates are in [`docs/ARCHITECTURE_REDESIGN.md`](../../../docs/ARCHITECTURE_REDESIGN.md).

User-owned, declarative product outcomes and constraints are recorded separately in [`docs/REQUIREMENTS.md`](../../../docs/REQUIREMENTS.md). The user can edit that file directly or explicitly ask the agent to update it. When asked to implement requirements, the agent derives and executes an ordered development plan while preserving the user's requirement statements and acceptance criteria.

The project is test-driven. Run the PowerShell checks with:

```powershell
pwsh -File .\tests\run_tests.ps1
```

Tests are derived from observable behavior and invariants. Important paths cover normal input, boundaries, rejection, and dependency failures, including checks that rejected operations have no side effects. Review coverage against requirements and risks rather than line coverage alone. The default unit suite never opens the GUI or loads WPF assemblies. It tests the WPF-independent GUI application models and injected ports with fakes, including project-operation recovery and the ordered persistence of user presets and shared model settings. To exercise real WPF controls, settings selectors, theme resources, and conversation templates without displaying a window or launching Ataraxia, run `pwsh -STA -File .\tests\run_wpf_control_tests.ps1`. To explicitly run the Windows GUI launch integration smoke tests, pass `-GuiIntegration` to `tests/run_tests.ps1`. Inherited environment variables cannot enable them. See [`docs/SPECIFICATION.md`](../../../docs/SPECIFICATION.md) for the full method, [`AGENTS.md`](../../../AGENTS.md) for repository contributor rules, and [`docs/AGENTS.md`](../../../docs/AGENTS.md) for documentation-specific rules.

JSON inputs are read as bounded UTF-8 files, model replies must contain a JSON document, and declared schemas are enforced locally. Prompt fit is determined only by KoboldCpp token counts for the complete messages and reserved response; it is not estimated or capped by character count. Requests, workspace paths and diffs, API endpoints, and allowlisted command arguments and output are validated at their boundaries.

## Dependencies and licenses

| Component | License / use |
|---|---|
| Ataraxia | MIT; see [LICENSE](../../../LICENSE). |
| PowerShell and Windows WPF | Platform-provided runtimes; no bundled libraries. |
| KoboldCpp | Separate optional executable. Its AGPL-3.0 and bundled-component notices remain applicable. Ataraxia does not redistribute it. |
| GGUF models and user-provided files | Governed by their respective providers and owners. |

Ataraxia does not include model files. Review each model's license and hardware requirements before use. Process separation alone does not settle legal questions about a distribution or integration; assess applicable licenses individually.
