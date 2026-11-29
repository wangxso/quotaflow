export const dashboardChatHtml = `
      <section class="view is-visible" data-view-panel="overview" aria-labelledby="view-title">
        <div class="home-layout">
          <section class="panel home-chat" aria-labelledby="chat-title">
            <header class="home-chat-header">
              <div class="chat-agent">
                <span class="chat-avatar" aria-hidden="true">✧</span>
                <div><h2 id="chat-title">协调智能体</h2><small id="chat-context">通过对话创建工作流</small></div>
              </div>
              <button id="chat-new" type="button" class="secondary-button">新对话</button>
            </header>
            <div id="chat-log" class="home-chat-log" aria-live="polite">
              <div class="chat-welcome">
                <h3>你想交付什么？</h3>
                <p>描述目标和验收条件。协调智能体会给出可确认的执行计划。</p>
                <div class="chat-suggestions">
                  <button type="button" class="secondary-button" data-chat-suggestion="修复问题，运行相关测试，再安排只读审查。问题是：">修复并审查</button>
                  <button type="button" class="secondary-button" data-chat-suggestion="对当前代码做一次只读审查，列出发现的问题、位置和建议。重点关注：">只读审查</button>
                </div>
              </div>
            </div>
            <div id="chat-error" class="chat-error" hidden role="alert"></div>
            <form id="chat-form" class="home-composer" method="dialog">
              <div class="chat-input">
                <label for="chat-message" class="sr-only">工作流目标</label>
                <textarea id="chat-message" rows="3" maxlength="2000" placeholder="描述你想完成的工作…" required></textarea>
                <div class="chat-controls">
                  <label><span class="sr-only">工作流项目</span><select id="chat-repository"></select></label>
                  <button id="chat-send" class="primary-button" type="submit" disabled>发送 <span aria-hidden="true">↑</span></button>
                </div>
              </div>
              <div id="chat-setup" class="chat-setup" hidden>
                <span id="chat-setup-text"></span>
                <button id="chat-settings" type="button" class="text-button" data-open-settings="projects">打开设置</button>
              </div>
            </form>
          </section>
          <aside class="home-status" aria-labelledby="workflow-status-title">
            <section class="panel">
              <div class="panel-heading">
                <h2 id="workflow-status-title">工作流状态</h2>
                <button class="text-button" type="button" data-open-guide aria-haspopup="dialog">操作指引</button>
              </div>
              <div id="workflow-cards" class="workflow-cards"></div>
            </section>
            <div class="panel home-activity" aria-label="任务与合并状态">
              <button type="button" class="home-activity-row" data-open-view="tasks"><span>任务队列</span><small id="home-tasks">正在读取</small><span aria-hidden="true">↗</span></button>
              <button type="button" class="home-activity-row" data-open-view="github"><span>合并门禁</span><small id="home-gates">正在读取</small><span aria-hidden="true">↗</span></button>
            </div>
          </aside>
        </div>
      </section>`;

export const dashboardChatCss = `
.home-layout {
  display: grid; grid-template-columns: minmax(0, 1fr) minmax(276px, 0.43fr); gap: 18px;
  align-items: start; max-width: 1400px; margin-inline: auto;
}
.home-chat { min-width: 0; display: grid; align-content: stretch; }
.home-chat-header, .chat-agent, .chat-controls {
  display: flex; align-items: center; min-width: 0;
}
.home-chat-header { padding: 15px 17px; justify-content: space-between; gap: 12px; border-bottom: 1px solid var(--line-soft); }
.chat-agent { gap: 10px; }
.chat-agent small { display: block; margin-top: 5px; color: var(--muted); font-size: 11px; overflow-wrap: anywhere; }
.chat-avatar {
  display: grid; place-items: center; flex-shrink: 0; width: 35px; height: 35px;
  border: 1px solid var(--line); border-radius: 9px; color: var(--mint);
  background: var(--mint-dim); font-size: 20px;
}
.home-chat-log { overflow: auto; min-height: 320px; max-height: min(620px, 60vh); padding: 18px; display: grid; align-content: start; gap: 14px; }
.home-chat-log:has(.chat-welcome) { place-items: center; align-content: center; }
.chat-welcome { text-align: center; padding: 30px 12px; }
.chat-welcome h3 { margin: 0 0 11px; font-size: clamp(21px, 3vw, 30px); letter-spacing: -0.035em; }
.chat-welcome p { color: var(--muted); line-height: 1.65; font-size: 13px; }
.chat-suggestions { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-top: 18px; }
.chat-bubble {
  max-width: min(90%, 700px); padding: 12px 14px; min-width: 0; border-radius: 9px;
  border: 1px solid var(--line); background: var(--bg-raised); justify-self: start;
}
.chat-bubble[data-role="user"] { justify-self: end; background: var(--mint-dim); }
.chat-bubble strong { color: var(--mint); display: block; font-size: 11px; margin-bottom: 5px; }
.chat-bubble p { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font-size: 13px; line-height: 1.65; }
.chat-pending { display: flex; flex-wrap: wrap; align-items: center; gap: 9px; color: var(--muted); font-size: 12px; }
.chat-error { margin: 0 16px; padding: 9px 11px; border-radius: 8px; border: 1px solid var(--red-line); color: var(--red); background: var(--red-dim); font-size: 12px; }
.home-composer { padding: 12px 16px 16px; }
.chat-input {
  display: grid; border: 1px solid var(--line); border-radius: 11px; background: var(--bg); overflow: hidden;
}
.chat-input:focus-within { border-color: var(--mint); }
.chat-input textarea {
  width: 100%; padding: 13px 13px 6px; resize: vertical; min-height: 83px; color: var(--text);
  border: 0; background: transparent; outline: none; font-size: 13px; line-height: 1.55;
}
.chat-input textarea:focus-visible { outline: none; }
.chat-controls { justify-content: space-between; gap: 8px; padding: 8px; }
.chat-controls label { min-width: 0; }
.chat-controls select {
  width: 100%; max-width: min(320px, 100%); min-height: 32px; padding: 0 8px; border: 1px solid var(--line);
  border-radius: 7px; color: var(--muted); background: var(--bg-raised); font-size: 12px; text-overflow: ellipsis;
}
.chat-setup { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; margin: 9px 2px 0; color: var(--muted); font-size: 12px; }
.chat-setup[hidden] { display: none; }
.chat-steps { margin: 0; padding: 0; list-style: none; display: grid; gap: 7px; }
.chat-plan { border: 1px solid var(--line); border-radius: 10px; background: var(--bg-raised); padding: 14px; min-width: 0; }
.chat-plan h3 { font-size: 14px; margin: 0 0 11px; overflow-wrap: anywhere; }
.chat-plan-footer { display: flex; justify-content: flex-end; margin-top: 12px; }
.chat-step {
  padding: 9px 10px; border: 1px solid var(--line-soft); border-radius: 7px; background: var(--panel);
  min-width: 0; font-size: 12px;
}
.chat-step summary, .chat-step-head {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; min-width: 0; overflow-wrap: anywhere;
}
.chat-step summary { cursor: pointer; }
.chat-step summary::after { content: '⌄'; color: var(--muted); }
.chat-step p { margin: 8px 0 0; color: var(--muted); white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.6; }
.chat-step small { color: var(--muted); font-size: 11px; }
.chat-step .text-button { margin: 6px 0 0; padding: 0; }
.home-status, .workflow-cards { display: grid; min-width: 0; }
.home-status { gap: 12px; }
.workflow-cards { max-height: 62vh; overflow: auto; }
.workflow-cards .empty-state { line-height: 1.65; }
.workflow-card {
  border: 0; border-bottom: 1px solid var(--line-soft); background: transparent; padding: 12px 14px;
  display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; align-items: center; text-align: left; cursor: pointer;
}
.workflow-card:last-child { border-bottom: 0; }
.workflow-card:hover, .workflow-card[aria-current="true"] { background: var(--hover); }
.workflow-card strong { display: block; text-overflow: ellipsis; overflow: hidden; white-space: nowrap; font-size: 13px; }
.workflow-card small { display: block; margin-top: 4px; color: var(--muted); font-size: 10px; overflow-wrap: anywhere; }
.home-activity-row {
  width: 100%; padding: 12px 14px; border: 0; background: transparent; cursor: pointer; color: var(--text);
  display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 10px; align-items: center; text-align: left; font-size: 12px;
}
.home-activity-row:first-child { border-bottom: 1px solid var(--line-soft); }
.home-activity-row:hover { background: var(--hover); }
.home-activity-row small, .home-activity-row > span:last-child { color: var(--muted); font-size: 11px; }
@media (max-width: 920px) {
  .home-layout { grid-template-columns: minmax(0, 1fr); }
  .home-chat-log { min-height: 260px; }
}
@media (max-width: 460px) {
  .home-chat-log { padding: 12px; max-height: 56vh; min-height: 215px; }
  .chat-bubble { max-width: 94%; }
  .home-composer { padding: 10px 12px 12px; }
}
`;

export const dashboardChatJs = String.raw`
let chatList = [];
let chatThread = null;
let chatSelected = storedPreference('quotaflow.dashboard.workflow');
let chatEnabled = false;
let chatObservedQuota = true;
let chatLoading = false;
let chatBusy = false;
let chatVersion = 0;
let chatRendered = '';
let chatPendingRequest = null;

const chatStatusLabels = {
  ready: '待确认',
  needs_input: '待补充',
  invalid_plan: '需重新规划',
  start_failed: '启动失败',
  checkpoint_missing: '缺少检查点',
  waiting_dependency: '等待上一步',
};

function chatStatus(flow) {
  if (!flow.confirmed && flow.status === 'running') return '规划中';
  if (!flow.confirmed && flow.status === 'queued') return '等待规划';
  return labelFor(chatStatusLabels, flow.status, labelFor(labels.taskStatus, flow.status));
}

function chatTaskRole(task) {
  return /^qf-(chat|turn)-[0-9a-f]{32}$/.test(task.id)
    ? '协调智能体' : labelFor(labels.taskRole, task.accessMode, '未知角色');
}

function showChatError(message) {
  const error = $('#chat-error');
  error.hidden = !message;
  error.textContent = message || '';
}

function chatOptions() {
  const repositories = state.config?.taskRepositories || [];
  const select = $('#chat-repository');
  const previous = select.value;
  const project = chatThread?.repository || previous || state.project || state.config?.defaultTaskRepository;
  const options = [...repositories];
  if (chatThread && !options.includes(chatThread.repository)) options.push(chatThread.repository);
  if (!options.length) options.push('');
  if (Array.from(select.options).map((option) => option.value).join('\0') !== options.join('\0')) {
    select.replaceChildren(...options.map((name) => {
      const option = element('option', null, name || '尚未配置项目');
      option.value = name;
      return option;
    }));
  }
  select.value = options.includes(project) ? project : options[0];
  const status = chatThread?.status;
  const pending = !chatThread?.confirmed && ['queued', 'running', 'waiting_quota', 'cancelling'].includes(status);
  const disabled = chatBusy || !chatEnabled || !repositories.includes(select.value) || pending || chatThread?.confirmed
    || (chatSelected && chatThread?.id !== chatSelected);
  $('#chat-form').hidden = Boolean(chatThread?.confirmed);
  select.disabled = chatBusy || Boolean(chatThread);
  const message = $('#chat-message');
  message.disabled = Boolean(disabled);
  message.placeholder = pending
    ? '协调智能体正在处理上一条消息…'
    : chatThread ? '补充要求或调整计划…' : '描述你想完成的工作…';
  $('#chat-send').disabled = Boolean(disabled || !message.value.trim() || !state.session);
  const confirm = $('#chat-confirm');
  if (confirm) confirm.disabled = chatBusy || !chatEnabled;
  $('#chat-new').disabled = chatBusy;
  const setup = $('#chat-setup');
  const waitingQuota = status === 'waiting_quota';
  const needsObservation = chatEnabled && !chatObservedQuota;
  setup.hidden = !state.config || Boolean(repositories.length && chatEnabled && !waitingQuota && !needsObservation);
  if (!setup.hidden) {
    let message = repositories.length ? '请配置支持只读的执行通道。' : '请配置工作流项目。';
    if (repositories.length && needsObservation) message = '额度观测缺失或已过期，提交后将等待额度。';
    if (waitingQuota) message = '额度可用后会继续规划。';
    $('#chat-setup-text').textContent = message;
    $('#chat-settings').dataset.openSettings = repositories.length ? 'execution' : 'projects';
    $('#chat-settings').textContent = waitingQuota || needsObservation ? '查看执行与额度' : '打开设置';
  }
}

function flowStatusNode(status, title) {
  return statusNode(status === 'ready' ? 'waiting_human' : ['start_failed', 'checkpoint_missing'].includes(status) ? 'blocked' : status, title);
}

function chatStepRole(step) {
  return step.role === 'reviewer' ? '审查者' : '执行者';
}

function chatTaskLink(id, title) {
  const button = element('button', 'text-button', title);
  button.type = 'button';
  button.addEventListener('click', () => openTask(id));
  return button;
}

function renderChatThread() {
  const log = $('#chat-log');
  const signature = JSON.stringify(chatThread);
  if (signature === chatRendered) {
    chatOptions();
    return;
  }
  chatRendered = signature;
  const follow = log.scrollHeight - log.scrollTop - log.clientHeight < 64;
  if (!chatThread) {
    log.replaceChildren($('#chat-welcome-template').content.cloneNode(true));
    bindChatSuggestions();
    $('#chat-context').textContent = '通过对话创建工作流';
    chatOptions();
    return;
  }
  $('#chat-context').textContent = chatThread.repository;
  log.replaceChildren();
  function message(author, role, text) {
    const bubble = element('article', 'chat-bubble');
    bubble.dataset.role = role;
    bubble.append(element('strong', null, author), element('p', null, text));
    log.append(bubble);
  }
  for (const turn of chatThread.turns) {
    message('你', 'user', turn.message);
    if (turn.reply) message('协调智能体', 'assistant', turn.reply);
  }
  if (chatThread.draft) {
    const draft = chatThread.draft;
    const card = element('section', 'chat-plan');
    const steps = element('ol', 'chat-steps');
    for (const [i, step] of draft.steps.entries()) {
      const row = element('li', 'chat-step');
      const details = element('details');
      details.append(element('summary', null, (i + 1) + '. ' + chatStepRole(step) + ' · ' + step.title), element('p', null, step.prompt));
      row.append(details);
      steps.append(row);
    }
    const footer = element('div', 'chat-plan-footer');
    const confirm = element('button', 'primary-button', '确认并运行');
    confirm.type = 'button';
    confirm.id = 'chat-confirm';
    confirm.addEventListener('click', () => void postChat({ action: 'confirm', id: chatThread.id, token: draft.token }));
    footer.append(confirm);
    card.append(element('h3', null, draft.title), steps, footer);
    log.append(card);
  } else if (chatThread.confirmed) {
    const card = element('section', 'chat-plan');
    const steps = element('ol', 'chat-steps');
    for (const [i, step] of chatThread.steps.entries()) {
      const row = element('li', 'chat-step');
      const head = element('div', 'chat-step-head');
      const title = element('span', null, (i + 1) + '. ' + chatStepRole(step) + ' · ' + step.title);
      head.append(title, flowStatusNode(step.status, labelFor(chatStatusLabels, step.status, labelFor(labels.taskStatus, step.status))));
      row.append(head);
      if (step.taskId) row.append(chatTaskLink(step.taskId, step.role === 'reviewer' && step.status === 'completed' ? '查看审查结论' : '查看任务'));
      steps.append(row);
    }
    card.append(element('h3', null, chatThread.title), steps);
    log.append(card);
  } else if (chatThread.status !== 'needs_input') {
    const row = element('div', 'chat-pending');
    const messageText = chatThread.status === 'invalid_plan'
      ? '规划结果未包含有效步骤。可以补充描述后再试。' : chatStatus(chatThread);
    row.append(element('span', null, messageText));
    const last = chatThread.turns.at(-1);
    if (last) row.append(chatTaskLink(last.id, '查看规划任务'));
    log.append(row);
  }
  if (follow) log.scrollTop = log.scrollHeight;
  chatOptions();
}

function renderWorkflowCards() {
  const list = $('#workflow-cards');
  const focused = document.activeElement?.dataset?.workflowId;
  const fragment = document.createDocumentFragment();
  for (const flow of chatList) {
    const card = element('button', 'workflow-card');
    card.type = 'button';
    card.dataset.workflowId = flow.id;
    if (flow.id === chatSelected) card.setAttribute('aria-current', 'true');
    const label = element('div');
    const progress = flow.confirmed ? ' · ' + flow.completedSteps + '/' + flow.stepCount + ' 步完成' : '';
    label.append(element('strong', null, flow.title), element('small', null, flow.repository + progress));
    card.append(label, flowStatusNode(flow.status, chatStatus(flow)));
    card.addEventListener('click', () => selectChat(flow.id));
    fragment.append(card);
  }
  if (!fragment.childNodes.length) fragment.append(element('div', 'empty-state', '从对话创建的工作流会显示在这里。'));
  list.replaceChildren(fragment);
  if (focused) Array.from(list.children).find((item) => item.dataset.workflowId === focused)?.focus({ preventScroll: true });
}

async function loadWorkflows() {
  if (chatLoading || chatBusy || state.view !== 'overview') return;
  chatLoading = true;
  const version = chatVersion;
  try {
    const response = await api('/api/workflows');
    if (version !== chatVersion || chatBusy) return;
    chatList = response.items;
    chatEnabled = response.enabled;
    chatObservedQuota = response.hasQuotaObservation;
    if (chatSelected && !chatList.some((flow) => flow.id === chatSelected)) {
      chatSelected = '';
      chatThread = null;
      savePreference('quotaflow.dashboard.workflow', '');
    }
    renderWorkflowCards();
    const thread = chatSelected ? await api('/api/workflows/' + encodeURIComponent(chatSelected)) : null;
    if (version !== chatVersion || chatBusy) return;
    chatThread = thread;
    renderChatThread();
  } catch (error) {
    if (version === chatVersion) showChatError(errorMessage(error, '暂时无法读取工作流，请刷新后重试。'));
  } finally {
    chatLoading = false;
    if (version !== chatVersion) void loadWorkflows();
  }
}

function selectChat(id) {
  if (chatBusy || (id && id === chatSelected)) return;
  chatVersion += 1;
  chatThread = null;
  chatSelected = id;
  savePreference('quotaflow.dashboard.workflow', id);
  $('#chat-message').value = '';
  showChatError(null);
  renderChatThread();
  renderWorkflowCards();
  void loadWorkflows();
}

async function postChat(body) {
  if (chatBusy || !chatEnabled || !state.session) return;
  chatBusy = true;
  chatVersion += 1;
  chatOptions();
  showChatError(null);
  try {
    const response = await fetch('/api/workflows', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'content-type': 'application/json', 'x-quotaflow-csrf': state.session.csrfToken },
      body: JSON.stringify(body),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw requestError(result, response.status);
    chatSelected = result.id;
    chatThread = result;
    savePreference('quotaflow.dashboard.workflow', result.id);
    if (body.action === 'message') $('#chat-message').value = '';
    chatPendingRequest = null;
    renderChatThread();
  } catch (error) {
    showChatError(errorMessage(error, '操作结果待确认，请查看状态后重试。'));
  } finally {
    chatBusy = false;
    chatOptions();
    void loadWorkflows();
  }
}

function bindChatSuggestions() {
  $$('[data-chat-suggestion]').forEach((button) => button.addEventListener('click', () => {
    const message = $('#chat-message');
    if (message.disabled) return;
    message.value = button.dataset.chatSuggestion + ' ';
    message.focus();
    chatOptions();
  }));
}

function bindDashboardChat() {
  const welcome = document.createElement('template');
  welcome.id = 'chat-welcome-template';
  welcome.content.append($('#chat-log .chat-welcome').cloneNode(true));
  $('#chat-log').after(welcome);
  bindChatSuggestions();
  $('#chat-new').addEventListener('click', () => selectChat(''));
  $('#chat-message').addEventListener('input', chatOptions);
  $('#chat-repository').addEventListener('change', chatOptions);
  $('#chat-form').addEventListener('submit', (event) => {
    event.preventDefault();
    if ($('#chat-send').disabled) return;
    const draft = {
      action: 'message', id: chatThread?.id ?? null, expectedTurnId: chatThread?.turns.at(-1)?.id ?? null,
      repository: $('#chat-repository').value, message: $('#chat-message').value.trim(),
    };
    const key = JSON.stringify(draft);
    if (chatPendingRequest?.key !== key) chatPendingRequest = { key, id: requestId() };
    void postChat({ ...draft, requestId: chatPendingRequest.id });
  });
  setInterval(() => {
    if (!document.hidden && state.view === 'overview') void loadWorkflows();
  }, 2500);
}
`;
