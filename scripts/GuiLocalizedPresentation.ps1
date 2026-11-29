Set-StrictMode -Version Latest

function New-AtaraxiaGuiLocalizedPresentation([scriptblock]$TextResolver) {
    if($TextResolver -isnot [scriptblock]){throw 'A GUI text resolver is required.'}
    $labelKeys=[ordered]@{
        settings_general='gui_task_settings';runtime_config='gui_runtime_config';theme='gui_theme';settings_model='gui_parameters';thinking_mode='gui_thinking_mode';project_prompt='gui_project_prompt';session_prompt='gui_session_prompt';project_group='gui_projects';recent_sessions='gui_recent_sessions';new_project='gui_new_project';request='gui_request';request_hint='gui_request_hint';session_name='gui_session_name';working_directory='gui_working_directory';model_file='gui_model_file';conversation='gui_conversation';parameter_preset_reload='gui_parameter_preset_reload';parameter_preset_save='gui_parameter_preset_save';parameter_preset_save_as='gui_parameter_preset_save_as';parameter_preset_rename='gui_parameter_preset_rename';parameter_preset_delete='gui_parameter_preset_delete'
    }
    $tooltipKeys=[ordered]@{
        browse_config='gui_browse';open_task='gui_open_task';browse_folder='gui_browse_folder';refresh_models='gui_refresh_models';scroll_to_latest='gui_scroll_to_latest';send_run='gui_send_run';copy_status='gui_copy_status'
    }
    $labels=[ordered]@{};foreach($name in $labelKeys.Keys){$labels[$name]=[string](& $TextResolver ([string]$labelKeys[$name]))}
    $menuLabels=[ordered]@{copy_request=[string](& $TextResolver 'gui_copy_request');edit_request=[string](& $TextResolver 'gui_edit_request')}
    $tooltips=[ordered]@{};foreach($name in $tooltipKeys.Keys){$tooltips[$name]=[string](& $TextResolver ([string]$tooltipKeys[$name]))}
    $themeOptions=@([pscustomobject]@{key='system';label=[string](& $TextResolver 'gui_theme_system')},[pscustomobject]@{key='light';label=[string](& $TextResolver 'gui_theme_light')},[pscustomobject]@{key='dark';label=[string](& $TextResolver 'gui_theme_dark')})
    return [pscustomobject][ordered]@{window_title='';window_tag=[string](& $TextResolver 'gui_copy_request');status_ready=[string](& $TextResolver 'gui_ready');labels=[pscustomobject]$labels;tooltips=[pscustomobject]$tooltips;menu_labels=[pscustomobject]$menuLabels;theme_options=$themeOptions}
}
