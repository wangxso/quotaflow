export const dashboardPrTaskHtml = `
  <dialog id="pr-task-dialog" class="action-dialog" aria-labelledby="pr-task-title">
    <form id="pr-task-form" method="dialog" class="action-dialog-shell" novalidate>
      <h2 id="pr-task-title">从 GitHub PR 创建任务</h2>
      <div class="create-task-fields">
        <label><span>合并请求链接</span><input id="pr-task-url" type="url" maxlength="2048" placeholder="https://github.com/owner/repo/pull/123" required autofocus></label>
      </div>
      <section id="pr-task-preview" class="detail-block pr-task-preview" aria-label="合并请求预览" hidden></section>
      <div id="pr-task-fields" class="create-task-fields" hidden>
        <label><span>任务类型</span>
          <select id="pr-task-role">
            <option value="read_only">审查者 · 只读审查代码</option>
            <option value="write">执行者 · 修改或修复代码</option>
          </select>
        </label>
        <label><span id="pr-task-instructions-label">关注点（可选）</span><textarea id="pr-task-instructions" rows="3" maxlength="2800" placeholder="留空将审查完整改动"></textarea></label>
      </div>
      <div id="pr-task-error" class="action-dialog-error" role="alert" hidden></div>
      <div class="action-dialog-buttons">
        <button id="pr-task-cancel" class="secondary-button" type="button">取消</button>
        <button id="pr-task-submit" class="primary-button" type="submit">读取 PR</button>
      </div>
    </form>
  </dialog>`;

export const dashboardPrTaskJs = String.raw`
let prTaskPreview = null;
let prTaskRequest = null;
let prTaskBusy = false;

function githubPullUrl(repository, number) {
  return 'https://github.com/' + repository + '/pull/' + number;
}

function renderPrTaskForm() {
  const preview = $('#pr-task-preview');
  preview.hidden = $('#pr-task-fields').hidden = !prTaskPreview;
  preview.replaceChildren();
  const role = $('#pr-task-role');
  const writeBlocked = Boolean(prTaskPreview?.writeBlock);
  role.querySelector('option[value="write"]').disabled = writeBlocked;
  if (writeBlocked && role.value === 'write') {
    role.value = 'read_only';
    updatePrTaskRole();
  }
  if (prTaskPreview) {
    const pull = prTaskPreview;
    const status = pull.merged ? '已合并' : pull.state === 'closed' ? '已关闭' : pull.draft ? '草稿' : '打开';
    preview.append(element('strong', null, '#' + pull.pullNumber + ' · ' + pull.title), element('p', null, pull.repository + ' · ' + status));
    keyValue(preview, '分支', pull.headRef + ' → ' + pull.baseRef);
    keyValue(preview, '源提交', pull.headSha);
    keyValue(preview, '目标提交', pull.baseSha);
    if (writeBlocked) preview.append(element('p', null, '此 PR 可创建只读审查。修改权限由项目设置管理。'));
  }
  $('#pr-task-submit').textContent = prTaskBusy
    ? (prTaskPreview ? '正在创建…' : '正在读取…')
    : (prTaskPreview ? '创建任务' : '读取 PR');
}

function updatePrTaskRole() {
  const writing = $('#pr-task-role').value === 'write';
  const instructions = $('#pr-task-instructions');
  $('#pr-task-instructions-label').textContent = writing ? '修改要求' : '关注点（可选）';
  instructions.required = writing;
  instructions.placeholder = writing ? '描述要修复的问题和验收条件' : '留空将审查完整改动';
}

function openPrTask(url = '') {
  if (!state.session || !state.config?.repositories?.length) return;
  $('#pr-task-form').reset();
  $('#pr-task-url').value = url;
  prTaskPreview = prTaskRequest = null;
  $('#pr-task-error').hidden = true;
  updatePrTaskRole();
  renderPrTaskForm();
  $('#pr-task-dialog').showModal();
  if (url) void submitPrTask();
}

async function submitPrTask(event) {
  event?.preventDefault();
  if (prTaskBusy || !state.session) return;
  const preview = prTaskPreview;
  const url = $('#pr-task-url');
  const instructions = $('#pr-task-instructions');
  const errorBox = $('#pr-task-error');
  if (!url.checkValidity() || (preview && instructions.required && !instructions.value.trim())) {
    const invalid = !url.checkValidity() ? url : instructions;
    errorBox.textContent = labels.error[invalid === url ? 'invalid_pull_url' : 'invalid_pr_task_instructions'];
    errorBox.hidden = false;
    invalid.focus();
    return;
  }
  const payload = preview ? {
    url: preview.url, headSha: preview.headSha, baseSha: preview.baseSha,
    accessMode: $('#pr-task-role').value, instructions: instructions.value.trim(),
  } : { url: url.value.trim() };
  if (preview) {
    const fingerprint = JSON.stringify(payload);
    if (prTaskRequest?.fingerprint !== fingerprint) prTaskRequest = { fingerprint, id: requestId() };
    payload.requestId = prTaskRequest.id;
  }
  const controls = Array.from($('#pr-task-form').elements);
  prTaskBusy = true;
  controls.forEach((control) => { control.disabled = true; });
  errorBox.hidden = true;
  renderPrTaskForm();
  try {
    const response = await fetch('/api/github/pr-tasks' + (preview ? '' : '/preview'), {
      method: 'POST', credentials: 'same-origin',
      headers: { 'content-type': 'application/json', 'x-quotaflow-csrf': state.session.csrfToken },
      body: JSON.stringify(payload),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (result.error === 'github_pull_changed') prTaskPreview = prTaskRequest = null;
      throw requestError(result, response.status);
    }
    if (!preview) {
      prTaskPreview = result;
      url.value = result.url;
    } else {
      $('#pr-task-dialog').close();
      showTaskPhase('');
      void refresh();
      void openTask(result.task.id);
    }
  } catch (error) {
    errorBox.textContent = errorMessage(error, '暂时无法处理该 PR，请重试。');
    errorBox.hidden = false;
  } finally {
    prTaskBusy = false;
    controls.forEach((control) => { control.disabled = false; });
    renderPrTaskForm();
    if ($('#pr-task-dialog').open) $('#pr-task-submit').focus();
  }
}

function bindPrTasks() {
  $$('[data-create-pr-task]').forEach((button) => button.addEventListener('click', () => openPrTask()));
  $('#pr-task-form').addEventListener('submit', submitPrTask);
  $('#pr-task-url').addEventListener('input', () => {
    prTaskPreview = prTaskRequest = null;
    $('#pr-task-error').hidden = true;
    renderPrTaskForm();
  });
  $('#pr-task-role').addEventListener('change', updatePrTaskRole);
  $('#pr-task-cancel').addEventListener('click', () => $('#pr-task-dialog').close());
  $('#pr-task-dialog').addEventListener('cancel', (event) => { if (prTaskBusy) event.preventDefault(); });
}
`;
