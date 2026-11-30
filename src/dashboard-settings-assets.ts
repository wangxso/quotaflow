export const dashboardSettingsHtml = `
      <section class="view" data-view-panel="settings" aria-labelledby="view-title">
        <div class="settings-layout">
          <nav class="settings-nav" aria-label="设置分类">
            <button type="button" data-settings-tab="general" aria-current="page">常规</button>
            <button type="button" data-settings-tab="projects">项目仓库</button>
            <button type="button" data-settings-tab="execution">执行与额度</button>
            <button type="button" data-settings-tab="budgets">账户预算</button>
            <button type="button" data-settings-tab="github">GitHub 集成</button>
          </nav>
          <div class="settings-content">
            <div class="settings-heading">
              <div>
                <h2 id="settings-title">常规</h2>
                <p id="settings-description"></p>
              </div>
              <button id="settings-reload" class="secondary-button" type="button">重新读取</button>
            </div>
            <div id="settings-status" class="settings-feedback" role="status" hidden></div>
            <div id="settings-panels"></div>
          </div>
        </div>
      </section>`;

export const dashboardSettingsCss = `
.settings-layout {
  display: grid; grid-template-columns: 176px minmax(0, 1fr); gap: 26px;
  max-width: 1190px; margin-inline: auto; align-items: start;
}
.settings-nav { display: grid; gap: 4px; position: sticky; top: 22px; padding: 5px; }
.settings-nav button {
  min-height: 38px; border: 1px solid transparent; border-radius: 8px; background: transparent;
  color: var(--muted); text-align: left; padding: 0 12px; cursor: pointer; font-size: 13px; white-space: nowrap;
}
.settings-nav button:hover { color: var(--text); background: var(--hover); }
.settings-nav button[aria-current] { color: var(--mint); border-color: var(--line); background: var(--mint-dim); font-weight: 600; }
.settings-content { min-width: 0; }
.settings-heading {
  display: flex; gap: 16px; align-items: flex-start; justify-content: space-between;
  min-height: 56px; margin-bottom: 20px;
}
.settings-heading h2 { font-size: 20px; font-weight: 650; }
.settings-heading p { margin: 6px 0 0; color: var(--muted); font-size: 13px; line-height: 1.55; }
.settings-form, .settings-list, .settings-stack { display: grid; gap: 14px; }
.settings-form[hidden] { display: none; }
.settings-card {
  padding: 20px; min-width: 0; border: 1px solid var(--line);
  border-radius: 12px; background: var(--panel);
}
.settings-card h3 { margin: 0 0 14px; font-size: 14px; font-weight: 650; }
.settings-card > p { margin: 0 0 12px; color: var(--muted); font-size: 12px; line-height: 1.6; }
.settings-card > p:last-child { margin: 12px 0 0; }
.settings-card-heading {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px;
}
.settings-card-heading h3 { margin: 0; overflow-wrap: anywhere; }
.settings-grid {
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 15px 18px;
  padding: 0; border: 0; min-inline-size: 0; margin: 0;
}
.settings-grid[hidden] { display: none; }
.settings-role-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.settings-field { display: grid; gap: 7px; align-content: start; min-width: 0; font-size: 12px; }
.settings-field:has(textarea), .settings-field.is-wide { grid-column: 1 / -1; }
.settings-label { color: var(--text); font-weight: 550; }
.settings-field small { color: var(--muted); font-size: 11px; line-height: 1.5; }
.settings-field input:not([type=checkbox]), .settings-field select, .settings-field textarea {
  width: 100%; min-height: 38px; min-width: 0; padding: 7px 10px;
  border: 1px solid var(--line); border-radius: 7px; background: var(--bg); color: var(--text); font: inherit;
}
.settings-field input[readonly] { color: var(--muted); background: var(--bg-raised); }
.settings-field textarea { resize: vertical; min-height: 62px; line-height: 1.55; }
.settings-field input::placeholder, .settings-field textarea::placeholder { color: var(--faint); }
.settings-field input[type=checkbox] { accent-color: var(--mint); width: 15px; height: 15px; margin: 0; }
.settings-toggle { display: flex; align-items: center; gap: 8px; min-height: 32px; }
.settings-card .settings-grid:not([hidden]) + .settings-stack { margin-top: 16px; }
.settings-quota { margin-top: 18px; }
.settings-quota-manual { border: 0; padding: 0; margin: 0; min-inline-size: 0; }
.settings-quota-manual[hidden], .settings-quota-live[hidden] { display: none; }
.settings-quota-live { padding: 12px; border: 1px solid var(--line); border-radius: 8px; color: var(--muted); font-size: 12px; }
.settings-quota-live[data-waiting] { color: var(--amber); }
.settings-quota-row { display: flex; justify-content: space-between; gap: 8px 16px; flex-wrap: wrap; color: var(--muted); }
.settings-quota-row strong { color: var(--text); }
.settings-checks { display: flex; gap: 16px; flex-wrap: wrap; }
.settings-list:empty { display: none; }
.settings-list .settings-card { padding: 16px; }
.settings-list-action { justify-self: start; }
.settings-feedback, .settings-form-error {
  border: 1px solid var(--line); border-radius: 8px; margin: 0 0 14px; padding: 10px 13px;
  color: var(--mint); background: var(--mint-dim); font-size: 12px; line-height: 1.55;
}
.settings-feedback[data-error], .settings-form-error { color: var(--red); background: var(--red-dim); border-color: var(--red-line); }
.settings-form-error { margin: 0; }
.settings-footer {
  position: sticky; bottom: 10px; display: flex; align-items: center; justify-content: space-between; gap: 10px;
  background: var(--panel-strong); border: 1px solid var(--line); box-shadow: var(--shadow);
  border-radius: 10px; padding: 10px 12px; z-index: 1;
}
.settings-form:not([data-dirty="true"]) .settings-footer { display: none; }
.settings-footer small { color: var(--muted); font-size: 12px; }
.settings-footer .task-tools { flex-direction: row; justify-content: flex-end; }
.settings-remove { color: var(--muted); min-height: 30px; }
.settings-remove:hover { color: var(--red); }
.settings-data { display: grid; gap: 0; margin: 0; }
.settings-data > div { display: grid; gap: 6px; padding: 12px 0; border-top: 1px solid var(--line-soft); }
.settings-data > div:last-child { padding-bottom: 0; }
.settings-data dt { color: var(--muted); font-size: 12px; }
.settings-data dd { margin: 0; font: 12px/1.5 var(--mono); overflow-wrap: anywhere; }
.settings-window { border-color: var(--line-soft); background: var(--bg-raised); }
.settings-window .settings-card-heading { margin-bottom: 9px; }
.settings-window h3 { font-size: 12px; }
@media (max-width: 1000px) {
  .settings-layout { grid-template-columns: minmax(0, 1fr); gap: 16px; }
  .settings-nav { display: flex; overflow: auto; position: static; padding: 3px; }
}
@media (max-width: 750px) {
  .settings-role-grid { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 560px) {
  .settings-heading { margin-bottom: 12px; }
  .settings-nav { flex-wrap: wrap; overflow: visible; gap: 3px; }
  .settings-nav button { min-height: 35px; padding-inline: 7px; font-size: 12px; }
  .settings-card { padding: 15px; }
  .settings-grid { grid-template-columns: minmax(0, 1fr); }
  .settings-footer { bottom: 6px; }
}
`;

export const dashboardSettingsJs = String.raw`
const settingsTabs = {
  general: ['常规', '配置文件与本地数据位置'],
  projects: ['项目仓库', '设置默认项目、仓库映射和允许发布的分支。'],
  execution: ['执行与额度', '分配角色使用的执行代理与模型，设置通道额度和并发。'],
  budgets: ['账户预算', '设置每个账户的滚动预算、保留量和每次执行预留。'],
  github: ['GitHub 集成', '配置机器人批准、必需检查和仓库事件接收。'],
};
let settingsTab = 'general';
let settingsSnapshot = null;
let settingsLoading = false;
let settingsSaving = false;

function settingsFeedback(message, error = false) {
  const output = $('#settings-status');
  output.hidden = !message;
  output.toggleAttribute('data-error', error);
  output.textContent = message || '';
}

function settingsSelect(section) {
  if (!Object.hasOwn(settingsTabs, section)) return;
  if (settingsTab !== section && !settingsLoading && !settingsSaving && !settingsSnapshot?.runtimeRestartRequired) {
    settingsFeedback(null);
  }
  settingsTab = section;
  $$('[data-settings-tab]').forEach((button) => {
    if (button.dataset.settingsTab === section) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  $('#settings-title').textContent = settingsTabs[section][0];
  $('#settings-description').textContent = settingsTabs[section][1];
  $$('[data-settings-panel]').forEach((panel) => { panel.hidden = panel.dataset.settingsPanel !== section; });
}

function openSettings(section) {
  settingsSelect(section);
  selectView('settings');
}

function syncSettingsButtons() {
  $('#settings-reload').disabled = settingsLoading || settingsSaving;
  $$('.settings-form').forEach((form) => {
    form.querySelector('[type=submit]').disabled = settingsSaving || form.dataset.dirty !== 'true';
    form.querySelector('[data-settings-reset]').disabled = settingsSaving || form.dataset.dirty !== 'true';
  });
}

async function loadSettings(reload = false) {
  if (settingsLoading || settingsSaving || (settingsSnapshot && !reload)) return;
  if (reload && $('.settings-form[data-dirty="true"]') && !window.confirm('重新读取会丢弃尚未保存的更改。继续吗？')) return;
  settingsLoading = true;
  syncSettingsButtons();
  settingsFeedback('正在读取配置…');
  try {
    settingsSnapshot = await api('/api/settings');
    $('#settings-panels').replaceChildren(...Object.keys(settingsTabs).map(settingsPanel));
    renderSettingsQuotas();
    settingsSelect(settingsTab);
    settingsFeedback(settingsSnapshot.runtimeRestartRequired ? '数据位置已经变化，需重启服务后生效。' : null);
  } catch (error) {
    settingsFeedback(errorMessage(error, '无法读取配置，请重试。'), true);
  } finally {
    settingsLoading = false;
    syncSettingsButtons();
  }
}

function localInputTime(value) {
  if (value === null || value === undefined) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.valueOf())) return '';
  return new Date(value - date.getTimezoneOffset() * 60000).toISOString().slice(0, 23);
}

function settingsField(key, caption, data, options = {}) {
  const type = options.type || 'text';
  const label = element('label', 'settings-field');
  if (options.wide) label.classList.add('is-wide');
  const text = element('span', 'settings-label', caption);
  const input = element(type === 'select' ? 'select' : type === 'lines' ? 'textarea' : 'input');
  const initial = data[key];
  if (type === 'select') {
    for (const [value, name] of options.choices) {
      const choice = element('option', null, name);
      choice.value = value;
      input.append(choice);
    }
  } else if (type !== 'lines') {
    input.type = type === 'time' ? 'datetime-local' : type === 'seconds' ? 'number' : type;
  }
  if (options.placeholder) input.placeholder = options.placeholder;
  if (options.required) input.required = true;
  if (options.readOnly) input.readOnly = true;
  if (options.min !== undefined) input.min = options.min;
  if (options.max !== undefined) input.max = options.max;
  if (options.step !== undefined || type === 'time') input.step = options.step ?? '0.001';
  if (type === 'checkbox') {
    input.checked = Boolean(initial);
    const toggle = element('span', 'settings-toggle');
    toggle.append(input, text);
    label.append(toggle);
  } else {
    if (type === 'lines') {
      input.rows = options.rows || 2;
      input.value = (initial || []).join('\n');
    } else if (type === 'time') input.value = localInputTime(initial);
    else if (type === 'seconds') input.value = initial == null ? '' : initial / 1000;
    else input.value = initial ?? '';
    label.append(text, input);
  }
  if (options.hint) label.append(element('small', null, options.hint));
  const initialInput = input.value;
  const value = () => {
    if (type === 'checkbox') return input.checked;
    if (type === 'lines') return input.value.split('\n').map((line) => line.trim()).filter(Boolean);
    if (!input.value && options.empty !== undefined) return options.empty;
    if (type === 'number') return input.value === '' ? undefined : input.valueAsNumber;
    if (type === 'seconds') return input.value === '' ? undefined : Math.round(input.valueAsNumber * 1000);
    if (type === 'time') return input.value === initialInput && initial != null ? initial : new Date(input.value).getTime();
    return input.value.trim();
  };
  return { node: label, input, key, value };
}

function settingsFields(data, specifications) {
  const node = element('fieldset', 'settings-grid');
  const fields = specifications.map(([key, label, options]) => settingsField(key, label, data, options));
  node.append(...fields.map((item) => item.node));
  return { node, read: () => Object.fromEntries(fields.map((field) => [field.key, field.value()])) };
}

function settingsCard(title, content) {
  const card = element('section', 'settings-card');
  card.append(element('h3', null, title), content);
  return card;
}

function settingsItems(data, build, addLabel, updated) {
  const node = element('div', 'settings-stack');
  const list = element('div', 'settings-list');
  const items = [];
  function append(value, existing) {
    const item = build(value, existing);
    const heading = element('div', 'settings-card-heading');
    const remove = element('button', 'text-button settings-remove', '移除');
    remove.type = 'button';
    remove.addEventListener('click', () => {
      items.splice(items.indexOf(item), 1);
      item.node.remove();
      updated();
    });
    heading.append(element('h3', null, item.title), remove);
    item.node.prepend(heading);
    items.push(item);
    list.append(item.node);
  }
  data.forEach((item) => append(item, true));
  const add = element('button', 'secondary-button settings-list-action', addLabel);
  add.type = 'button';
  add.addEventListener('click', () => {
    append({}, false);
    updated();
    items.at(-1)?.node.querySelector('input, select, textarea')?.focus();
  });
  node.append(list, add);
  return { node, read: () => items.map((item) => item.read()) };
}

function settingsProjects(data, updated) {
  const defaults = settingsFields(data, [
    ['defaultRepo', '默认项目路径', { wide: true, placeholder: '/path/to/project', hint: '用于新建任务。可填写绝对路径或相对于配置文件的路径。' }],
  ]);
  const projects = settingsItems(data.items, (value, existing) => {
    const fields = settingsFields({ remote: 'origin', maxCiRerunsPerHead: 1, ...value }, [
      ['repository', 'GitHub 仓库', { required: true, readOnly: existing, placeholder: '所有者/仓库' }],
      ['repoPath', '本地仓库路径', { required: true, placeholder: '/path/to/project' }],
      ['remote', 'Git 远端', { placeholder: 'origin' }],
      ['maxCiRerunsPerHead', '每个提交最多复跑', { type: 'number', min: 0, max: 5, required: true }],
      ['branchPrefixes', '允许的分支前缀', { type: 'lines', required: true, placeholder: 'quotaflow/', hint: '每行一个。工作台使用首个前缀创建发布分支。' }],
      ['allowForks', '允许来自派生仓库的请求', { type: 'checkbox', wide: true }],
    ]);
    const node = element('section', 'settings-card');
    node.append(fields.node);
    return {
      node, title: value.repository || '新项目',
      read() {
        const row = fields.read();
        return { ...row, remote: row.remote || undefined };
      },
    };
  }, '添加项目', updated);
  const node = element('div', 'settings-stack');
  node.append(settingsCard('默认项目', defaults.node), projects.node);
  return { node, read: () => ({ ...defaults.read(), items: projects.read() }) };
}

const settingsProviderChoices = [
  ['native', '原生服务'], ['local', '本地运行'], ['magpie', 'Magpie 网关'],
];

function renderSettingsQuotas() {
  const windowNames = { '5 hours': '5 小时', '7 days': '7 天', Weekly: '每周', Month: '月度' };
  const percent = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 });
  $$('[data-magpie-quota]').forEach((output) => {
    const id = output.dataset.magpieQuota;
    const quota = state.budgets.lanes.find((lane) => lane.id === id)?.magpieQuota;
    output.toggleAttribute('data-waiting', Boolean(quota?.reason));
    if (!quota) {
      output.textContent = id ? '正在等待读取 Magpie 额度。' : '保存设置后自动同步。';
      return;
    }
    const status = quota.reason ? labelFor(labels.laneWait, quota.reason, '等待额度') : 'Magpie 额度已同步';
    output.replaceChildren(element('span', null, status + (quota.observedAt ? ' · 观测于 ' + formatDate(quota.observedAt) : '')));
    for (const window of quota.windows) {
      const row = element('div', 'settings-quota-row');
      const name = labelFor(windowNames, window.name, window.name);
      const remaining = window.unlimited ? '不限额' : '剩余 ' + percent.format(window.remainingPercent) + '%';
      row.append(element('strong', null, name + ' · ' + remaining),
        element('span', null, window.resetAt ? '重置于 ' + formatDate(window.resetAt) : '暂无重置时间'));
      output.append(row);
    }
  });
}

function settingsExecution(data, updated) {
  const automaticChoice = ['', '自动选择（按通道优先级）'];
  const roleFields = [
    ['coordinator', '协调者', '负责首页对话和制定计划。'],
    ['worker', '工作者', '执行代码修改和测试。'],
    ['reviewer', '审查者', '执行只读审查，包括从 PR 创建的审查。'],
  ].map(([key, label, hint]) => settingsField(key, label, {}, { type: 'select', choices: [automaticChoice], hint }));
  const commandLanes = new Set(data.items.filter((lane) => lane.hasCommand).map((lane) => lane.id));
  const roleGrid = element('fieldset', 'settings-grid settings-role-grid');
  roleGrid.append(...roleFields.map((field) => field.node));
  const roleCard = settingsCard('角色的执行代理与模型', roleGrid);
  roleGrid.before(element('p', null, '选项来自下方的执行通道。需要其他代理或模型时，可添加通道。'));
  const providers = element('div', 'settings-checks');
  const choices = settingsProviderChoices.map(([key, label]) =>
    settingsField(key, label, { [key]: data.allowedProviders.includes(key) }, { type: 'checkbox' }));
  providers.append(...choices.map((choice) => choice.node));
  const routed = settingsField('allowMagpie', '允许经由 Magpie 路由执行', data, {
    type: 'checkbox', hint: '启动该通道时，任务内容会发往已配置的 Magpie 网关。',
  });
  const routing = element('div', 'settings-stack');
  routing.append(providers, routed.node);
  const lanes = settingsItems(data.items, (value, existing) => {
    const fields = settingsFields({ agent: 'codex', provider: 'native', priority: 50, slots: 1, ...value }, [
      ['id', '通道编号', { required: true, readOnly: existing, placeholder: 'codex-native' }],
      ['agent', '执行代理', { type: 'select', choices: [['codex', 'Codex'], ['opencode', 'OpenCode']] }],
      ['provider', '服务来源', { type: 'select', choices: settingsProviderChoices }],
      ['model', '模型名称', { required: true }],
      ['account', '额度账户', { required: true, hint: '同一账户的通道共享并发与预算。' }],
      ['slots', '并发数', { type: 'number', min: 1, required: true }],
      ['priority', '优先级', { type: 'number', step: 'any', required: true }],
      ['timeoutMs', '执行超时（秒）', { type: 'seconds', min: 1, step: 'any', placeholder: '使用代理默认值' }],
      ['executable', '代理可执行文件', { wide: true, placeholder: '使用默认命令' }],
      ['endpoint', '服务地址', { wide: true, placeholder: value.hasEndpoint ? '已设置，留空沿用' : '例如 http://127.0.0.1:3425/v1' }],
      ...(value.hasEndpoint ? [['resetEndpoint', '清除自定义服务地址', { type: 'checkbox', wide: true }]] : []),
    ]);
    const windows = settingsItems(value.windows || [], (window) => {
      const fields = settingsFields({ reserve: 0, ...window }, [
        ['key', '窗口名称', { required: true, placeholder: '每日额度' }],
        ['remaining', '剩余额度', { type: 'number', min: 0, step: 'any', empty: null, placeholder: '未知' }],
        ['reserve', '保留额度', { type: 'number', min: 0, step: 'any', required: true }],
        ['observedAt', '观测时间', { type: 'time', required: true }],
        ['resetAt', '重置时间', { type: 'time', required: true }],
      ]);
      const node = element('section', 'settings-card settings-window');
      node.append(fields.node);
      return { node, title: window.key || '额度窗口', read: fields.read };
    }, '添加额度窗口', updated);
    const source = settingsField('quotaSource', '额度来源', { quotaSource: value.magpieQuota ? 'magpie' : 'manual' }, {
      type: 'select', choices: [['manual', '手动观测'], ['magpie', 'Magpie 自动同步']],
    });
    const modelProvider = value.model?.includes('/') ? value.model.split('/')[0] : '';
    const automatic = settingsFields({ provider: modelProvider, reservePercent: 0, ...value.magpieQuota }, [
      ['provider', 'Magpie 上游服务', { required: true, placeholder: '例如 opencode-go' }],
      ['user', 'Magpie 账户标识', { placeholder: '唯一账户可留空', hint: '同一上游有多个账户时，填写对应的账户标识。' }],
      ['reservePercent', '保留额度（%）', { type: 'number', min: 0, max: 100, step: 'any', required: true }],
    ]);
    const manual = element('fieldset', 'settings-stack settings-quota-manual');
    manual.append(windows.node);
    const live = element('div', 'settings-stack settings-quota-live');
    live.dataset.magpieQuota = value.magpieQuota ? value.id : '';
    const quota = element('div', 'settings-stack settings-quota');
    quota.append(source.node, automatic.node, live, manual);
    const node = element('section', 'settings-card');
    if (value.hasCommand) node.append(element('p', null, '已配置自定义启动命令。'));
    node.append(fields.node, quota);
    function syncQuotaMode() {
      source.input.disabled = fields.read().provider !== 'magpie';
      if (source.input.disabled) source.input.value = 'manual';
      const syncing = source.value() === 'magpie';
      automatic.node.hidden = automatic.node.disabled = !syncing;
      live.hidden = !syncing;
      manual.hidden = manual.disabled = syncing;
    }
    syncQuotaMode();
    fields.node.addEventListener('change', syncQuotaMode);
    source.input.addEventListener('change', syncQuotaMode);
    return {
      node, title: value.id || '新执行通道',
      read() {
        const lane = fields.read();
        const syncing = source.value() === 'magpie';
        const { provider, user, reservePercent } = automatic.read();
        return {
          ...lane,
          executable: lane.executable || undefined,
          windows: syncing ? (value.windows || []) : windows.read(),
          magpieQuota: syncing ? { provider, reservePercent, ...(user ? { user } : {}) } : null,
        };
      },
    };
  }, '添加执行通道', () => {
    syncRoleChoices();
    updated();
  });
  function syncRoleChoices(initial = {}) {
    const available = lanes.read().filter((lane) => lane.id && lane.model);
    for (const field of roleFields) {
      const selected = initial[field.key] ?? field.value();
      const eligible = available.filter((lane) => field.key === 'worker' || !commandLanes.has(lane.id));
      const options = [automaticChoice, ...eligible.map((lane) => {
        const agent = commandLanes.has(lane.id) ? '自定义命令' : labelFor(labels.agent, lane.agent, lane.agent);
        return [lane.id, agent + ' · ' + lane.model + ' · ' + lane.id];
      })];
      const unavailable = Boolean(selected) && !eligible.some((lane) => lane.id === selected);
      if (unavailable) options.push([selected, '通道不可选 · ' + selected]);
      field.input.replaceChildren(...options.map(([value, title]) => {
        const option = element('option', null, title);
        option.value = value;
        return option;
      }));
      field.input.value = selected;
      field.input.setCustomValidity(unavailable ? '请选择有效的执行通道。' : '');
    }
  }
  syncRoleChoices(data.roleLanes);
  lanes.node.addEventListener('input', () => syncRoleChoices());
  roleGrid.addEventListener('change', () => syncRoleChoices());
  const node = element('div', 'settings-stack');
  node.append(roleCard, settingsCard('允许的服务来源', routing), lanes.node);
  return {
    node,
    read: () => ({
      allowedProviders: choices.filter((choice) => choice.value()).map((choice) => choice.key),
      allowMagpie: routed.value(),
      roleLanes: Object.fromEntries(roleFields.map((field) => [field.key, field.value()]).filter(([, value]) => value)),
      items: lanes.read(),
    }),
  };
}

function settingsBudgets(data, updated) {
  const policies = settingsItems(data, (value, existing) => {
    const fields = settingsFields({ unit: 'usd', reserve: 0, holdPerAttempt: 0, windowMs: 86400000, ...value }, [
      ['account', '账户名称', { required: true, readOnly: existing }],
      ['unit', '预算单位', { required: true, placeholder: 'usd' }],
      ['limit', '预算上限', { type: 'number', min: 0, step: 'any', required: true }],
      ['windowMs', '滚动窗口（秒）', { type: 'seconds', min: 1, step: 'any', required: true }],
      ['reserve', '保留金额', { type: 'number', min: 0, step: 'any', required: true }],
      ['holdPerAttempt', '每次执行预留', { type: 'number', min: 0, step: 'any', required: true }],
    ]);
    const node = element('section', 'settings-card');
    node.append(fields.node);
    return { node, title: value.account || '新预算策略', read: fields.read };
  }, '添加预算策略', updated);
  return { node: policies.node, read: () => ({ items: policies.read() }) };
}

function settingsIntegration(title, caption, value, defaults, specifications) {
  const enabled = settingsField('enabled', caption, { enabled: Boolean(value) }, { type: 'checkbox' });
  const fields = settingsFields({ ...defaults, ...value }, specifications);
  const node = element('div', 'settings-stack');
  function update() { fields.node.hidden = fields.node.disabled = !enabled.value(); }
  enabled.input.addEventListener('input', update);
  update();
  node.append(enabled.node, fields.node);
  return { node: settingsCard(title, node), read: () => enabled.value() ? fields.read() : null };
}

function settingsGitHub(data) {
  const approval = settingsField('allowBotApprovals', '允许 GitHub App 的批准计入门禁', data, {
    type: 'checkbox', hint: '协调者确认后，应用会为当前提交提交正式批准。',
  });
  const app = settingsIntegration('GitHub App', '配置 GitHub App', data.app, {}, [
    ['appId', '应用编号', { type: 'number', min: 1, required: true }],
    ['installationId', '安装编号', { type: 'number', min: 1, required: true }],
    ['privateKeyPath', '私钥文件路径', {
      type: 'password', wide: true, required: !data.app?.hasPrivateKey,
      placeholder: data.app?.hasPrivateKey ? '已设置，留空沿用' : '本机 .pem 文件路径',
    }],
  ]);
  const webhook = settingsIntegration('Webhook', '配置 Webhook 接收服务', data.webhook, {
    host: '127.0.0.1', port: 8787, path: '/github/webhook', secretEnv: 'GITHUB_WEBHOOK_SECRET', fetchGate: true,
  }, [
    ['host', '监听地址', { required: true }],
    ['port', '端口', { type: 'number', min: 1, max: 65535, required: true }],
    ['path', '接收路径', { required: true }],
    ['secretEnv', '签名密钥变量名', { required: true, hint: '填写启动环境中的变量名。' }],
    ['tokenEnv', '访问令牌变量名', { placeholder: '使用 GitHub App' }],
    ['fetchGate', '接收事件时读取当前合并门禁', { type: 'checkbox' }],
    ['requiredChecks', '必需检查名称', { type: 'lines', hint: '每行一个。留空时评估当前提交上已有的检查。' }],
  ]);
  webhook.node.append(element('p', null, '监听地址、端口、接收路径和变量名由 Webhook 服务启动时读取。'));
  const node = element('div', 'settings-stack');
  node.append(settingsCard('合并门禁', approval.node), app.node, webhook.node);
  return {
    node,
    read() {
      const service = webhook.read();
      if (service && !service.tokenEnv) delete service.tokenEnv;
      return { allowBotApprovals: approval.value(), app: app.read(), webhook: service };
    },
  };
}

function settingsGeneral(snapshot) {
  const list = element('dl', 'settings-data');
  for (const [key, value] of [
    ['配置文件', snapshot.file], ['任务与审计数据库', snapshot.database], ['独立工作树目录', snapshot.worktreeRoot],
  ]) {
    const item = element('div');
    item.append(element('dt', null, key), element('dd', null, value));
    list.append(item);
  }
  const panel = settingsCard('存储位置', list);
  panel.dataset.settingsPanel = 'general';
  return panel;
}

function settingsPanel(section) {
  if (section === 'general') return settingsGeneral(settingsSnapshot);
  const form = element('form', 'settings-form');
  form.noValidate = true;
  form.dataset.settingsPanel = section;
  const dirty = element('small', null, '配置已保存');
  const error = element('div', 'settings-form-error');
  error.setAttribute('role', 'alert');
  error.hidden = true;
  const update = () => {
    form.dataset.dirty = 'true';
    dirty.textContent = '有未保存的更改';
    error.hidden = true;
    syncSettingsButtons();
  };
  const builders = { projects: settingsProjects, execution: settingsExecution, budgets: settingsBudgets, github: settingsGitHub };
  const editor = builders[section](settingsSnapshot[section], update);
  const footer = element('footer', 'settings-footer');
  const actions = element('div', 'task-tools');
  const reset = element('button', 'secondary-button', '取消更改');
  const save = element('button', 'primary-button', '保存设置');
  reset.type = 'button';
  reset.dataset.settingsReset = '';
  save.type = 'submit';
  reset.disabled = save.disabled = true;
  reset.addEventListener('click', () => form.replaceWith(settingsPanel(section)));
  actions.append(reset, save);
  footer.append(dirty, actions);
  form.append(editor.node, error, footer);
  form.addEventListener('input', update);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (settingsSaving || form.dataset.dirty !== 'true') return;
    if (!form.checkValidity()) {
      const invalid = form.querySelector(':invalid:not(form, fieldset)');
      const label = invalid?.closest('label')?.querySelector('.settings-label')?.textContent;
      error.textContent = label ? '请核对「' + label + '」的值。' : '请核对表单中未填写或超出范围的项目。';
      error.hidden = false;
      invalid?.focus();
      return;
    }
    settingsSaving = true;
    form.inert = true;
    syncSettingsButtons();
    settingsFeedback('正在保存设置…');
    try {
      if (!state.session) await refresh();
      if (!state.session) throw new DashboardRequestError('工作台会话不可用，请刷新后重试。');
      const response = await fetch('/api/settings', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', 'x-quotaflow-csrf': state.session.csrfToken },
        body: JSON.stringify({ revision: settingsSnapshot.revision, section, values: editor.read() }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new DashboardRequestError(result.detail || requestError(result, response.status).message);
      settingsSnapshot = result;
      form.replaceWith(settingsPanel(section));
      settingsSelect(settingsTab);
      settingsFeedback(result.runtimeRestartRequired
        ? '设置已保存。数据位置变化将在重启服务后生效。'
        : result.webhookRestartRequired ? '设置已保存。Webhook 监听设置将在该服务重启后生效。' : '设置已保存。');
      await refresh();
      connectEventStream();
    } catch (failure) {
      settingsFeedback(null);
      error.textContent = errorMessage(failure, '设置保存失败，请重新读取后核对配置。');
      error.hidden = false;
    } finally {
      settingsSaving = false;
      form.inert = false;
      syncSettingsButtons();
    }
  });
  return form;
}

function bindSettings() {
  $$('[data-settings-tab]').forEach((button) =>
    button.addEventListener('click', () => settingsSelect(button.dataset.settingsTab)));
  $$('[data-open-settings]').forEach((button) =>
    button.addEventListener('click', () => openSettings(button.dataset.openSettings)));
  $('#settings-reload').addEventListener('click', () => void loadSettings(true));
  window.addEventListener('beforeunload', (event) => {
    if ($('.settings-form[data-dirty="true"]')) event.preventDefault();
  });
}
`;
