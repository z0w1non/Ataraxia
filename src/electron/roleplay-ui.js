import { squareCropRect, moveSquareCrop, resizeSquareCrop } from './roleplay-crop.js';

export function connectRoleplayUi({ document, api, translate, onSelectionChanged = () => {}, onProfilesChanged = () => {} }) {
  const make = (tag, text, className = '') => {
    const element = document.createElement(tag);
    if (text) element.textContent = translate(text);
    if (className) element.className = className;
    return element;
  };
  const button = (text, icon, action) => {
    const element = make('button', text, 'ui-button button-with-icon');
    element.type = 'button';
    element.dataset.icon = icon;
    element.addEventListener('click', action);
    return element;
  };
  const dialog = (title) => {
    const element = make('dialog', '', 'ui-dialog roleplay-dialog');
    const header = make('div', '', 'ui-dialog-header');
    const heading = make('h3', title);
    const id = 'roleplay-dialog-' + (++dialogId);
    heading.id = id;
    element.setAttribute('aria-labelledby', id);
    header.append(heading, button('閉じる', 'dialog-close', () => element.close('cancel')));
    element.append(header);
    document.querySelector('#dialog-layer').append(element);
    element.addEventListener('close', () => element.remove(), { once: true });
    return element;
  };
  let dialogId = 0;
  const field = (form, label, element) => {
    const row = make('div', '', 'ui-field');
    const caption = make('label', label, 'ui-label');
    caption.append(element);
    row.append(caption);
    form.append(row);
  };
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
      const confirm = button('切り抜きを適用', 'save', () => {
        if (!rect) return;
        const { x, y, size } = rect;
        const output = make('canvas'); output.width = output.height = Math.min(512, size);
        output.getContext('2d').drawImage(image, x, y, size, size, 0, 0, output.width, output.height);
        const result = output.toDataURL('image/png'); resolve(result); modal.close('saved');
      });
      confirm.disabled = true;
      const actions = make('div', '', 'dialog-actions');
      actions.append(button('キャンセル', 'dialog-close', () => modal.close('cancel')), confirm); modal.append(actions);
      image.onload = () => {
        const ratio = Math.min(1, 480 / Math.max(image.naturalWidth, image.naturalHeight));
        canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
        rect = squareCropRect(image.naturalWidth, image.naturalHeight);
        draw(); confirm.disabled = false;
      };
      image.onerror = () => { reject(new Error('Invalid image.')); modal.close('error'); };
      modal.addEventListener('close', () => resolve(null), { once: true });
      image.src = source; modal.showModal();
    });
  }
  function edit(kind, profile, refresh) {
    const modal = dialog(kind === 'persona' ? 'ペルソナを編集' : 'キャラクターを編集');
    const form = make('form');
    const name = make('input', '', 'ui-input');
    name.dataset.roleplayName = '';
    name.required = true; name.maxLength = 200; name.value = profile?.name ?? '';
    const description = make('textarea', '', 'ui-textarea');
    description.dataset.roleplayDescription = '';
    description.maxLength = 32768; description.rows = 8; description.value = profile?.description ?? '';
    description.placeholder = '{{user}} / {{char}}';
    field(form, '名前', name);
    field(form, '説明', description);
    const preview = make('img', '', 'roleplay-icon-preview');
    preview.alt = '';
    preview.hidden = !profile?.has_icon;
    if (profile?.has_icon) void api.icon(kind, profile.id).then((url) => { preview.src = url; }).catch(() => {});
    let icon;
    let iconSource;
    const status = statusFor(form);
    const actions = make('div', '', 'dialog-actions');
    const applyCrop = async (source) => {
      if (!source) return;
      const cropped = await cropIcon(source);
      if (cropped) { icon = cropped; iconSource = source; preview.src = cropped; preview.hidden = false; }
    };
    actions.append(button('アイコンを選択', 'import', async () => {
      try { await applyCrop(await api.chooseIcon()); }
      catch { failed(status); }
    }), button('アイコンを再クロップ', 'edit-last', async () => {
      try { if (!preview.hidden) await applyCrop(iconSource ?? (profile ? await api.iconSource(kind, profile.id) : preview.src)); }
      catch { failed(status); }
    }), button('アイコンを解除', 'remove-directory-reference', () => { icon = null; iconSource = undefined; preview.hidden = true; }),
    button('キャンセル', 'dialog-close', () => modal.close('cancel')));
    const save = make('button', '保存', 'ui-button button-with-icon');
    save.dataset.roleplaySave = '';
    save.type = 'submit'; save.dataset.icon = 'save'; actions.append(save);
    form.append(preview, actions); modal.append(form);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      save.disabled = true;
      try {
        await api.save({ ...(profile ? { id: profile.id } : {}), kind, name: name.value.trim(),
          description: description.value, ...(icon === undefined ? {} : { icon }), ...(iconSource ? { source: iconSource } : {}) });
        modal.close('saved'); await refresh(); onProfilesChanged();
      } catch { failed(status); } finally { save.disabled = false; }
    });
    modal.showModal(); name.focus();
  }
  function remove(profile, refresh) {
    const modal = dialog('プロフィールを削除');
    modal.append(make('p', 'このプロフィールを削除しますか。'));
    const status = statusFor(modal);
    const actions = make('div', '', 'dialog-actions');
    actions.append(button('キャンセル', 'dialog-close', () => modal.close('cancel')),
      button('削除', 'trash', async () => {
        try { await api.remove(profile.kind, profile.id); modal.close('removed'); await refresh(); onProfilesChanged(); }
        catch { failed(status); }
      }));
    modal.append(actions); modal.showModal();
  }
  const panel = document.querySelector('#roleplay-profiles');
  async function refresh() {
    const profiles = await api.list();
    panel.replaceChildren();
    for (const kind of ['persona', 'character']) {
      const section = make('fieldset', '', 'settings-group ui-group');
      section.dataset.roleplayKind = kind;
      section.append(make('legend', kind === 'persona' ? 'ペルソナ' : 'キャラクター'));
      const add = button('追加', 'add', () => edit(kind, null, refresh));
      add.dataset.roleplayAdd = '';
      section.append(add);
      for (const profile of profiles.filter((item) => item.kind === kind)) {
        const row = make('div', '', 'roleplay-profile-row');
        row.dataset.roleplayId = profile.id;
        row.append(profileImage(profile), make('span', profile.name), button('編集', 'edit-last', () => edit(kind, profile, refresh)),
          button('削除', 'trash', () => remove(profile, refresh)));
        section.append(row);
      }
      panel.append(section);
    }
  }
  function profileImage(profile) {
    const image = make('img', '', 'roleplay-profile-icon'); image.alt = '';
    if (profile?.has_icon) void api.icon(profile.kind, profile.id).then((url) => { image.src = url; }).catch(() => {});
    else image.hidden = true;
    return image;
  }
  async function select(project, session) {
    const [{ selection }, profiles] = await Promise.all([api.getSession(project, session), api.list()]);
    const modal = dialog('セッションのロールプレイ設定');
    const form = make('form');
    const selects = {};
    for (const kind of ['persona', 'character']) {
      const group = make('fieldset', '', 'roleplay-selection');
      group.append(make('legend', kind === 'persona' ? 'ペルソナ' : 'キャラクター'));
      const list = make('div', '', 'roleplay-selection-list');
      for (const profile of [null, ...profiles.filter((item) => item.kind === kind)]) {
        const label = make('label', '', 'roleplay-selection-option');
        const radio = make('input', '', 'ui-input'); radio.type = 'radio'; radio.name = 'roleplay-' + kind;
        radio.value = profile?.id ?? ''; radio.checked = radio.value === (selection[kind] ?? '');
        label.append(radio, ...(profile ? [profileImage(profile)] : []), make('span', profile?.name ?? '未選択'));
        radio.addEventListener('change', () => { if (radio.checked) selects[kind] = radio.value; });
        list.append(label);
      }
      selects[kind] = selection[kind] ?? ''; group.append(list); form.append(group);
    }
    const status = statusFor(form);
    const actions = make('div', '', 'dialog-actions');
    actions.append(button('キャンセル', 'dialog-close', () => modal.close('cancel')));
    const save = make('button', '保存', 'ui-button button-with-icon'); save.type = 'submit'; save.dataset.icon = 'save';
    actions.append(save); form.append(actions); modal.append(form);
    form.addEventListener('submit', async (event) => {
      event.preventDefault(); save.disabled = true;
      try { await api.setSession(project, session, { persona: selects.persona, character: selects.character }); modal.close('saved'); onSelectionChanged(project, session); }
      catch { failed(status); } finally { save.disabled = false; }
    });
    modal.showModal();
  }
  if (panel) void refresh().catch(() => { panel.textContent = translate('操作を完了できませんでした。'); });
  async function conversationIcons(project, session) {
    const { profiles } = await api.getSession(project, session);
    return Object.fromEntries(await Promise.all(['persona', 'character'].map(async (kind) => [kind,
      profiles[kind]?.has_icon ? await api.icon(kind, profiles[kind].id) : ''])));
  }
  return { select, conversationIcons };
}
