import { squareCropRect, moveSquareCrop, resizeSquareCrop } from './roleplay-crop.js';
import { createReactList } from './react-list.js';
import { findRoleplayProfile, prepareRoleplayLibraryImport } from '../domain/roleplay.js';

export function connectRoleplayUi({ document, api, translate, reactRuntime, onSelectionChanged = () => {}, onProfilesChanged = () => {} }) {
  const make = (tag, text, className = '') => {
    const element = document.createElement(tag);
    if (text) element.textContent = translate(text);
    if (className) element.className = className;
    return element;
  };
  const mountPart = (modal, host, component, props) => {
    const view = createReactList(host, reactRuntime);
    view.updateElements([reactRuntime.createElement(component, props)]);
    modal.addEventListener('close', () => view.dispose(), { once: true });
    return view;
  };
  const dialog = (title) => {
    const element = make('dialog', '', 'ui-dialog roleplay-dialog');
    const header = make('div', '', 'ui-dialog-header');
    const id = 'roleplay-dialog-' + (++dialogId);
    element.setAttribute('aria-labelledby', id);
    mountPart(element, header, reactRuntime.RoleplayDialogHeader, {
      id, title: translate(title), closeLabel: translate('閉じる'), onClose: () => element.close('cancel'),
    });
    element.append(header);
    document.querySelector('#dialog-layer').append(element);
    element.addEventListener('close', () => element.remove(), { once: true });
    return element;
  };
  let dialogId = 0;
  const statusFor = (parent) => {
    const status = make('p');
    status.setAttribute('role', 'status');
    parent.append(status);
    return status;
  };
  const failed = (status) => { status.textContent = translate('操作を完了できませんでした。'); };
  function cropIcon(source) {
    return new Promise((resolve, reject) => {
      const modal = dialog('アイコンの範囲を選択');
      const image = make('img');
      const canvas = make('canvas', '', 'roleplay-crop-preview');
      canvas.tabIndex = 0;
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', translate('画像上をドラッグして範囲を移動し、角をドラッグして大きさを変更します。矢印キーでも移動できます。'));
      modal.append(canvas);
      let rect;
      let drag;
      const corners = ({ x, y, size }) => ({ nw: [x, y], ne: [x + size, y], sw: [x, y + size], se: [x + size, y + size] });
      const draw = () => {
        if (!rect) return;
        const { x, y, size } = rect;
        const sx = canvas.width / image.naturalWidth;
        const sy = canvas.height / image.naturalHeight;
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        context.fillStyle = 'rgba(0, 0, 0, 0.55)';
        context.beginPath(); context.rect(0, 0, canvas.width, canvas.height);
        context.rect(x * sx, y * sy, size * sx, size * sy); context.fill('evenodd');
        context.strokeStyle = '#ffffff'; context.lineWidth = 2;
        context.strokeRect(x * sx, y * sy, size * sx, size * sy);
        context.fillStyle = '#ffffff';
        for (const [cx, cy] of Object.values(corners(rect))) context.fillRect(cx * sx - 5, cy * sy - 5, 10, 10);
      };
      const point = (event) => {
        const bounds = canvas.getBoundingClientRect();
        return { x: (event.clientX - bounds.left) * image.naturalWidth / bounds.width,
          y: (event.clientY - bounds.top) * image.naturalHeight / bounds.height,
          tolerance: 12 * image.naturalWidth / bounds.width };
      };
      canvas.addEventListener('pointerdown', (event) => {
        if (!rect || event.button !== 0) return;
        const p = point(event);
        const corner = Object.entries(corners(rect)).find(([, [x, y]]) =>
          Math.abs(p.x - x) <= p.tolerance && Math.abs(p.y - y) <= p.tolerance)?.[0];
        if (!corner && (p.x < rect.x || p.y < rect.y || p.x > rect.x + rect.size || p.y > rect.y + rect.size)) return;
        drag = { id: event.pointerId, corner, start: p, rect: { ...rect } };
        if (event.isTrusted) canvas.setPointerCapture(event.pointerId);
        event.preventDefault();
      });
      canvas.addEventListener('pointermove', (event) => {
        if (!drag || event.pointerId !== drag.id) return;
        const p = point(event);
        rect = drag.corner ? resizeSquareCrop(drag.rect, drag.corner, p.x, p.y, image.naturalWidth, image.naturalHeight)
          : moveSquareCrop(drag.rect, p.x - drag.start.x, p.y - drag.start.y, image.naturalWidth, image.naturalHeight);
        draw();
      });
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        canvas.addEventListener(type, (event) => { if (drag?.id === event.pointerId) drag = undefined; });
      }
      canvas.addEventListener('keydown', (event) => {
        const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
        if (!rect || !delta) return;
        event.preventDefault();
        const step = Math.max(1, Math.round(Math.min(image.naturalWidth, image.naturalHeight) / 100));
        if (event.shiftKey) {
          const change = (delta[0] || delta[1]) * step;
          rect = resizeSquareCrop(rect, 'se', rect.x + rect.size + change, rect.y + rect.size + change,
            image.naturalWidth, image.naturalHeight);
        } else rect = moveSquareCrop(rect, delta[0] * step, delta[1] * step, image.naturalWidth, image.naturalHeight);
        draw();
      });
      const apply = () => {
        if (!rect) return;
        const { x, y, size } = rect;
        const output = make('canvas'); output.width = output.height = Math.min(512, size);
        output.getContext('2d').drawImage(image, x, y, size, size, 0, 0, output.width, output.height);
        const result = output.toDataURL('image/png'); resolve(result); modal.close('saved');
      };
      const actions = make('div', '', 'dialog-actions');
      const cropActions = [
        { id: 'cancel', label: translate('キャンセル'), icon: 'dialog-close', onClick: () => modal.close('cancel') },
        { id: 'confirm', label: translate('切り抜きを適用'), icon: 'save', disabled: true, onClick: apply },
      ];
      const actionsView = mountPart(modal, actions, reactRuntime.RoleplayDialogActions, { actions: cropActions });
      modal.append(actions);
      image.onload = () => {
        const ratio = Math.min(1, 480 / Math.max(image.naturalWidth, image.naturalHeight));
        canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
        rect = squareCropRect(image.naturalWidth, image.naturalHeight);
        draw();
        if (modal.open) actionsView.updateElements([reactRuntime.createElement(reactRuntime.RoleplayDialogActions, {
          actions: cropActions.map((action) => action.id === 'confirm' ? { ...action, disabled: false } : action),
        })]);
      };
      image.onerror = () => { reject(new Error('Invalid image.')); modal.close('error'); };
      modal.addEventListener('close', () => resolve(null), { once: true });
      image.src = source; modal.showModal();
    });
  }
  function edit(kind, profile, refresh, { duplicate = false, newDraft = false, onSaved = () => {} } = {}) {
    const modal = dialog(newDraft ? 'プロフィールを追加' : duplicate ? 'プロフィールを複製' : kind === 'persona' ? 'ペルソナを編集' : 'キャラクターを編集');
    const form = make('form');
    let icon;
    let iconSource;
    const artwork = make('details', '', 'roleplay-artwork');
    artwork.hidden = true;
    const artworkImage = make('img', '', 'roleplay-standing-preview');
    artworkImage.alt = translate('キャラクターの立ち絵');
    artwork.append(make('summary', '立ち絵の元画像'), artworkImage);
    const showArtwork = source => {
      if (kind !== 'character' || !source) return;
      artworkImage.src = source; artwork.hidden = false;
    };
    const applyCrop = async (source) => {
      if (!source) return;
      const cropped = await cropIcon(source);
      if (cropped) { icon = cropped; iconSource = source; preview.src = cropped; preview.hidden = false; showArtwork(source); }
    };
    const view = createReactList(form, reactRuntime);
    view.updateElements([reactRuntime.createElement(reactRuntime.RoleplayEditorFields, {
      profile: duplicate ? { ...profile, name: profile.name.slice(0, 196) + ' (2)' } : profile, translate,
      onChoose: async () => { try { await applyCrop(await api.chooseIcon()); } catch { failed(status); } },
      onCrop: async () => {
        try { if (!preview.hidden) await applyCrop(iconSource ?? (profile ? await api.iconSource(kind, profile.id) : preview.src)); }
        catch { failed(status); }
      },
      onClear: () => { icon = null; iconSource = undefined; preview.hidden = true; artwork.hidden = true; },
      onCancel: () => modal.close('cancel'),
    })]);
    const name = form.querySelector('[data-roleplay-name]');
    const description = form.querySelector('[data-roleplay-description]');
    const preview = form.querySelector('.roleplay-icon-preview');
    const status = form.querySelector('[data-roleplay-status]');
    const save = form.querySelector('[data-roleplay-save]');
    if (profile?.has_icon) void api.icon(kind, profile.id).then((url) => { preview.src = url; }).catch(() => {});
    if (kind === 'character') {
      form.append(artwork);
      if (profile?.has_icon) void api.iconSource(kind, profile.id).then(source => {
        if (icon === undefined) showArtwork(source);
      }).catch(() => {});
    }
    modal.addEventListener('close', () => view.dispose(), { once: true });
    modal.append(form);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      save.disabled = true;
      try {
        await api.save({ ...(duplicate ? { copyFromId: profile.id } : profile && !newDraft ? { id: profile.id } : {}), kind, name: name.value.trim(),
          description: description.value, ...(icon === undefined ? {} : { icon }), ...(iconSource ? { source: iconSource } : {}) });
        modal.close('saved'); onSaved(); await refresh(); onProfilesChanged();
      } catch { failed(status); } finally { save.disabled = false; }
    });
    modal.showModal(); name.focus();
  }
  function remove(profile, refresh) {
    const modal = dialog('プロフィールを削除');
    modal.append(make('p', 'このプロフィールを削除しますか。'));
    const status = statusFor(modal);
    const actions = make('div', '', 'dialog-actions');
    mountPart(modal, actions, reactRuntime.RoleplayDialogActions, { actions: [
      { id: 'cancel', label: translate('キャンセル'), icon: 'dialog-close', onClick: () => modal.close('cancel') },
      { id: 'remove', label: translate('削除'), icon: 'trash', onClick: async () => {
        try { await api.remove(profile.kind, profile.id); modal.close('removed'); await refresh(); onProfilesChanged(); }
        catch { failed(status); }
      } },
    ] });
    modal.append(actions); modal.showModal();
  }
  const panel = document.querySelector('#roleplay-profiles');
  const panelView = panel ? createReactList(panel, reactRuntime) : null;
  const loadIcon = (kind, id) => api.icon(kind, id);
  async function refresh() {
    const profiles = await api.list();
    panelView.updateElements([reactRuntime.createElement(reactRuntime.RoleplayProfilePanel, {
      profiles, translate, loadIcon, onAdd: (kind) => edit(kind, null, refresh),
      onEdit: (profile) => edit(profile.kind, profile, refresh), onRemove: (profile) => remove(profile, refresh),
      onDuplicate: (profile) => edit(profile.kind, profile, refresh, { duplicate: true }),
    })]);
  }
  async function select(project, session) {
    const [{ selection }, profiles] = await Promise.all([api.getSession(project, session), api.list()]);
    const modal = dialog('セッションのロールプレイ設定');
    const form = make('form');
    form.className = 'roleplay-selection-form';
    const selects = {};
    const views = [];
    modal.addEventListener('close', () => { for (const view of views) view.dispose(); }, { once: true });
    for (const kind of ['persona', 'character']) {
      const group = make('fieldset', '', 'roleplay-selection');
      group.append(make('legend', kind === 'persona' ? 'ペルソナ' : 'キャラクター'));
      const list = make('div', '', 'roleplay-selection-list');
      const view = createReactList(list, reactRuntime);
      views.push(view);
      view.updateElements([reactRuntime.createElement(reactRuntime.RoleplaySelectionOptions, {
        kind, profiles: profiles.filter((item) => item.kind === kind), selected: selection[kind] ?? '', translate, loadIcon,
        onSelect: (selectedKind, value) => { selects[selectedKind] = value; },
      })]);
      selects[kind] = selection[kind] ?? ''; group.append(list); form.append(group);
    }
    const status = statusFor(form);
    const actions = make('div', '', 'dialog-actions');
    mountPart(modal, actions, reactRuntime.RoleplayDialogActions, { actions: [
      { id: 'cancel', label: translate('キャンセル'), icon: 'dialog-close', onClick: () => modal.close('cancel') },
      { id: 'save', label: translate('保存'), icon: 'save', type: 'submit' },
    ] });
    const save = actions.querySelector('[data-roleplay-action="save"]');
    form.append(actions); modal.append(form);
    form.addEventListener('submit', async (event) => {
      event.preventDefault(); save.disabled = true;
      try { await api.setSession(project, session, { persona: selects.persona, character: selects.character }); modal.close('saved'); onSelectionChanged(project, session); }
      catch { failed(status); } finally { save.disabled = false; }
    });
    modal.showModal();
  }
  if (panel) void refresh().catch(() => { panelView.updateElements([translate('操作を完了できませんでした。')]); });
  async function conversationIcons(project, session) {
    const { profiles } = await api.getSession(project, session);
    return Object.fromEntries(await Promise.all(['persona', 'character'].map(async (kind) => [kind,
      profiles[kind]?.has_icon ? await api.icon(kind, profiles[kind].id) : ''])));
  }
  async function openProfile(kind, id, options) {
    const profile = findRoleplayProfile(await api.list(), kind, id);
    if (!profile) return false;
    edit(profile.kind, profile, refresh, options);
    return true;
  }
  function importLibrary(entries) {
    const drafts = prepareRoleplayLibraryImport(entries);
    const modal = dialog('プロフィールを追加');
    modal.append(make('p', '書き出しには画像が含まれません。項目ごとに新規作成します。'));
    const label = make('label', 'プロフィールを選択', 'ui-field');
    const select = make('select', '', 'ui-select');
    select.dataset.roleplayImportSelect = '';
    const addOption = (draft, index) => {
      const option = document.createElement('option');
      option.value = String(index);
      option.textContent = draft.name + '（' + translate(draft.kind === 'persona' ? 'ペルソナ' : 'キャラクター') + '）';
      select.append(option);
    };
    drafts.forEach(addOption);
    label.append(select); modal.append(label);
    const actions = make('div', '', 'dialog-actions');
    const button = (text, action) => {
      const control = make('button', text, 'ui-button');
      control.type = 'button'; control.addEventListener('click', action); actions.append(control);
      return control;
    };
    button('キャンセル', () => modal.close('cancel'));
    button('編集', () => {
      const index = Number(select.value), draft = drafts[index];
      if (!draft) return;
      edit(draft.kind, draft, refresh, { newDraft: true, onSaved: () => {
        drafts[index] = null;
        select.querySelector('option[value="' + index + '"]')?.remove();
        if (!select.options.length) modal.close('saved');
      } });
    }).dataset.roleplayImportEdit = '';
    modal.append(actions); modal.showModal(); select.focus();
  }
  return { select, openProfile, importLibrary, conversationIcons, refresh, dispose: () => panelView?.dispose() };
}
