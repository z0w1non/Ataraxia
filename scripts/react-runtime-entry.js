import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { createElement } from 'react';
import { mountInitialControls } from '../src/electron/react-initial-controls.js';
import { mountSettingsControls, mountSettingsPages } from '../src/electron/react-settings-controls.js';
import { mountComposer } from '../src/electron/react-composer.js';
import { createAttachmentListRows, createDraftInputSourceRows } from '../src/electron/react-attachment-list.js';
import { createSessionBranchMap } from '../src/electron/react-session-branch-map.js';
import { createTemporaryMessageRows, createRelatedResultRows, createArtifactRows } from '../src/electron/react-conversation-results.js';
import { createReactSessionRow } from '../src/electron/react-session-row.js';
import { ConversationEditFields, ConversationDeleteFields, ConversationImportChoices } from '../src/electron/react-conversation-dialogs.js';
import { ConversationMenuItems, datasetAttributes } from '../src/electron/react-conversation-menu.js';
import { EmojiCategories, FollowUpChoices } from '../src/electron/react-composer-choices.js';
import { RequestQueueRows, SnapshotRows } from '../src/electron/react-operation-lists.js';
import { RagSettingsFields, RagSearchResults, RagDialogControls, ragFields } from '../src/electron/react-rag-settings.js';
import { WorkflowClarificationForm } from '../src/electron/react-workflow-clarification.js';
import { McpResourceFields } from '../src/electron/react-mcp-resource-fields.js';
import { TextComparisonColumn } from '../src/electron/react-text-comparison.js';
import { ModelDirectoryRows } from '../src/electron/react-model-directories.js';
import { RoleplayProfilePanel, RoleplaySelectionOptions, RoleplayEditorFields, RoleplayDialogHeader, RoleplayDialogActions } from '../src/electron/react-roleplay-profiles.js';
import { BackgroundImages, BackgroundFolders } from '../src/electron/react-background-gallery.js';
import { CheckboxRows } from '../src/electron/react-checkbox-rows.js';
import { QuickRequestVariableFields } from '../src/electron/react-quick-request-variables.js';
import { ModelParameterInputs } from '../src/electron/react-model-parameter-inputs.js';
import { ConversationRow, PendingConversationRequestContents } from '../src/electron/react-conversation-row.js';
import { ConversationActions } from '../src/electron/react-conversation-actions.js';
import { CandidateNavigationControls } from '../src/electron/react-conversation-navigation.js';
import { WorkflowDetailsContents, PendingWorkspaceChangeReview } from '../src/electron/react-conversation-workflow.js';
import { PendingWorkflowFields, WorkflowProgress, ConversationMediaProgress } from '../src/electron/react-workflow-progress.js';
import { ProjectMenuItems, ProjectRowHeader, ProjectRenameFields, ProjectProfileFields, ProjectArchiveFields, QuickRequestFields, projectMenuGroups } from '../src/electron/react-project-menu.js';
import { DisplaySettingsScene } from '../src/electron/react-display-settings-scene.js';

Object.defineProperty(globalThis, 'ataraxiaReact', {
  value: Object.freeze({ createRoot, createElement, flushSync, DisplaySettingsScene, mountInitialControls, mountSettingsControls, mountSettingsPages, mountComposer, createAttachmentListRows, createDraftInputSourceRows, createSessionBranchMap,
    createTemporaryMessageRows, createRelatedResultRows, createArtifactRows, createReactSessionRow, ProjectMenuItems, ProjectRowHeader, ProjectRenameFields, ProjectProfileFields, ProjectArchiveFields, QuickRequestFields, projectMenuGroups, ConversationEditFields, ConversationDeleteFields, ConversationImportChoices, ConversationMenuItems, datasetAttributes, PendingWorkflowFields, WorkflowProgress, ConversationMediaProgress, WorkflowDetailsContents, PendingWorkspaceChangeReview, CandidateNavigationControls, ConversationActions, ConversationRow, PendingConversationRequestContents, ModelParameterInputs, QuickRequestVariableFields, CheckboxRows, EmojiCategories, FollowUpChoices, RequestQueueRows, SnapshotRows, RagSettingsFields, RagSearchResults, RagDialogControls, ragFields, WorkflowClarificationForm, McpResourceFields, TextComparisonColumn, ModelDirectoryRows, RoleplayProfilePanel, RoleplaySelectionOptions, RoleplayEditorFields, RoleplayDialogHeader, RoleplayDialogActions, BackgroundImages, BackgroundFolders }),
});
