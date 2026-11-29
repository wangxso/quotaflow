import { dashboardLabels } from './dashboard-labels';
import { dashboardSettingsCss, dashboardSettingsHtml, dashboardSettingsJs } from './dashboard-settings-assets';
import { dashboardTaskStages } from './dashboard-workflow';
import { dashboardHistoryClearedEvent } from './store';

export const dashboardHtml = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="dark">
  <title>QuotaFlow 工作台</title>
  <link rel="stylesheet" href="/assets/app.css">
</head>
<body>
  <div class="shell">
    <aside class="sidebar">
      <a class="brand" href="#overview" aria-label="QuotaFlow 工作流总览" data-open-view="overview">
        <span class="brand-mark" aria-hidden="true"></span>
        <span>
          <strong>QuotaFlow</strong>
        </span>
      </a>

      <label class="workspace-picker">
        <span>当前项目</span>
        <select id="project-filter">
          <option value="">全部项目</option>
        </select>
      </label>

      <div class="sidebar-navigation">
        <p class="sidebar-section">工作区</p>
        <nav class="nav" aria-label="工作台导航">
          <button class="nav-item is-active" type="button" data-view="overview" aria-current="page">
            <span class="nav-icon" aria-hidden="true">⊞</span><span>工作流</span>
          </button>
          <button class="nav-item" type="button" data-view="tasks">
            <span class="nav-icon" aria-hidden="true">≡</span><span>任务</span>
          </button>
          <button class="nav-item" type="button" data-view="github">
            <span class="nav-icon" aria-hidden="true">⑃</span><span>合并门禁</span>
          </button>
          <button class="nav-item" type="button" data-view="budgets">
            <span class="nav-icon" aria-hidden="true">◷</span><span>预算</span>
          </button>
          <button class="nav-item" type="button" data-view="settings">
            <span class="nav-icon" aria-hidden="true">⚙</span><span>设置</span>
          </button>
        </nav>
      </div>

      <section class="sidebar-recents" aria-labelledby="recent-task-label">
        <p id="recent-task-label" class="sidebar-section">最近任务</p>
        <div id="sidebar-recents"></div>
      </section>

      <div class="sidebar-note">
        <span class="live-pill" data-state="connecting"><span aria-hidden="true"></span><b id="live-label">正在连接</b></span>
        <small id="last-updated">等待数据</small>
      </div>
    </aside>

    <main class="main">
      <header class="topbar">
        <div>
          <h1 id="view-title">工作流总览</h1>
          <p id="view-subtitle" class="view-subtitle">查看任务进展、等待原因和合并条件</p>
        </div>
        <div class="live-block">
          <label class="time-filter">
            <span>时间</span>
            <select id="time-filter">
              <option value="">全部时间</option>
              <option value="1h">最近 1 小时</option>
              <option value="24h">最近 24 小时</option>
              <option value="7d">最近 7 天</option>
              <option value="30d">最近 30 天</option>
            </select>
          </label>
          <button id="refresh-button" class="icon-button" type="button" aria-label="刷新数据" title="刷新数据">↻</button>
        </div>
      </header>

      <div id="error-banner" class="error-banner" hidden role="alert"></div>

      <section class="view is-visible" data-view-panel="overview" aria-labelledby="view-title">
        <div id="setup-banner" class="setup-banner" hidden>
          <div><strong id="setup-title"></strong><p id="setup-description"></p></div>
          <button id="setup-action" class="primary-button" type="button" data-open-settings="projects">打开设置</button>
        </div>
        <div class="workflow-stack">
          <section class="panel workflow-panel" aria-labelledby="task-workflow-title">
            <div class="panel-heading">
              <h2 id="task-workflow-title">任务流转</h2>
              <div class="task-tools">
                <small id="task-workflow-context" class="flow-context">正在读取任务</small>
                <button class="primary-button" type="button" data-create-task aria-haspopup="dialog" hidden>创建任务</button>
              </div>
            </div>
            <ol id="task-workflow" class="flow-steps" aria-label="任务流转阶段"></ol>
            <p id="task-workflow-note" class="workflow-note">点击阶段可查看对应任务。</p>
            <dl class="workflow-roles">
              <div><dt>协调者</dt><dd>发起任务，验收结果，确认批准和合并。</dd></div>
              <div><dt>执行者</dt><dd>在独立工作树修改代码、测试并保存检查点。</dd></div>
              <div><dt>审查者</dt><dd>以只读任务核对改动，提交审查结论。</dd></div>
            </dl>
          </section>

          <section class="panel workflow-panel" aria-labelledby="gate-workflow-title">
            <div class="panel-heading">
              <h2 id="gate-workflow-title">代码合并路径</h2>
              <div class="task-tools">
                <button class="text-button" type="button" data-open-guide aria-haspopup="dialog">操作指引</button>
                <button class="text-button" type="button" data-open-view="github">查看合并门禁 →</button>
              </div>
            </div>
            <ol class="flow-steps flow-steps-three" aria-label="代码合并阶段">
              <li class="flow-step"><div class="flow-card">
                <strong>同步合并请求</strong><small>仓库事件带来当前提交和请求状态</small>
              </div></li>
              <li class="flow-step"><div class="flow-card">
                <strong>核对检查与审查</strong><small>核对当前提交的检查结果，按需提交独立批准</small>
              </div></li>
              <li class="flow-step"><div class="flow-card">
                <strong>人工确认合并</strong><small id="gate-workflow-summary">通过门禁后确认目标提交</small>
              </div></li>
            </ol>
            <div class="flow-return">
              <span class="flow-return-arrow" aria-hidden="true">↶</span>
              <div>
                <strong>修复与独立审查回到任务队列</strong>
                <p>检查未结束时继续等待。符合仓库配置的请求可生成任务，修复经授权推送后，新提交重新过门禁。</p>
              </div>
              <button class="text-button" type="button" data-open-view="tasks">查看任务队列 →</button>
            </div>
          </section>
        </div>

        <div class="overview-grid">
          <section class="panel panel-wide">
            <div class="panel-heading">
              <div>
                <h2>最近任务</h2>
              </div>
              <button class="text-button" type="button" data-open-view="tasks">查看全部</button>
            </div>
            <div id="overview-task-list" class="task-stack"></div>
          </section>

          <section class="panel">
            <div class="panel-heading">
              <div>
                <h2>事件流</h2>
              </div>
            </div>
            <div id="event-stream" class="event-stream"></div>
          </section>
        </div>

        <section class="panel">
          <div class="panel-heading">
            <div>
              <h2>执行通道与仓库</h2>
            </div>
            <button class="text-button" type="button" data-open-settings="execution">管理执行通道 <span aria-hidden="true">↗</span></button>
          </div>
          <div id="execution-map" class="execution-map"></div>
        </section>
      </section>

      <section class="view" data-view-panel="tasks" aria-labelledby="view-title">
        <section class="panel">
          <div class="panel-heading panel-heading-wrap">
            <div class="task-heading">
              <h2>任务队列</h2>
              <div class="task-tools">
                <button class="primary-button" type="button" data-create-task aria-haspopup="dialog" hidden>创建任务</button>
                <button id="history-clear-button" class="text-button" type="button" hidden>清除历史记录</button>
              </div>
            </div>
            <div class="task-tools">
              <label class="search-field">
                <span class="sr-only">搜索任务</span>
                <input id="task-search" type="search" placeholder="搜索标题、编号或仓库">
              </label>
              <label class="select-field">
                <span class="sr-only">流转阶段筛选</span>
                <select id="task-phase-filter">
                  <option value="">全部阶段</option>
                </select>
              </label>
              <label class="select-field">
                <span class="sr-only">状态筛选</span>
                <select id="task-status-filter">
                  <option value="">全部状态</option>
                </select>
              </label>
              <label class="select-field">
                <span class="sr-only">任务角色筛选</span>
                <select id="task-role-filter">
                  <option value="">全部角色</option>
                  <option value="write">执行者</option>
                  <option value="read_only">审查者</option>
                </select>
              </label>
              <label class="select-field">
                <span class="sr-only">执行通道筛选</span>
                <select id="task-lane-filter">
                  <option value="">全部执行通道</option>
                </select>
              </label>
            </div>
          </div>
          <div id="history-notice" class="history-notice" role="status" hidden></div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>任务</th>
                  <th>阶段与状态</th>
                  <th>优先级</th>
                  <th>任务角色</th>
                  <th>更新时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody id="task-table-body"></tbody>
            </table>
          </div>
          <div id="task-empty" class="empty-state" hidden>没有匹配的任务</div>
        </section>
      </section>

      <section class="view" data-view-panel="github" aria-labelledby="view-title">
        <div id="github-notice" class="history-notice" role="status" hidden></div>
        <div id="github-metrics" class="metrics metrics-compact" aria-label="合并门禁指标"></div>
        <div class="overview-grid gate-layout">
          <section class="panel panel-wide">
            <div class="panel-heading panel-heading-wrap">
              <div>
                <h2>最近门禁</h2>
              </div>
              <div class="task-tools">
                <button class="text-button" type="button" data-open-settings="github">集成设置</button>
                <button class="text-button" type="button" data-open-guide aria-haspopup="dialog">操作指引</button>
                <label class="select-field">
                  <span class="sr-only">门禁记录范围</span>
                  <select id="gate-history-filter">
                    <option value="latest">每个请求的最近记录</option>
                    <option value="all">包含历史记录</option>
                  </select>
                </label>
                <label class="select-field">
                  <span class="sr-only">审查状态筛选</span>
                  <select id="review-filter">
                    <option value="">全部审查状态</option>
                    <option value="approved">审查已通过</option>
                    <option value="missing">缺少独立审查</option>
                    <option value="changes_requested">请求修改</option>
                  </select>
                </label>
              </div>
            </div>
            <div id="gate-focus" class="gate-focus" hidden>
              <strong id="gate-focus-label"></strong>
              <button id="gate-focus-clear" class="text-button" type="button">返回筛选结果</button>
            </div>
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>合并请求</th>
                    <th>提交</th>
                    <th>状态</th>
                    <th>原因</th>
                    <th>下一步</th>
                    <th>更新时间</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody id="gate-table-body"></tbody>
              </table>
            </div>
            <div id="gate-empty" class="empty-state" hidden>暂无门禁记录</div>
          </section>

          <section class="panel">
            <div class="panel-heading">
              <div>
                <h2>复跑记录</h2>
              </div>
            </div>
            <div id="rerun-list" class="event-stream"></div>
          </section>
        </div>
      </section>

      <section class="view" data-view-panel="budgets" aria-labelledby="view-title">
        <div id="budget-cards" class="metrics metrics-compact" aria-label="预算指标"></div>
        <div class="overview-grid">
          <section class="panel panel-wide">
            <div class="panel-heading">
              <div>
                <h2>预算窗口</h2>
              </div>
              <button class="text-button" type="button" data-open-settings="budgets">管理预算 <span aria-hidden="true">↗</span></button>
            </div>
            <div id="budget-list" class="budget-list"></div>
          </section>
          <section class="panel">
            <div class="panel-heading">
              <div>
                <h2>执行通道</h2>
              </div>
            </div>
            <div id="lane-list" class="event-stream"></div>
          </section>
        </div>
      </section>
      ${dashboardSettingsHtml}
    </main>
  </div>

  <dialog id="guide-dialog" class="task-dialog guide-dialog" aria-labelledby="guide-title">
    <div class="dialog-shell">
      <header class="dialog-header">
        <h2 id="guide-title">从任务到合并</h2>
        <form method="dialog">
          <button class="secondary-button" type="submit" autofocus>关闭</button>
        </form>
      </header>
      <div class="dialog-content">
        <p class="guide-summary"><strong>机器人批准</strong>由仓库安装的 GitHub App 为当前提交发出正式批准。合并请求的作者也可以发起这个操作，因为 GitHub 上的批准来自 App 的账号。请先核对代码和测试。仓库配置允许时，这条批准计入 QuotaFlow 的独立审查，最终合并还需要你单独确认。</p>
        <ol class="guide-steps">
          <li>
            <h3>协调者创建并启动任务</h3>
            <p>在「设置」添加项目和执行通道后，到「工作流」或「任务」点「创建任务」。选择仓库和角色，写清目标与验收条件，再在任务详情点「启动执行」。如果任务进入等待，查看「下一步」。</p>
          </li>
          <li>
            <h3>执行者交付，协调者验收</h3>
            <p>执行者在独立工作树修改代码并运行测试。协调者在任务详情点「查看改动」核对结果，验收后点「发布到 GitHub」并确认目标。工作台使用本机登录的 GitHub 用户推送检查点并创建合并请求。关联的修复任务可发布回原请求。</p>
          </li>
          <li>
            <h3>标为可供审查并核对检查</h3>
            <p>到「合并门禁」查看本次提交。工作台发起的请求可直接接受审查。已有草稿时，协调者点「标为可供审查」并确认目标。等待必需检查通过，再处理「原因」和「下一步」中的待办。修复发布后，重新核对新提交。</p>
          </li>
          <li>
            <h3>审查者只读复核，协调者确认批准</h3>
            <p>在「合并门禁」打开关联的只读审查任务，启动后查看审查结论。确认改动、检查结果和审查意见后，如果还缺独立批准，点「机器人批准」，输入弹窗显示的完整目标 <code>所有者/仓库#编号@提交SHA</code>，再点「确认批准」。也可以请另一位有审查权限的人在 GitHub 批准同一提交。</p>
          </li>
          <li>
            <h3>确认合并并查看结果</h3>
            <p>状态变为「待人工合并」后，点「合并」，再输入完整目标并点「确认合并」。工作台复查当前提交和门禁条件，通过后创建合并提交。最后在 GitHub 查看合并结果和目标分支的检查。</p>
          </li>
        </ol>
      </div>
    </div>
  </dialog>

  <dialog id="create-task-dialog" class="action-dialog" aria-labelledby="create-task-title">
    <form id="create-task-form" method="dialog" class="action-dialog-shell" novalidate>
      <h2 id="create-task-title">创建任务</h2>
      <div class="create-task-fields">
        <label><span>项目仓库</span><select id="create-task-repository" required></select></label>
        <label><span>任务角色</span>
          <select id="create-task-role">
            <option value="write">执行者 · 修改代码</option>
            <option value="read_only">审查者 · 只读检查</option>
          </select>
        </label>
        <label><span>任务标题</span><input id="create-task-name" type="text" maxlength="160" required autofocus></label>
        <label><span>任务要求</span><textarea id="create-task-prompt" rows="5" maxlength="2800" placeholder="描述目标、约束和验收条件" required></textarea></label>
      </div>
      <div id="create-task-error" class="action-dialog-error" role="alert" hidden></div>
      <div class="action-dialog-buttons">
        <button id="create-task-cancel" class="secondary-button" type="button">取消</button>
        <button id="create-task-confirm" class="primary-button" type="submit">创建任务</button>
      </div>
    </form>
  </dialog>

  <dialog id="task-dialog" class="task-dialog" aria-labelledby="dialog-title">
    <div class="dialog-shell">
      <header class="dialog-header">
        <div>
          <h2 id="dialog-title">任务详情</h2>
          <p id="dialog-meta" class="view-subtitle"></p>
        </div>
        <div class="dialog-tools">
          <button id="dialog-refresh" class="icon-button" type="button" aria-label="刷新任务详情" title="刷新任务详情">↻</button>
          <button id="dialog-close" class="icon-button" type="button" aria-label="关闭详情">×</button>
        </div>
      </header>
      <div id="dialog-content" class="dialog-content"></div>
    </div>
  </dialog>

  <dialog id="action-dialog" class="action-dialog" aria-labelledby="action-dialog-title">
    <form method="dialog" class="action-dialog-shell">
      <h2 id="action-dialog-title">确认操作</h2>
      <p id="action-dialog-message"></p>
      <div id="action-dialog-error" class="action-dialog-error" hidden></div>
      <div class="action-dialog-buttons">
        <button id="action-dialog-cancel" class="secondary-button" type="button">取消</button>
        <button id="action-dialog-confirm" class="danger-button" type="button">确认</button>
      </div>
    </form>
  </dialog>

  <dialog id="history-dialog" class="action-dialog" aria-labelledby="history-title">
    <form method="dialog" class="action-dialog-shell">
      <h2 id="history-title">清除历史记录</h2>
      <p id="history-project"></p>
      <label class="select-field history-scope">
        <span>任务状态</span>
        <select id="history-scope">
          <option value="cancelled">已取消</option>
          <option value="completed">已完成</option>
          <option value="all">已取消和已完成</option>
        </select>
      </label>
      <p id="history-preview" role="status"></p>
      <p>清除后，相关任务将从工作流、任务列表和事件流移出。执行记录、检查点和用量留档。</p>
      <div id="history-error" class="action-dialog-error" hidden></div>
      <div class="action-dialog-buttons">
        <button id="history-cancel" class="secondary-button" type="button">取消</button>
        <button id="history-confirm" class="danger-button" type="button" disabled>确认清除</button>
      </div>
    </form>
  </dialog>

  <dialog id="github-action-dialog" class="action-dialog" aria-labelledby="github-action-title">
    <form method="dialog" class="action-dialog-shell">
      <h2 id="github-action-title">确认仓库操作</h2>
      <p id="github-action-message"></p>
      <code id="github-action-target" class="github-action-target"></code>
      <label class="github-confirm-field">
        <span>输入完整目标以确认</span>
        <input id="github-action-input" type="text" autocomplete="off" spellcheck="false">
      </label>
      <div id="github-action-error" class="action-dialog-error" hidden></div>
      <div class="action-dialog-buttons">
        <button id="github-action-cancel" class="secondary-button" type="button">取消</button>
        <button id="github-action-confirm" class="danger-button" type="button">确认</button>
      </div>
    </form>
  </dialog>

  <script src="/assets/app.js" defer></script>
</body>
</html>`;

export const dashboardCss = `:root {
  --bg: #14151b;
  --bg-raised: #1a1c25;
  --sidebar: #101117;
  --panel: #1c1e27;
  --panel-strong: #242735;
  --line: #343747;
  --line-soft: #2a2d39;
  --text: #eef0fa;
  --muted: #a7abbe;
  --faint: #82879f;
  --mint: #b1bfff;
  --mint-dim: rgba(159, 176, 255, 0.12);
  --amber: #f0be84;
  --red: #ffa4aa;
  --red-dim: rgba(255, 148, 158, 0.08);
  --red-line: rgba(255, 148, 158, 0.30);
  --blue: #a5b7ff;
  --hover: rgba(181, 192, 241, 0.07);
  --shadow: 0 10px 26px rgba(6, 7, 13, 0.26);
  --mono: "IBM Plex Mono", "SFMono-Regular", Consolas, monospace;
  --sans: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei UI", sans-serif;
}

* { box-sizing: border-box; }
html { background: var(--bg); }
body {
  margin: 0;
  min-height: 100vh;
  color: var(--text);
  font-family: var(--sans);
  background: var(--bg);
}
button, input, select, textarea { font: inherit; }
button { color: inherit; }
button, a, select { -webkit-tap-highlight-color: transparent; }
button:focus-visible, a:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible {
  outline: 2px solid var(--mint);
  outline-offset: 3px;
}
.sr-only {
  position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
  overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0;
}
.shell { display: grid; grid-template-columns: 218px minmax(0, 1fr); min-height: 100vh; }
.sidebar {
  position: sticky; top: 0; height: 100vh; padding: 16px 12px 10px;
  display: flex; flex-direction: column; gap: 18px;
  border-right: 1px solid var(--line-soft);
  background: var(--sidebar);
}
.brand {
  display: flex; align-items: center; gap: 10px; color: var(--text);
  text-decoration: none; padding: 1px 7px 0;
}
.brand-mark {
  position: relative; display: block; width: 29px; height: 29px; border-radius: 8px;
  background: #a9b8ff; color: #24264b;
}
.brand-mark::before, .brand-mark::after {
  position: absolute; content: ''; width: 13px; height: 3px; border-radius: 3px; background: currentColor; transform: rotate(-39deg);
}
.brand-mark::before { top: 9px; left: 6px; }
.brand-mark::after { top: 16px; right: 6px; }
.brand strong { display: block; font-size: 16px; letter-spacing: -0.04em; }
.workspace-picker {
  display: grid; gap: 7px; min-width: 0; padding: 9px 10px;
  border: 1px solid var(--line-soft); border-radius: 9px; background: var(--panel);
}
.workspace-picker > span { color: var(--muted); font-size: 11px; }
.workspace-picker select {
  width: 100%; color: var(--text); background: var(--panel); cursor: pointer;
  border: 0; border-radius: 4px; padding: 3px 0; font-size: 12px; text-overflow: ellipsis;
}
.sidebar-section {
  margin: 0; padding: 0 10px 8px; color: var(--faint); font-size: 11px; font-weight: 550;
}
.nav { display: grid; gap: 4px; }
.nav-item {
  display: flex; align-items: center; gap: 10px;
  width: 100%; min-height: 39px; border: 1px solid transparent; border-radius: 8px; background: transparent;
  color: var(--muted); text-align: left; padding: 8px 10px; cursor: pointer;
  font-size: 13px; white-space: nowrap;
}
.nav-item:hover { color: var(--text); background: var(--hover); }
.nav-item.is-active { color: var(--text); border-color: var(--line); background: var(--panel-strong); }
.nav-icon { color: var(--faint); width: 16px; text-align: center; font: 16px/1 var(--sans); }
.nav-item.is-active .nav-icon { color: var(--mint); }
.sidebar-recents { min-height: 0; overflow: auto; }
.sidebar-recent {
  display: block; width: 100%; border: 0; background: transparent; color: var(--muted);
  padding: 8px 10px; text-align: left; cursor: pointer;
}
.sidebar-recent:hover { color: var(--text); background: rgba(255,255,255,0.025); }
.sidebar-recent span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; }
.sidebar-recent small { display: block; margin-top: 4px; color: var(--faint); font: 9px/1 var(--mono); }
.sidebar-note { margin-top: auto; padding: 12px 6px 8px; border-top: 1px solid var(--line-soft); }
.sidebar-note small { display: block; margin: 5px 0 0 14px; color: var(--faint); font-size: 10px; }
.main { min-width: 0; padding: 26px clamp(20px, 3vw, 44px) 48px; }
.topbar {
  display: flex; justify-content: space-between; align-items: center; gap: 20px;
  margin-bottom: 23px; padding-bottom: 18px; border-bottom: 1px solid var(--line-soft);
}
h1, h2, h3, p { margin-top: 0; }
h1 { margin-bottom: 5px; font-size: 27px; line-height: 1; letter-spacing: -0.04em; font-weight: 600; }
h2 { margin-bottom: 0; font-size: 15px; letter-spacing: -0.02em; font-weight: 600; }
h3 { margin-bottom: 5px; font-size: 14px; }
.view-subtitle { margin-bottom: 0; color: var(--muted); font-size: 13px; line-height: 1.55; }
.live-block { display: flex; align-items: center; gap: 10px; }
.time-filter { display: flex; align-items: center; gap: 8px; color: var(--faint); font-size: 12px; }
.time-filter select {
  height: 34px; border: 1px solid var(--line); border-radius: 7px; background: var(--bg-raised);
  color: var(--text); padding: 0 11px 0 8px; font-size: 12px;
}
.shell[data-view="settings"] .live-block { display: none; }
.live-pill {
  display: inline-flex; align-items: center; gap: 8px; color: #9fdfc3;
  font-size: 11px; white-space: nowrap;
}
.live-pill span { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.live-pill b { font-weight: 500; }
.live-pill[data-state="connecting"] { color: var(--amber); }
.live-pill[data-state="offline"] { color: var(--red); }
.icon-button {
  display: grid; place-items: center; width: 34px; height: 34px;
  border: 1px solid var(--line); border-radius: 7px; background: var(--bg-raised); cursor: pointer;
  color: var(--muted); font: 18px/1 var(--mono);
}
.icon-button:hover { color: var(--text); border-color: var(--muted); }
.error-banner { margin-bottom: 18px; padding: 12px 14px; border: 1px solid rgba(239,127,120,0.4); color: #ffd2cf; background: rgba(239,127,120,0.09); font-size: 13px; }
.view { display: none; animation: reveal 220ms ease-out; }
.view.is-visible { display: block; }
.setup-banner {
  display: flex; align-items: center; justify-content: space-between; gap: 14px; margin-bottom: 16px; padding: 15px 17px;
  border: 1px solid var(--line); border-radius: 10px; background: var(--mint-dim); font-size: 13px;
}
.setup-banner[hidden] { display: none; }
.setup-banner p { margin: 6px 0 0; color: var(--muted); font-size: 12px; }
.setup-banner button { flex-shrink: 0; }
@keyframes reveal { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
.metrics { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; margin-bottom: 18px; }
.metrics-compact { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.metric-card {
  position: relative; min-height: 88px; padding: 13px 14px; overflow: hidden;
  border: 1px solid var(--line); border-radius: 10px; background: var(--panel);
}
.metric-label { display: block; color: var(--muted); font: 10px/1 var(--mono); letter-spacing: 0.1em; text-transform: uppercase; }
.metric-value { display: block; margin-top: 12px; font: 600 25px/1 var(--mono); letter-spacing: -0.05em; }
.metric-detail { display: block; margin-top: 7px; color: var(--faint); font-size: 11px; }
.metric-card[data-tone="mint"] .metric-value { color: var(--mint); }
.metric-card[data-tone="amber"] .metric-value { color: var(--amber); }
.metric-card[data-tone="red"] .metric-value { color: var(--red); }
.metric-card[data-tone="blue"] .metric-value { color: var(--blue); }
.overview-grid {
  display: grid; grid-template-columns: minmax(0, 1.65fr) minmax(280px, 0.85fr);
  grid-auto-rows: max-content; align-items: start; gap: 18px; margin-bottom: 18px;
}
.overview-grid > .panel { align-self: start; height: max-content; }
.gate-layout { grid-template-columns: minmax(0, 1fr); }
.panel { border: 1px solid var(--line); border-radius: 11px; background: var(--panel); }
.panel-heading { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 13px 15px; border-bottom: 1px solid var(--line-soft); }
.panel-heading-wrap { align-items: flex-end; }
.text-button { border: 0; background: transparent; color: var(--mint); cursor: pointer; font: 12px/1.4 var(--sans); }
.text-button:hover { text-decoration: underline; text-underline-offset: 4px; }
.workflow-stack { display: grid; gap: 14px; margin-bottom: 18px; }
.workflow-panel { background: linear-gradient(120deg, rgba(158,175,255,0.06), transparent 64%), var(--panel); }
.flow-context { color: var(--muted); font-size: 11px; }
.flow-steps {
  display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 24px;
  list-style: none; margin: 0; padding: 15px;
}
.flow-steps-three { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.flow-step { position: relative; min-width: 0; display: grid; }
.flow-step:not(:last-child)::after {
  content: '→'; position: absolute; inset-inline-start: 100%; top: 50%; width: 24px;
  transform: translateY(-50%); color: var(--faint); font-size: 14px; text-align: center;
}
.flow-card {
  display: grid; align-content: start; gap: 6px; width: 100%; min-width: 0;
  padding: 12px; border: 1px solid var(--line); border-radius: 8px; background: var(--bg-raised); text-align: left;
}
button.flow-card { cursor: pointer; }
button.flow-card:hover, .flow-card[data-state="current"] { border-color: rgba(142,183,255,0.55); background: var(--mint-dim); }
.flow-card[data-state="visited"] { border-color: rgba(142,183,255,0.25); }
.flow-card strong { font-size: 12px; }
.flow-card small { color: var(--muted); font-size: 12px; line-height: 1.4; overflow-wrap: anywhere; }
.flow-count { color: var(--mint); font: 600 16px/1.1 var(--mono); }
.flow-marker { color: var(--mint); font-size: 10px; }
.workflow-note { margin: 0; padding: 0 15px 14px; color: var(--muted); font-size: 11px; line-height: 1.5; }
.workflow-roles {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(min(205px, 100%), 1fr)); gap: 10px;
  margin: 0; padding: 12px 15px; border-top: 1px solid var(--line-soft);
}
.workflow-roles dt { margin-bottom: 4px; font-size: 12px; font-weight: 600; }
.workflow-roles dd { margin: 0; color: var(--muted); font-size: 11px; line-height: 1.5; }
.flow-return {
  display: flex; align-items: center; gap: 12px; margin: 0 15px 15px; padding: 9px 11px;
  border: 1px dashed var(--line); color: var(--muted); font-size: 11px;
}
.flow-return strong { color: var(--text); }
.flow-return p { margin: 4px 0 0; line-height: 1.5; }
.flow-return-arrow { color: var(--amber); font-size: 20px; }
.flow-return button { margin-inline-start: auto; white-space: nowrap; }
.task-stack { display: grid; }
.task-row {
  display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 20px; align-items: center;
  width: 100%; padding: 12px 15px; border: 0; border-bottom: 1px solid var(--line-soft);
  color: inherit; background: transparent; text-align: left; font: inherit; cursor: pointer;
}
.task-row:last-child { border-bottom: 0; }
.task-row:hover { background: rgba(255,255,255,0.022); }
.task-title { margin: 0; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.task-subline { margin-top: 6px; color: var(--faint); font: 10px/1.3 var(--mono); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.task-row-end { display: flex; align-items: center; gap: 12px; }
.status {
  display: inline-flex; align-items: center; gap: 6px; padding: 5px 8px;
  border: 1px solid var(--line); color: var(--muted); background: rgba(255,255,255,0.02);
  font: 9px/1 var(--mono); text-transform: uppercase; letter-spacing: 0.08em; white-space: nowrap;
}
.status::before { content: ""; width: 5px; height: 5px; border-radius: 50%; background: currentColor; }
.status-running, .status-completed, .status-ready-for-human-merge { color: var(--mint); border-color: rgba(142,183,255,0.3); }
.status-queued, .status-waiting-quota, .status-waiting-dependency, .status-waiting-human, .status-cancelling { color: var(--amber); border-color: rgba(240,184,107,0.3); }
.status-failed, .status-blocked, .status-cancelled { color: var(--red); border-color: rgba(239,127,120,0.3); }
.priority { color: var(--muted); font: 11px/1 var(--mono); white-space: nowrap; }
.event-stream { max-height: 300px; overflow: auto; }
.event-item { display: grid; grid-template-columns: 8px minmax(0, 1fr); gap: 11px; padding: 13px 18px; border-bottom: 1px solid var(--line-soft); }
.event-item:last-child { border-bottom: 0; }
.event-mark { width: 6px; height: 6px; margin-top: 5px; background: var(--faint); transform: rotate(45deg); }
.event-kind { color: var(--text); font: 10px/1.4 var(--mono); }
.event-title { margin-top: 4px; color: var(--muted); font-size: 11px; line-height: 1.45; }
.event-time { margin-top: 5px; color: var(--faint); font: 9px/1 var(--mono); }
.execution-map { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 1px; background: var(--line-soft); }
.map-item { padding: 17px 20px; background: var(--panel-strong); }
.map-item strong { display: block; font-size: 12px; }
.map-item small { display: block; margin-top: 6px; color: var(--muted); font: 10px/1.5 var(--mono); }
.task-tools { display: flex; gap: 9px; flex-wrap: wrap; }
.task-heading { display: grid; justify-items: start; gap: 7px; }
.task-heading .text-button { padding-inline: 0; }
.history-notice { padding: 10px 15px; color: var(--mint); background: var(--mint-dim); font-size: 12px; }
.search-field input, .select-field select {
  height: 36px; border: 1px solid var(--line); background: var(--bg-raised); color: var(--text); padding: 0 11px; font-size: 12px;
}
.search-field input { width: min(310px, 42vw); }
.table-wrap { overflow-x: auto; }
.data-table { width: 100%; border-collapse: collapse; min-width: 720px; }
.data-table th {
  padding: 10px 16px; color: var(--faint); text-align: left; border-bottom: 1px solid var(--line);
  font: 9px/1 var(--mono); text-transform: uppercase; letter-spacing: 0.1em;
}
.data-table td { padding: 13px 16px; color: var(--muted); border-bottom: 1px solid var(--line-soft); font-size: 11px; }
.data-table tbody tr { cursor: pointer; }
.data-table tbody tr:hover { background: rgba(255,255,255,0.022); }
.data-table tbody tr:last-child td { border-bottom: 0; }
.cell-main { display: block; max-width: 400px; color: var(--text); font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cell-sub { display: block; margin-top: 4px; color: var(--faint); font: 9px/1.3 var(--mono); }
.mono { font-family: var(--mono); }
.faint { color: var(--faint); }
.gate-actions { white-space: nowrap; }
.gate-actions .text-button + .text-button { margin-left: 10px; }
.gate-next { display: grid; justify-items: start; gap: 6px; min-width: 100px; }
.gate-next button { padding-inline: 0; }
.gate-focus { padding: 10px 15px; border-bottom: 1px solid var(--line-soft); background: var(--mint-dim); font-size: 11px; overflow-wrap: anywhere; }
.gate-focus button { margin-inline-start: 8px; }
.empty-state { padding: 28px 20px; color: var(--faint); text-align: center; font: 11px/1.5 var(--mono); }
.budget-list { display: grid; }
.budget-row { padding: 17px 20px; border-bottom: 1px solid var(--line-soft); }
.budget-row:last-child { border-bottom: 0; }
.budget-top { display: flex; justify-content: space-between; gap: 18px; align-items: baseline; }
.budget-top strong { font: 12px/1 var(--mono); }
.budget-top span { color: var(--muted); font: 10px/1 var(--mono); }
.bar {
  display: block; width: 100%; height: 5px; margin-top: 12px; border: 0;
  background: #182329; appearance: none; overflow: hidden;
}
.bar::-webkit-progress-bar { background: #182329; }
.bar::-webkit-progress-value { background: var(--mint); }
.bar::-moz-progress-bar { background: var(--mint); }
.budget-meta { display: flex; justify-content: space-between; margin-top: 8px; color: var(--faint); font-size: 10px; }
.task-dialog {
  width: min(920px, calc(100vw - 36px)); max-height: calc(100vh - 36px);
  padding: 0; color: var(--text); border: 1px solid var(--line); background: #0c1216; box-shadow: var(--shadow);
}
.task-dialog::backdrop { background: rgba(2, 5, 7, 0.76); backdrop-filter: blur(4px); }
.dialog-shell { display: grid; max-height: calc(100vh - 38px); }
.dialog-header { display: flex; justify-content: space-between; gap: 20px; padding: 22px; border-bottom: 1px solid var(--line); }
.dialog-header > div:first-child { min-width: 0; overflow-wrap: anywhere; }
.dialog-tools { display: flex; gap: 6px; }
.dialog-content { overflow: auto; padding: 22px; }
.guide-dialog { width: min(700px, calc(100vw - 36px)); }
.guide-dialog .dialog-shell { grid-template-rows: auto minmax(0, 1fr); }
.guide-dialog .dialog-header { align-items: center; }
.guide-dialog p { font-size: 13px; line-height: 1.65; }
.guide-summary { margin-bottom: 16px; padding: 12px; border: 1px solid var(--line); background: var(--mint-dim); }
.guide-steps { margin: 0; padding-inline-start: 22px; }
.guide-steps li { padding-inline-start: 5px; }
.guide-steps li + li { margin-top: 16px; }
.guide-steps li::marker { color: var(--mint); font-weight: 600; }
.guide-steps p { margin-bottom: 0; color: var(--muted); }
.guide-steps code { color: var(--text); font-family: var(--mono); overflow-wrap: anywhere; }
.detail-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.task-flow { margin-bottom: 14px; border: 1px solid var(--line); background: var(--bg-raised); }
.task-flow .flow-card { background: var(--panel); }
.task-flow .flow-card[data-state="current"] { background: var(--mint-dim); }
.task-flow-heading { display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; }
.flow-origin { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; color: var(--muted); font-size: 11px; overflow-wrap: anywhere; }
.flow-origin button { padding-inline: 0; }
.flow-next { padding: 12px 15px 14px; border-top: 1px solid var(--line-soft); }
.flow-next strong { font-size: 12px; }
.flow-next p { margin: 5px 0 0; color: var(--muted); font-size: 12px; line-height: 1.55; }
.detail-block { padding: 15px; border: 1px solid var(--line-soft); background: var(--bg-raised); }
.detail-block h3 { margin-bottom: 10px; color: var(--muted); font: 10px/1 var(--mono); text-transform: uppercase; letter-spacing: 0.1em; }
.kv { display: grid; grid-template-columns: 115px minmax(0, 1fr); gap: 10px; margin-top: 7px; font-size: 11px; }
.kv span:first-child { color: var(--faint); }
.kv span:last-child { overflow-wrap: anywhere; }
.prompt-box { max-height: 260px; overflow: auto; white-space: pre-wrap; color: #c8d5d3; font: 10px/1.55 var(--mono); }
.prompt-box ul { margin: 4px 0 10px; padding-inline-start: 18px; }
.timeline { display: grid; gap: 10px; }
.timeline-item { padding-left: 13px; border-left: 1px solid var(--line); }
.timeline-item strong { display: block; font: 10px/1.4 var(--mono); }
.timeline-item small { color: var(--faint); font-size: 10px; }
.worker-runs { display: grid; gap: 10px; }
.worker-run { padding: 11px 0 0; border-top: 1px solid var(--line-soft); }
.worker-run:first-child { padding-top: 0; border-top: 0; }
.worker-run-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.worker-run-head strong { font: 10px/1.4 var(--mono); overflow-wrap: anywhere; }
.worker-run small { display: block; margin-top: 5px; color: var(--faint); font: 9px/1.5 var(--mono); overflow-wrap: anywhere; }
.worker-run .secondary-button { margin-top: 9px; }
.worker-run .error-banner { margin: 8px 0 0; }
.worker-run summary { cursor: pointer; }
.worker-log { margin-top: 9px; padding: 10px; border: 1px solid var(--line-soft); background: #080d10; }
.action-bar { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 10px; }
.primary-button, .secondary-button, .danger-button {
  min-height: 34px; padding: 0 13px; border: 1px solid var(--line); border-radius: 7px;
  background: var(--bg-raised); color: var(--text); cursor: pointer; font-size: 12px; white-space: nowrap;
}
.primary-button { border-color: var(--mint); background: var(--mint); color: #171b31; font-weight: 650; }
.primary-button:hover:not(:disabled) { background: #ccd5ff; }
.secondary-button:hover { border-color: var(--muted); }
.danger-button { border-color: rgba(239,127,120,0.45); color: var(--red); background: rgba(239,127,120,0.07); }
.primary-button:disabled, .secondary-button:disabled, .danger-button:disabled { opacity: 0.45; cursor: wait; }
.action-dialog {
  width: min(430px, calc(100vw - 32px)); padding: 0; color: var(--text);
  border: 1px solid var(--line); border-radius: 12px; background: var(--panel); box-shadow: var(--shadow);
}
.action-dialog::backdrop { background: rgba(2,5,7,0.76); backdrop-filter: blur(4px); }
.action-dialog-shell { padding: 22px; }
.action-dialog-shell h2 { margin-bottom: 10px; }
.action-dialog-shell p { color: var(--muted); font-size: 12px; line-height: 1.6; }
.create-task-fields { display: grid; gap: 12px; margin-bottom: 12px; }
.create-task-fields label { display: grid; gap: 6px; min-width: 0; color: var(--muted); font-size: 12px; }
.create-task-fields input, .create-task-fields select, .create-task-fields textarea {
  width: 100%; min-height: 36px; padding: 8px 10px; border: 1px solid var(--line);
  background: var(--bg-raised); color: var(--text); font: inherit;
}
.create-task-fields textarea { resize: vertical; }
.create-task-fields textarea:focus-visible { outline: 2px solid var(--mint); outline-offset: 3px; }
.history-scope { display: grid; gap: 6px; color: var(--muted); font-size: 12px; }
.action-dialog-shell #history-preview { margin: 12px 0 8px; color: var(--text); }
.github-action-target {
  display: block; margin-top: 12px; padding: 9px 10px; overflow-wrap: anywhere;
  border: 1px solid var(--line); background: #080d10; color: var(--text); font: 10px/1.5 var(--mono);
}
.github-confirm-field { display: grid; gap: 7px; margin-top: 12px; color: var(--faint); font: 9px/1.3 var(--mono); }
.github-confirm-field input {
  width: 100%; min-height: 38px; padding: 0 10px; border: 1px solid var(--line);
  background: var(--bg-raised); color: var(--text); font: 11px/1 var(--mono);
}
.github-confirm-field input:focus { border-color: var(--mint); outline: none; }
.action-dialog-error { margin-bottom: 12px; padding: 9px 10px; border: 1px solid rgba(239,127,120,0.35); color: var(--red); font-size: 11px; }
.action-dialog-buttons { display: flex; justify-content: flex-end; gap: 8px; margin-top: 18px; }
@media (max-width: 1100px) {
  .metrics { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .overview-grid { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 820px) {
  .flow-steps { grid-template-columns: 1fr; gap: 18px; }
  .flow-step:not(:last-child)::after {
    content: '↓'; inset-inline-start: 15px; top: 100%; transform: none; line-height: 18px;
  }
  .flow-return { flex-wrap: wrap; }
  .flow-return button { margin-inline-start: 0; }
}
@media (max-width: 760px) {
  .shell { grid-template-columns: 1fr; }
  .sidebar { position: static; height: auto; padding: 16px; gap: 16px; border-right: 0; border-bottom: 1px solid var(--line); }
  .nav { grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 4px; }
  .nav-item { flex-direction: column; gap: 6px; text-align: center; padding: 8px 3px; font-size: 11px; }
  .sidebar-section, .sidebar-recents, .sidebar-note { display: none; }
  .main { padding: 24px 14px 40px; }
  .topbar { align-items: flex-start; flex-wrap: wrap; }
  .live-block { flex-wrap: wrap; }
  .metrics, .metrics-compact { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .panel-heading-wrap { align-items: stretch; flex-direction: column; }
  .task-tools { flex-direction: column; }
  .search-field input { width: 100%; }
  .detail-grid { grid-template-columns: 1fr; }
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: 0.01ms !important; scroll-behavior: auto !important; }
}
${dashboardSettingsCss}`;

export const dashboardJs = `const labels = ${JSON.stringify(dashboardLabels)};
const taskStages = ${JSON.stringify(dashboardTaskStages)};
const historyClearedEvent = ${JSON.stringify(dashboardHistoryClearedEvent)};

function storedPreference(key) {
  try {
    return localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

function savePreference(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Local storage is optional in restricted browser contexts.
  }
}

const state = {
  view: 'overview',
  project: storedPreference('quotaflow.dashboard.project'),
  timeRange: storedPreference('quotaflow.dashboard.time'),
  lane: storedPreference('quotaflow.dashboard.lane'),
  review: storedPreference('quotaflow.dashboard.review'),
  overview: null,
  tasks: [],
  github: { gates: [], reruns: [] },
  budgets: { policies: [], lanes: [] },
  config: null,
  session: null,
  lastEventId: null,
  eventSource: null,
  pendingAction: null,
  pendingGithubAction: null,
  gateFocus: null,
};

const viewCopy = {
  overview: ['工作流总览', '查看任务进展、等待原因和合并条件'],
  tasks: ['任务', '按流转阶段查看任务，打开详情处理下一步'],
  github: ['合并门禁', '查看提交的门禁记录、下一步和关联任务'],
  budgets: ['预算', '查看预算窗口、执行通道和账户资源策略'],
  settings: ['设置', '管理项目、代理执行和 GitHub 集成'],
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function labelFor(dictionary, value, fallback = '未知状态') {
  return Object.hasOwn(dictionary, value) ? dictionary[value] : fallback;
}

function matchesProject(repository) {
  return !state.project || repository === state.project;
}

function timeRangeMs(value) {
  return {
    '1h': 60 * 60 * 1000,
    '24h': 24 * 60 * 60 * 1000,
    '7d': 7 * 24 * 60 * 60 * 1000,
    '30d': 30 * 24 * 60 * 60 * 1000,
  }[value] || 0;
}

function matchesTime(value) {
  const range = timeRangeMs(state.timeRange);
  return !range || Number(value) >= Date.now() - range;
}

function matchesLane(task) {
  return !state.lane || (task.laneIds || []).includes(state.lane);
}

function reviewStatus(gate) {
  const reasons = new Set((gate.evaluation?.reasons || []).map((reason) => reason.code));
  if (reasons.has('changes_requested')) return 'changes_requested';
  if (reasons.has('independent_review_missing')) return 'missing';
  return 'approved';
}

function matchesReview(gate) {
  return !state.review || reviewStatus(gate) === state.review;
}

function visibleTasks() {
  return state.tasks.filter((task) =>
    matchesProject(task.repository) && matchesTime(task.updatedAt) && matchesLane(task));
}

function latestGateRecords(gates) {
  const latest = new Map();
  for (const gate of gates) {
    const key = gate.repository + '#' + gate.pullNumber;
    if (!latest.has(key) || gate.updatedAt > latest.get(key).updatedAt) latest.set(key, gate);
  }
  return [...latest.values()];
}

function visibleGates(gates) {
  return gates.filter((gate) =>
    matchesProject(gate.repository) && matchesTime(gate.updatedAt) && matchesReview(gate));
}

function visibleReruns() {
  return (state.github.reruns || []).filter((rerun) =>
    matchesProject(rerun.repository) && matchesTime(rerun.updatedAt));
}

function phaseTitle(task) {
  return taskStages.find((stage) => stage.id === task.workflowPhase)?.title ?? '阶段未知';
}

function setLiveState(value) {
  const pill = $('.live-pill');
  pill.dataset.state = value;
  $('#live-label').textContent = value === 'live' ? '实时连接' : value === 'offline' ? '正在重连' : '正在连接';
}

function formatDate(value) {
  if (!value) return '尚无记录';
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(value));
}

function formatOptionalDate(value) {
  return value ? formatDate(value) : '—';
}

function formatRelative(value) {
  if (!value) return '—';
  const seconds = Math.round((Date.now() - new Date(value).getTime()) / 1000);
  if (seconds < 10) return '刚刚';
  if (seconds < 60) return seconds + ' 秒前';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return minutes + ' 分钟前';
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours + ' 小时前';
  return Math.floor(hours / 24) + ' 天前';
}

function shortSha(value) {
  return value ? value.slice(0, 8) : '—';
}

function formatBytes(value) {
  if (value === null || value === undefined) return '—';
  const bytes = Number(value);
  return Number.isFinite(bytes) ? bytes.toLocaleString('zh-CN') + ' 字节' : '—';
}

function statusNode(status, label) {
  const normalized = String(status || 'unknown');
  return element(
    'span',
    'status status-' + normalized.replaceAll('_', '-'),
    label ?? labelFor(labels.taskStatus, normalized),
  );
}

function setError(message) {
  const banner = $('#error-banner');
  banner.hidden = !message;
  banner.textContent = message || '';
}

class DashboardRequestError extends Error {}

function requestError(body, status) {
  return new DashboardRequestError(labelFor(labels.error, body?.error, '请求失败（状态码 ' + status + '）'));
}

function errorMessage(error, fallback) {
  return error instanceof DashboardRequestError ? error.message : fallback;
}

async function api(path) {
  const response = await fetch(path, { headers: { accept: 'application/json' } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw requestError(body, response.status);
  return body;
}

function requestId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
}

let pendingCreation = null;

function openCreateTask() {
  const repositories = state.config?.taskRepositories || [];
  if (!state.session || !repositories.length) return;
  const form = $('#create-task-form');
  form.reset();
  const repository = $('#create-task-repository');
  repository.replaceChildren(...repositories.map((name) => {
    const option = element('option', null, name);
    option.value = name;
    return option;
  }));
  if (repositories.includes(state.project)) repository.value = state.project;
  else if (repositories.includes(state.config?.defaultTaskRepository)) repository.value = state.config.defaultTaskRepository;
  $('#create-task-error').hidden = true;
  pendingCreation = null;
  $('#create-task-dialog').showModal();
}

async function createTask(event) {
  event.preventDefault();
  const confirm = $('#create-task-confirm');
  const session = state.session;
  if (confirm.disabled || !session) return;
  const fields = {
    repository: $('#create-task-repository').value,
    accessMode: $('#create-task-role').value,
    title: $('#create-task-name').value.trim(),
    prompt: $('#create-task-prompt').value.trim(),
  };
  const errorBox = $('#create-task-error');
  const payload = JSON.stringify(fields);
  if (pendingCreation?.payload !== payload) pendingCreation = { payload, id: requestId() };
  const controls = Array.from($('#create-task-form').elements);
  controls.forEach((control) => { control.disabled = true; });
  errorBox.hidden = true;
  try {
    const response = await fetch('/api/tasks', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json', 'x-quotaflow-csrf': session.csrfToken },
      body: JSON.stringify({ ...fields, requestId: pendingCreation.id }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw requestError(result, response.status);
    $('#create-task-dialog').close();
    showTaskPhase('');
    void refresh();
    void openTask(result.task.id);
  } catch (error) {
    errorBox.textContent = errorMessage(error, '创建结果待确认，请重试当前请求');
    errorBox.hidden = false;
  } finally {
    controls.forEach((control) => { control.disabled = false; });
  }
}

function showActionConfirmation(task, action) {
  const cancel = action === 'cancel';
  const start = action === 'start';
  state.pendingAction = {
    task,
    action,
    requestId: requestId(),
  };
  $('#action-dialog-title').textContent = cancel ? '取消任务' : start ? '启动执行' : '重试任务';
  $('#action-dialog-message').textContent = cancel
    ? '将请求停止“' + task.title + '”。运行中的任务会先进入“取消中”，再由执行进程按监督流程停止。'
    : start
      ? '将为“' + task.title + '”启动一次执行。执行进程会复核通道、额度、预算和调度状态，满足条件后才会调用代理。'
      : '将把“' + task.title + '”重新加入队列。任务由调度器安排执行。';
  $('#action-dialog-confirm').textContent = cancel ? '确认取消' : start ? '确认启动' : '确认重试';
  $('#action-dialog-confirm').className = cancel ? 'danger-button' : 'primary-button';
  $('#action-dialog-confirm').disabled = false;
  $('#action-dialog-cancel').disabled = false;
  $('#action-dialog-error').hidden = true;
  $('#action-dialog-error').textContent = '';
  $('#action-dialog').showModal();
}

async function executePendingAction() {
  const pending = state.pendingAction;
  const session = state.session;
  if (!pending || !session) {
    setError('工作台会话不可用，请刷新后重试');
    return;
  }
  const confirm = $('#action-dialog-confirm');
  const cancel = $('#action-dialog-cancel');
  const errorBox = $('#action-dialog-error');
  confirm.disabled = true;
  cancel.disabled = true;
  errorBox.hidden = true;
  try {
    const response = await fetch('/api/tasks/' + encodeURIComponent(pending.task.id) + '/actions', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'content-type': 'application/json',
        'x-quotaflow-csrf': session.csrfToken,
      },
      body: JSON.stringify({
        action: pending.action,
        requestId: pending.requestId,
        confirmTaskId: pending.task.id,
      }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw requestError(body, response.status);
    const taskDialogOpen = $('#task-dialog').open;
    $('#action-dialog').close();
    state.pendingAction = null;
    await refresh();
    if (taskDialogOpen) openTask(pending.task.id);
  } catch (error) {
    errorBox.textContent = errorMessage(error, '任务操作失败，请稍后重试');
    errorBox.hidden = false;
  } finally {
    confirm.disabled = false;
    cancel.disabled = false;
  }
}

function githubConfirmTarget(gate) {
  return gate.repository + '#' + gate.pullNumber + '@' + gate.headSha;
}

function showGithubConfirmation(pending, title, message, label, danger = false) {
  state.pendingGithubAction = { ...pending, requestId: requestId() };
  $('#github-action-title').textContent = title;
  $('#github-action-message').textContent = message;
  $('#github-action-target').textContent = pending.target;
  $('#github-action-input').value = '';
  $('#github-action-input').placeholder = pending.target;
  $('#github-action-error').hidden = true;
  $('#github-action-error').textContent = '';
  $('#github-action-confirm').textContent = label;
  $('#github-action-confirm').className = danger ? 'danger-button' : 'primary-button';
  $('#github-action-confirm').disabled = false;
  $('#github-action-cancel').disabled = false;
  $('#github-action-dialog').showModal();
  $('#github-action-input').focus();
}

function showGithubActionConfirmation(gate, action) {
  if (action === 'ready') {
    showGithubConfirmation(
      { gate, action, target: githubConfirmTarget(gate) },
      '标为可供审查',
      '工作台会核对当前提交，再把此草稿转为可供审查。',
      '确认转为可供审查',
    );
    return;
  }
  const approve = action === 'approve';
  showGithubConfirmation(
    { gate, action, target: githubConfirmTarget(gate) },
    approve ? '提交机器人批准' : '合并请求确认',
    approve
      ? '请先核对改动和检查结果。工作台会复核当前提交，以仓库的 GitHub App 身份提交正式批准。合并需单独确认。'
      : '将为当前提交创建合并提交。合并前会复核自动检查、审查结果和可合并状态。当前提交变化或未通过门禁时会停止。',
    approve ? '确认批准' : '确认合并',
    !approve,
  );
}

async function executeGithubAction() {
  const pending = state.pendingGithubAction;
  const session = state.session;
  const input = $('#github-action-input');
  const errorBox = $('#github-action-error');
  const confirm = $('#github-action-confirm');
  if (confirm.disabled) return;
  if (!pending || !session) {
    errorBox.textContent = '工作台会话不可用，请刷新后重试';
    errorBox.hidden = false;
    return;
  }
  if (input.value !== pending.target) {
    errorBox.textContent = '确认目标不匹配';
    errorBox.hidden = false;
    return;
  }
  const cancel = $('#github-action-cancel');
  confirm.disabled = true;
  cancel.disabled = true;
  errorBox.hidden = true;
  try {
    const publishing = pending.action === 'publish';
    const path = publishing ? '/api/tasks/' + encodeURIComponent(pending.taskId) + '/publication' : '/api/github/actions';
    const payload = publishing ? {
      confirmation: pending.publication,
      requestId: pending.requestId,
    } : {
      action: pending.action,
      repository: pending.gate.repository,
      pullNumber: pending.gate.pullNumber,
      expectedHeadSha: pending.gate.headSha,
      confirmTarget: pending.target,
      requestId: pending.requestId,
    };
    const response = await fetch(path, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'content-type': 'application/json',
        'x-quotaflow-csrf': session.csrfToken,
      },
      body: JSON.stringify(payload),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw requestError(body, response.status);
    if (body?.outcome?.status === 'failed') {
      throw new DashboardRequestError('该请求此前执行失败，请先核对仓库状态');
    }
    $('#github-action-dialog').close();
    const notice = $('#github-notice');
    if (publishing) {
      notice.textContent = '已发布 ' + body.repository + ' #' + body.pullNumber + ' · ' + shortSha(body.head)
        + '。等待当前提交的检查和审查结果。';
      notice.hidden = false;
      state.pendingGithubAction = null;
      showRelatedGate({ repository: body.repository, pullNumber: body.pullNumber, headSha: body.head });
      await refresh();
      return;
    }
    const pull = body.repository + ' #' + body.pullNumber;
    notice.textContent = pending.action === 'merge'
      ? '已合并 ' + pull + ' · 合并提交 ' + shortSha(body.mergeCommitSha)
      : (pending.action === 'ready' ? '已标为可供审查 ' : '已提交机器人批准 ') + pull;
    notice.hidden = false;
    state.pendingGithubAction = null;
    await refresh();
  } catch (error) {
    errorBox.textContent = errorMessage(error, '仓库操作失败，请先核对仓库状态');
    errorBox.hidden = false;
  } finally {
    confirm.disabled = false;
    cancel.disabled = false;
  }
}

let historyPreviewLoad = 0;
let pendingHistory = null;

function historyError(message) {
  const error = $('#history-error');
  error.hidden = !message;
  error.textContent = message || '';
}

async function loadHistoryPreview() {
  const load = ++historyPreviewLoad;
  const dialog = $('#history-dialog');
  const scope = $('#history-scope').value;
  const repository = state.project || null;
  const confirm = $('#history-confirm');
  const output = $('#history-preview');
  pendingHistory = null;
  confirm.disabled = true;
  historyError(null);
  $('#history-project').textContent = (repository || '全部项目') + ' · 全部时间';
  output.textContent = '正在读取清除范围…';
  const params = new URLSearchParams({ scope });
  if (repository) params.set('repository', repository);
  try {
    const preview = await api('/api/task-history?' + params);
    if (load !== historyPreviewLoad || !dialog.open) return;
    pendingHistory = { scope, repository, count: preview.count, previewToken: preview.previewToken, requestId: requestId() };
    output.textContent = preview.count > 0 ? '将清除 ' + preview.count + ' 条历史任务' : '没有符合条件的历史任务';
    confirm.disabled = preview.count === 0;
  } catch (error) {
    if (load !== historyPreviewLoad || !dialog.open) return;
    output.textContent = '';
    historyError(errorMessage(error, '无法读取预览，请关闭后重试'));
  }
}

function openHistoryDialog() {
  if (!state.session?.historyClear) return;
  $('#history-scope').value = 'cancelled';
  $('#history-dialog').showModal();
  void loadHistoryPreview();
}

async function executeHistoryClear() {
  const pending = pendingHistory;
  const session = state.session;
  if (!pending?.count || !session?.historyClear) return;
  const confirm = $('#history-confirm');
  const cancel = $('#history-cancel');
  const scope = $('#history-scope');
  if (scope.disabled) return;
  confirm.disabled = cancel.disabled = scope.disabled = true;
  historyError(null);
  try {
    const { count, ...selection } = pending;
    const response = await fetch('/api/task-history', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json', 'x-quotaflow-csrf': session.csrfToken },
      body: JSON.stringify(selection),
    });
    const body = await response.json().catch(() => ({}));
    if (response.status === 409 && ['history_changed', 'history_request_conflict'].includes(body?.error)) {
      await loadHistoryPreview();
      if (pendingHistory) historyError(requestError(body, response.status).message);
      return;
    }
    if (!response.ok) throw requestError(body, response.status);
    const notice = $('#history-notice');
    notice.textContent = '已清除 ' + body.count + ' 条历史任务';
    notice.hidden = false;
    $('#history-dialog').close();
    await refresh();
  } catch (error) {
    historyError(errorMessage(error, '清除结果待确认，请用同一预览重试'));
  } finally {
    confirm.disabled = !pendingHistory?.count;
    cancel.disabled = scope.disabled = false;
  }
}

let refreshLoad = 0;

async function refresh() {
  const load = ++refreshLoad;
  const button = $('#refresh-button');
  button.disabled = true;
  try {
    const [overview, tasks, github, budgets, config, session] = await Promise.all([
      api('/api/overview'),
      api('/api/tasks'),
      api('/api/github?limit=500'),
      api('/api/budgets'),
      api('/api/config'),
      api('/api/session'),
    ]);
    if (load !== refreshLoad) return;
    state.overview = overview;
    state.tasks = tasks.items || [];
    state.github = github;
    state.budgets = budgets;
    state.config = config;
    state.session = session;
    state.lastEventId = overview.latestEventId ?? state.lastEventId;
    setError(null);
    renderAll();
    if (!state.eventSource) connectEventStream();
    $('#last-updated').textContent = '更新于 ' + formatDate(overview.generatedAt);
  } catch (error) {
    if (load === refreshLoad) setError(errorMessage(error, '无法读取工作台数据，请刷新后重试'));
  } finally {
    if (load === refreshLoad) button.disabled = false;
  }
}

function populateProjectFilter() {
  const select = $('#project-filter');
  const projects = new Set([
    ...(state.config?.taskRepositories || []),
    ...state.tasks.map((task) => task.repository),
    ...(state.github.gates || []).map((gate) => gate.repository),
  ].filter(Boolean));
  select.replaceChildren();
  const all = element('option', null, '全部项目');
  all.value = '';
  select.append(all);
  [...projects].sort().forEach((repository) => {
    const option = element('option', null, repository);
    option.value = repository;
    select.append(option);
  });
  if (state.project && !projects.has(state.project)) state.project = '';
  select.value = state.project;
}

function connectEventStream() {
  if (state.eventSource) state.eventSource.close();
  if (!window.EventSource) {
    setLiveState('offline');
    return;
  }
  const params = new URLSearchParams();
  if (state.lastEventId !== null) params.set('cursor', String(state.lastEventId));
  if (state.project) params.set('repository', state.project);
  const source = new EventSource('/api/events/stream?' + params.toString());
  state.eventSource = source;
  setLiveState('connecting');
  source.addEventListener('open', () => setLiveState('live'));
  source.addEventListener('ready', (message) => {
    try {
      const ready = JSON.parse(message.data);
      if (Number.isSafeInteger(ready.cursor)) state.lastEventId = ready.cursor;
      setLiveState('live');
    } catch {
      setError('实时连接的响应格式无效');
    }
  });
  source.addEventListener('events', (message) => {
    try {
      mergeLiveEvents(JSON.parse(message.data));
    } catch {
      setError('实时事件的内容格式无效');
    }
  });
  source.addEventListener('stream_error', () => setLiveState('offline'));
  source.addEventListener('error', () => setLiveState('offline'));
}

function mergeLiveEvents(events) {
  if (!Array.isArray(events)) throw new Error('事件列表格式无效');
  const byTask = new Map(state.tasks.map((task) => [task.id, task]));
  const recent = state.overview?.recentEvents || [];
  const cleared = new Set();
  const openTaskId = $('#task-dialog').open ? $('#task-dialog').dataset.taskId : null;
  let changed = false;
  let openTaskChanged = false;
  for (const event of events) {
    if (!Number.isSafeInteger(event.id)) continue;
    if (event.kind === historyClearedEvent) {
      state.lastEventId = Math.max(state.lastEventId ?? 0, event.id);
      cleared.add(event.taskId);
      byTask.delete(event.taskId);
      if (event.taskId === openTaskId) $('#task-dialog').close();
      changed = true;
      continue;
    }
    if (event.id <= state.lastEventId || cleared.has(event.taskId)) continue;
    state.lastEventId = event.id;
    if (event.task && matchesProject(event.task.repository)) {
      byTask.set(event.task.id, event.task);
      changed = true;
      if (event.task.id === openTaskId) openTaskChanged = true;
    }
    if (matchesProject(event.repository)) {
      recent.unshift({
        id: event.id,
        taskId: event.taskId,
        taskTitle: event.taskTitle,
        repository: event.repository,
        kind: event.kind,
        detail: event.detail,
        createdAt: event.createdAt,
      });
    }
  }
  if (!changed) return;
  state.tasks = [...byTask.values()];
  if (state.overview) state.overview.recentEvents = recent
    .filter((event) => !cleared.has(event.taskId))
    .sort((left, right) => right.createdAt - left.createdAt)
    .slice(0, 40);
  renderOverview();
  renderTasks();
  if (state.view === 'github') renderGithub();
  if (openTaskChanged) void refreshOpenTaskFlow(openTaskId);
  if (cleared.size) void refresh();
  $('#last-updated').textContent = '实时更新 ' + formatDate(Date.now());
  setLiveState('live');
}

function selectView(view) {
  if (!Object.hasOwn(viewCopy, view)) return;
  if (state.view !== view) window.scrollTo(0, 0);
  state.view = view;
  $('.shell').dataset.view = view;
  $$('.nav-item').forEach((button) => {
    const active = button.dataset.view === view;
    button.classList.toggle('is-active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  $$('.view').forEach((panel) => panel.classList.toggle('is-visible', panel.dataset.viewPanel === view));
  $('#view-title').textContent = viewCopy[view][0];
  $('#view-subtitle').textContent = viewCopy[view][1];
  history.replaceState(null, '', '#' + view);
  if (view === 'settings') {
    settingsSelect(settingsTab);
    void loadSettings();
  }
}

function renderAll() {
  $('#history-clear-button').hidden = !state.session?.historyClear;
  $$('[data-create-task]').forEach((button) => { button.hidden = !(state.session && state.config?.taskRepositories?.length); });
  populateProjectFilter();
  populateLaneFilter();
  renderOverview();
  renderTasks();
  renderGithub();
  renderBudgets();
}

function renderSetupBanner() {
  const banner = $('#setup-banner');
  const hasProject = Boolean(state.config?.taskRepositories?.length);
  const hasLane = Boolean(state.config?.laneCount);
  banner.hidden = hasProject && hasLane;
  if (banner.hidden) return;
  const action = $('#setup-action');
  action.dataset.openSettings = hasProject ? 'execution' : 'projects';
  action.textContent = hasProject ? '添加执行通道' : '配置项目';
  $('#setup-title').textContent = hasProject ? '配置任务执行通道' : '选择要工作的项目';
  $('#setup-description').textContent = hasProject
    ? '添加代理、模型和额度窗口后，就能启动任务。'
    : '设置默认项目路径，或添加要通过 GitHub 协作的仓库。';
}

function metricCard(label, value, detail, tone) {
  const card = element('article', 'metric-card');
  if (tone) card.dataset.tone = tone;
  card.append(element('span', 'metric-label', label));
  card.append(element('strong', 'metric-value', value));
  card.append(element('span', 'metric-detail', detail));
  return card;
}

function showTaskPhase(phase) {
  $('#task-phase-filter').value = phase;
  $('#task-role-filter').value = '';
  $('#task-status-filter').value = '';
  $('#task-search').value = '';
  selectView('tasks');
  renderTasks();
}

function renderWorkflow(tasks) {
  const flow = $('#task-workflow');
  for (const stage of taskStages) {
    let button = flow.querySelector('[data-phase="' + stage.id + '"]');
    if (!button) {
      const step = element('li', 'flow-step');
      button = element('button', 'flow-card');
      button.type = 'button';
      button.dataset.phase = stage.id;
      button.append(
        element('strong', null, stage.title),
        element('span', 'flow-count'),
        element('small', null, stage.description),
      );
      button.addEventListener('click', () => showTaskPhase(stage.id));
      step.append(button);
      flow.append(step);
    }
    const count = tasks.filter((task) => task.workflowPhase === stage.id).length;
    button.querySelector('.flow-count').textContent = count + ' 项';
  }
  $('#task-workflow-context').textContent = '当前范围 ' + tasks.length + ' 项'
    + (state.lane ? ' · 通道 ' + state.lane : '');
  $('#task-workflow-note').textContent = state.session?.actions?.includes('start')
    ? '点击阶段查看任务，在任务详情点“启动执行”触发一次调度。'
    : '点击阶段查看任务，通过命令行启动执行并触发调度。';

  const candidates = visibleGates(latestGateRecords(state.github.gates || []));
  const ready = candidates.filter((gate) => gate.evaluation?.status === 'ready_for_human_merge').length;
  $('#gate-workflow-summary').textContent = ready > 0
    ? '最近记录中 ' + ready + ' 项通过门禁，待确认当前提交'
    : '通过门禁后确认目标提交';
}

function renderOverview() {
  if (!state.overview) return;
  renderSetupBanner();
  const tasks = visibleTasks().slice().sort((left, right) => right.updatedAt - left.updatedAt);
  renderWorkflow(tasks);

  const recents = $('#sidebar-recents');
  recents.replaceChildren();
  tasks.slice(0, 7).forEach((task) => {
    const button = element('button', 'sidebar-recent');
    button.type = 'button';
    button.append(element('span', null, task.title));
    button.append(element('small', null, labelFor(labels.taskStatus, task.status) + ' · 优先级 ' + task.priority));
    button.addEventListener('click', () => openTask(task.id));
    recents.append(button);
  });
  if (!recents.children.length) recents.append(element('small', 'empty-state', '暂无任务'));

  const taskList = $('#overview-task-list');
  taskList.replaceChildren();
  tasks.slice(0, 6).forEach((task) => {
    const row = element('button', 'task-row');
    row.type = 'button';
    row.dataset.taskId = task.id;
    const copy = element('div');
    copy.append(element('h3', 'task-title', task.title));
    copy.append(element('p', 'task-subline', task.repository + ' · ' + task.id));
    const end = element('div', 'task-row-end');
    end.append(element('span', 'priority', '优先级 ' + task.priority));
    end.append(statusNode(task.status));
    row.append(copy, end);
    row.addEventListener('click', () => openTask(task.id));
    taskList.append(row);
  });
  if (!taskList.children.length) taskList.append(element('div', 'empty-state', '暂无任务'));

  const stream = $('#event-stream');
  stream.replaceChildren();
  (state.overview.recentEvents || [])
    .filter((event) => {
      if (!matchesProject(event.repository) || !matchesTime(event.createdAt)) return false;
      if (!state.lane) return true;
      return state.tasks.some((task) =>
        task.id === event.taskId && (task.laneIds || []).includes(state.lane));
    })
    .slice(0, 9)
    .forEach((event) => {
      const item = element('article', 'event-item');
      item.append(element('span', 'event-mark'));
      const copy = element('div');
      copy.append(element('div', 'event-kind', labelFor(labels.eventKind, event.kind, '其他事件')));
      copy.append(element('div', 'event-title', event.taskTitle));
      copy.append(element('div', 'event-time', formatRelative(event.createdAt)));
      item.append(copy);
      stream.append(item);
    });
  if (!stream.children.length) stream.append(element('div', 'empty-state', '暂无事件'));

  const map = $('#execution-map');
  map.replaceChildren();
  (state.overview.repositories || [])
    .filter((repository) => matchesProject(repository.repository))
    .forEach((repository) => {
      const item = element('div', 'map-item');
      item.append(element('strong', null, repository.repository));
      item.append(element('small', null, repository.branchPrefixes.map((prefix) => prefix + '*').join(' · ')));
      map.append(item);
    });
  (state.overview.lanes || []).forEach((lane) => {
    const item = element('div', 'map-item');
    item.append(element('strong', null, lane.id));
    item.append(element('small', null, [
      labelFor(labels.agent, lane.agent, lane.agent), lane.model, labelFor(labels.provider, lane.provider, '未知接入方式'),
    ].join(' · ')));
    map.append(item);
  });
}

function populateStatusFilter(tasks) {
  const select = $('#task-status-filter');
  const current = select.value;
  select.replaceChildren();
  const all = element('option', null, '全部状态');
  all.value = '';
  select.append(all);
  [...new Set(tasks.map((task) => task.status))].sort().forEach((status) => {
    const option = element('option', null, labelFor(labels.taskStatus, status));
    option.value = status;
    select.append(option);
  });
  select.value = [...select.options].some((option) => option.value === current) ? current : '';
}

function populateLaneFilter() {
  const select = $('#task-lane-filter');
  const lanes = new Set([
    ...(state.budgets?.lanes || []).map((lane) => lane.id),
    ...state.tasks.flatMap((task) => task.laneIds || []),
  ].filter(Boolean));
  select.replaceChildren();
  const all = element('option', null, '全部执行通道');
  all.value = '';
  select.append(all);
  [...lanes].sort().forEach((lane) => {
    const option = element('option', null, lane);
    option.value = lane;
    select.append(option);
  });
  if (state.lane && !lanes.has(state.lane)) state.lane = '';
  select.value = state.lane;
}

function renderTasks() {
  const phase = $('#task-phase-filter').value;
  const role = $('#task-role-filter').value;
  const tasks = visibleTasks().filter((task) => (!phase || task.workflowPhase === phase) && (!role || task.accessMode === role));
  populateStatusFilter(tasks);
  const search = $('#task-search').value.trim().toLowerCase();
  const status = $('#task-status-filter').value;
  const items = tasks.filter((task) =>
    (!status || task.status === status) && (!search || [task.id, task.title, task.repository, task.repoPath]
      .some((value) => String(value).toLowerCase().includes(search))));
  const body = $('#task-table-body');
  body.replaceChildren();
  items.forEach((task) => {
    const row = element('tr');
    row.addEventListener('click', () => openTask(task.id));
    const taskCell = element('td');
    taskCell.append(element('span', 'cell-main', task.title));
    taskCell.append(element('span', 'cell-sub', task.repository + ' · ' + task.id));
    const statusCell = element('td');
    statusCell.append(statusNode(task.status), element('span', 'cell-sub', phaseTitle(task)));
    const priorityCell = element('td', 'priority', task.priority);
    const roleCell = element('td', null, labelFor(labels.taskRole, task.accessMode, '未知角色'));
    roleCell.append(element('span', 'cell-sub', labelFor(labels.accessMode, task.accessMode, '未知模式')));
    const updatedCell = element('td', 'mono', formatRelative(task.updatedAt));
    const actionCell = element('td');
    const inspect = element('button', 'text-button', '查看详情 →');
    inspect.type = 'button';
    inspect.addEventListener('click', (event) => {
      event.stopPropagation();
      openTask(task.id);
    });
    actionCell.append(inspect);
    row.append(taskCell, statusCell, priorityCell, roleCell, updatedCell, actionCell);
    body.append(row);
  });
  $('#task-empty').hidden = items.length > 0;
}

function showRelatedGate(origin) {
  state.gateFocus = origin;
  $('#task-dialog').close();
  selectView('github');
  renderGithub();
}

function matchesGateFocus(record) {
  const focus = state.gateFocus;
  return record.repository.toLowerCase() === focus.repository && record.pullNumber === focus.pullNumber
    && record.headSha.toLowerCase() === focus.headSha;
}

function gateNextStep(gate, closed, latest) {
  const cell = element('td');
  const list = element('div', 'gate-next');
  if (!latest) list.append(element('span', 'faint', '存在更新的门禁记录'));
  for (const action of gate.nextActions || []) {
    if (latest) {
      const waitingForChecks = action.kind === 'refresh_evidence'
        && action.reasonCodes?.some((code) => code === 'ci_pending' || code === 'ci_missing');
      list.append(element('span', null, waitingForChecks
        ? '等待当前提交的检查结果'
        : labelFor(labels.gateAction, action.kind, '核对门禁原因')));
    }
    if (action.taskId) {
      const task = state.tasks.find((candidate) => candidate.id === action.taskId);
      if (!task) {
        list.append(element('span', 'faint', '关联任务已清除'));
        continue;
      }
      const button = element('button', 'text-button', '查看任务 · ' + labelFor(labels.taskStatus, task.status));
      button.type = 'button';
      button.addEventListener('click', () => openTask(action.taskId));
      list.append(button);
    }
  }
  if (!list.children.length) list.append(element('span', 'faint', closed ? '流程已结束' : '—'));
  cell.append(list);
  return cell;
}

function renderGithub() {
  const focus = state.gateFocus;
  const records = state.github.gates || [];
  const latest = new Set(latestGateRecords(records));
  const history = $('#gate-history-filter').value === 'all';
  const gates = focus ? records.filter(matchesGateFocus) : visibleGates(history ? records : [...latest]);
  const reruns = focus ? (state.github.reruns || []).filter(matchesGateFocus) : visibleReruns();
  $('#gate-focus').hidden = !focus;
  $('#review-filter').disabled = Boolean(focus);
  $('#gate-history-filter').disabled = Boolean(focus);
  if (focus) $('#gate-focus-label').textContent = '关联门禁 ' + focus.repository + ' #' + focus.pullNumber + ' · ' + shortSha(focus.headSha);
  const blocked = gates.filter((gate) => gate.evaluation?.status === 'blocked').length;
  $('#github-metrics').replaceChildren(
    metricCard('门禁记录', gates.length, blocked + ' 条受阻', blocked ? 'amber' : 'mint'),
    metricCard('待人工合并', gates.filter((gate) => gate.evaluation?.status === 'ready_for_human_merge').length, '已通过门禁', 'mint'),
    metricCard('检查复跑', reruns.length, reruns.filter((rerun) => rerun.state === 'failed').length + ' 次请求失败', 'blue'),
    metricCard('已请求复跑', reruns.filter((rerun) => rerun.state === 'requested').length, '同一提交复跑', 'amber'),
  );
  const body = $('#gate-table-body');
  body.replaceChildren();
  gates.forEach((gate) => {
    const row = element('tr');
    const actions = element('td', 'gate-actions');
    const latestRecord = latest.has(gate);
    const writesEnabled = latestRecord && state.session?.githubRepositories?.includes(gate.repository);
    const gateStatus = gate.evaluation?.status;
    const reasonCodes = (gate.evaluation?.reasons || []).map((reason) => reason.code);
    const closed = reasonCodes.includes('pull_not_open');
    const reasons = reasonCodes.map((code) => labelFor(labels.gateReason, code, '其他门禁原因'));
    const pull = element('td', 'mono');
    pull.append(element('span', 'cell-main', '#' + gate.pullNumber), element('span', 'cell-sub', gate.repository));
    row.append(
      pull,
      element('td', 'mono', shortSha(gate.headSha)),
      element('td', null, ''),
      element('td', null, [...new Set(reasons)].join('、') || (gateStatus === 'ready_for_human_merge' ? '全部检查通过' : '—')),
      gateNextStep(gate, closed, latestRecord),
      element('td', 'mono', formatRelative(gate.updatedAt)),
      actions,
    );
    row.children[2].append(statusNode(gateStatus, labelFor(labels.gateStatus, gateStatus)));
    if (!closed && reasonCodes.includes('draft') && state.session?.githubActions?.includes('ready') && writesEnabled) {
      const ready = element('button', 'text-button', '标为可供审查');
      ready.type = 'button';
      ready.addEventListener('click', () => showGithubActionConfirmation(gate, 'ready'));
      actions.append(ready);
    }
    if (
      !closed && reviewStatus(gate) === 'missing'
      && state.session?.githubActions?.includes('approve')
      && writesEnabled
    ) {
      const approve = element('button', 'text-button', '机器人批准');
      approve.type = 'button';
      approve.addEventListener('click', () => showGithubActionConfirmation(gate, 'approve'));
      actions.append(approve);
    }
    if (
      gate.evaluation?.status === 'ready_for_human_merge'
      && state.session?.githubActions?.includes('merge')
      && writesEnabled
    ) {
      const merge = element('button', 'text-button', '合并');
      merge.type = 'button';
      merge.addEventListener('click', () => showGithubActionConfirmation(gate, 'merge'));
      actions.append(merge);
    }
    if (!actions.children.length) actions.append(element('span', 'faint', '—'));
    body.append(row);
  });
  const empty = $('#gate-empty');
  empty.hidden = gates.length > 0;
  empty.textContent = focus ? '最近记录中没有找到该提交的门禁' : '暂无门禁记录';

  const list = $('#rerun-list');
  list.replaceChildren();
  reruns.slice(0, 10).forEach((rerun) => {
    const item = element('article', 'event-item');
    item.append(element('span', 'event-mark'));
    const text = element('div');
    text.append(element('div', 'event-kind', '#' + rerun.pullNumber + ' · 运行编号 ' + rerun.runId));
    text.append(element('div', 'event-title', labelFor(labels.rerunState, rerun.state) + ' · 请求 ' + rerun.requestCount + ' 次 · ' + shortSha(rerun.headSha)));
    text.append(element('div', 'event-time', formatRelative(rerun.updatedAt)));
    item.append(text);
    list.append(item);
  });
  if (!list.children.length) list.append(element('div', 'empty-state', '暂无复跑记录'));
}

function renderBudgets() {
  const policies = state.budgets.policies || [];
  const lanes = state.budgets.lanes || [];
  const used = policies.reduce((sum, policy) => sum + Number(policy.used || 0), 0);
  const available = policies.reduce((sum, policy) => sum + Number(policy.available || 0), 0);
  const active = policies.reduce((sum, policy) => sum + Number(policy.activeLeases || 0), 0);
  $('#budget-cards').replaceChildren(
    metricCard('预算策略', policies.length, '已配置的账户', 'blue'),
    metricCard('已用预算', used.toFixed(2), '按估算汇总', 'amber'),
    metricCard('可用预算', available.toFixed(2), '已扣除预留额度', 'mint'),
    metricCard('在用预算租约', active, '执行尝试占用', 'red'),
  );

  const list = $('#budget-list');
  list.replaceChildren();
  policies.forEach((policy) => {
    const row = element('div', 'budget-row');
    const top = element('div', 'budget-top');
    top.append(element('strong', null, policy.account + ' · ' + labelFor(labels.budgetUnit, policy.unit, policy.unit)));
    top.append(element('span', null, '已用 ' + Number(policy.used || 0).toFixed(2)));
    const bar = element('progress', 'bar');
    bar.max = Math.max(1, Number(policy.limit || 0));
    bar.value = Math.max(0, Number(policy.used || 0));
    const meta = element('div', 'budget-meta');
    meta.append(element('span', null, '可用 ' + Number(policy.available || 0).toFixed(2)));
    meta.append(element('span', null, '上限 ' + policy.limit + ' · 预留 ' + policy.reserve));
    row.append(top, bar, meta);
    list.append(row);
  });
  if (!policies.length) list.append(element('div', 'empty-state', '未配置预算策略'));

  const laneList = $('#lane-list');
  laneList.replaceChildren();
  lanes.forEach((lane) => {
    const item = element('article', 'event-item');
    item.append(element('span', 'event-mark'));
    const text = element('div');
    text.append(element('div', 'event-kind', lane.id));
    text.append(element('div', 'event-title', labelFor(labels.agent, lane.agent, lane.agent) + ' · ' + lane.model));
    text.append(element('div', 'event-time', labelFor(labels.provider, lane.provider, '未知接入方式') + ' · ' + lane.account + ' · 并发上限 ' + lane.slots));
    item.append(text);
    laneList.append(item);
  });
  if (!laneList.children.length) laneList.append(element('div', 'empty-state', '未配置执行通道'));
}

function keyValue(container, label, value) {
  const row = element('div', 'kv');
  row.append(element('span', null, label));
  row.append(element('span', 'mono', value));
  container.append(row);
}

function detailBlock(title, content) {
  const block = element('section', 'detail-block');
  block.append(element('h3', null, title));
  block.append(content);
  return block;
}

function relatedGate(events) {
  const source = (events || []).find((event) => event.kind === 'task_created')?.detail;
  if (source?.source !== 'github_action_plan'
    || typeof source.repository !== 'string' || !Number.isInteger(source.pullNumber) || source.pullNumber <= 0
    || typeof source.headSha !== 'string' || !/^[0-9a-f]{40}$/i.test(source.headSha)) return null;
  return { repository: source.repository.toLowerCase(), pullNumber: source.pullNumber, headSha: source.headSha.toLowerCase(), kind: source.kind };
}

function nextTaskStep(detail, active, reachedLimit, origin) {
  const task = detail.task;
  const start = state.session?.actions?.includes('start') ? '点击“启动执行”' : '通过命令行启动执行';
  const due = task.nextWakeAt > Date.now() ? '最早可在 ' + formatDate(task.nextWakeAt) + ' 复核。' : '';
  if (active?.stage === 'checkpoint') return ['等待收尾', '执行进程已进入收尾阶段，请等待检查点与结果写入。'];
  if (task.status === 'blocked') {
    const block = (detail.events || []).slice().reverse().find((event) =>
      event.kind === 'blocked' || (event.kind === 'attempt_finished' && event.detail?.status === 'blocked'));
    const reason = labelFor(labels.taskBlock, block?.detail?.reason, '任务受阻');
    if (active) return [reason, '先核验上一轮执行已停止，再恢复任务。'];
    if (!reachedLimit) return [reason, '查看执行记录，解除阻塞后重新入队。'];
  }
  if (reachedLimit && !active && !['completed', 'cancelled'].includes(task.status)) {
    return ['已达执行次数上限', '查看检查点和执行记录，确定是否需要另行创建任务。'];
  }
  switch (task.status) {
    case 'queued':
      return ['等待启动执行', due + start + '，调度器会检查额度、预算和并发。'];
    case 'waiting_quota': {
      const last = (detail.events || []).slice().reverse().find((event) => event.kind === 'waiting_quota' || event.kind === 'attempt_finished');
      const filters = last?.detail?.filters || [];
      const reasons = filters.filter((filter) => filter.reason !== 'eligible').map((filter) =>
        filter.laneId + ' · ' + labelFor(labels.laneWait, filter.reason, '通道暂不可用'));
      return ['等待执行资源', (reasons.length ? reasons.join('。') + '。' : '') + due + '资源就绪后，' + start + '复核。'];
    }
    case 'waiting_dependency':
      return ['等待前置条件', '前置条件满足后，重新入队并启动执行。'];
    case 'waiting_human':
      return ['等待人工处理', '处理完待确认事项后，重新入队并启动执行。'];
    case 'running':
      return ['等待执行完成', '执行结束后核对进程停止状态，再记录结果和可用检查点。'];
    case 'cancelling':
      return ['等待执行停止', '确认进程停止后，任务将记录取消结果。'];
    case 'completed':
      if (origin?.kind === 'independent_review') return ['复核审查结论', '读完审查结论后，返回关联门禁核对当前提交。'];
      if (task.accessMode === 'read_only') return ['复核审查结论', '查看本次只读任务的审查结论。'];
      if (origin) return ['检查修复结果', '查看检查点改动。修复经授权推送后，新提交会重新过门禁。'];
      return ['验收执行结果', '查看执行结果和检查点改动。'];
    case 'failed':
      return ['排查失败', '查看执行记录和日志，处理失败原因后重新入队。'];
    case 'cancelled':
      return ['流程已结束', '任务已取消，可查看已有记录。'];
    default:
      return ['查看任务状态', '刷新详情以获取最新记录。'];
  }
}

let startAvailabilityTimer;

function updateStartAvailability(button, nextWakeAt) {
  const wait = nextWakeAt - Date.now();
  button.disabled = wait > 0;
  if (wait > 0) {
    startAvailabilityTimer = setTimeout(() => {
      if (button.isConnected) updateStartAvailability(button, nextWakeAt);
    }, Math.min(wait, 2_147_483_647));
  }
}

function taskActionBar(task, active, reachedLimit) {
  const bar = element('div', 'action-bar');
  const actions = state.session?.actions || [];
  const available = [];
  if (!active && !reachedLimit && ['queued', 'waiting_quota'].includes(task.status) && actions.includes('start')) {
    available.push(['start', '启动执行', 'primary-button']);
  }
  if (!active && !reachedLimit && ['failed', 'blocked', 'waiting_quota', 'waiting_dependency', 'waiting_human'].includes(task.status) && actions.includes('retry')) {
    available.push(['retry', '重新入队', 'secondary-button']);
  }
  if (!['completed', 'cancelled', 'cancelling'].includes(task.status) && actions.includes('cancel')) {
    available.push(['cancel', '取消任务', 'danger-button']);
  }
  available.forEach(([action, label, className]) => {
    const button = element('button', className, label);
    button.type = 'button';
    if (action === 'start') updateStartAvailability(button, task.nextWakeAt);
    button.addEventListener('click', () => showActionConfirmation(task, action));
    bar.append(button);
  });
  return bar;
}

function taskFlow(detail) {
  clearTimeout(startAvailabilityTimer);
  const task = detail.task;
  const phase = detail.workflowPhase;
  const attempts = detail.attempts || [];
  const active = attempts.find((attempt) => attempt.stage !== 'done');
  const origin = relatedGate(detail.events);
  const reachedLimit = Number.isInteger(detail.attemptLimit) && attempts.length >= detail.attemptLimit;
  const scheduled = attempts.length > 0 || (detail.events || []).some((event) => event.kind === 'waiting_quota');
  const terminal = ['completed', 'failed', 'blocked', 'cancelled'].includes(task.status) && !active;
  const saved = task.checkpoint && attempts.some((attempt) => attempt.checkpoint === task.checkpoint);
  const outcome = terminal ? labelFor(labels.taskStatus, task.status) : active?.stage === 'checkpoint' ? '正在记录结果' : '待记录结果';
  const evidence = {
    queue: ['已创建任务', true],
    schedule: [phase === 'schedule' ? labelFor(labels.taskStatus, task.status) : scheduled ? '已有调度记录' : terminal ? '未调度' : '待调度', scheduled],
    execute: [active ? active.laneId + ' · ' + labelFor(labels.attemptStage, active.stage) : attempts.length ? '已有 ' + attempts.length + ' 次尝试' : '尚无执行尝试', attempts.length > 0],
    result: [saved ? outcome + ' · 检查点 ' + shortSha(task.checkpoint) : outcome, terminal || Boolean(saved)],
  };

  const panel = element('section', 'task-flow');
  panel.id = 'task-flow';
  panel.dataset.taskId = task.id;
  panel.setAttribute('aria-labelledby', 'task-flow-title');
  const header = element('div', 'panel-heading');
  const title = element('div', 'task-flow-heading');
  const heading = element('h3', null, '当前流转');
  heading.id = 'task-flow-title';
  title.append(heading, statusNode(task.status));
  header.append(title);
  const source = element('div', 'flow-origin', origin ? origin.repository + ' #' + origin.pullNumber : '本地任务');
  if (origin) {
    const link = element('button', 'text-button', '查看关联门禁 →');
    link.type = 'button';
    link.addEventListener('click', () => showRelatedGate(origin));
    source.append(link);
  }
  header.append(source);

  const steps = element('ol', 'flow-steps');
  for (const stage of taskStages) {
    const step = element('li', 'flow-step');
    const card = element('div', 'flow-card');
    const [description, visited] = evidence[stage.id];
    if (stage.id === phase) {
      card.dataset.state = 'current';
      step.setAttribute('aria-current', 'step');
      card.append(element('span', 'flow-marker', '当前阶段'));
    } else if (visited) {
      card.dataset.state = 'visited';
    }
    card.append(element('strong', null, stage.title), element('small', null, description));
    step.append(card);
    steps.append(step);
  }
  const next = element('div', 'flow-next');
  const [label, message] = nextTaskStep(detail, active, reachedLimit, origin);
  next.append(element('strong', null, '下一步 · ' + label), element('p', null, message));
  const actions = taskActionBar(task, active, reachedLimit);
  if (actions.children.length) next.append(actions);
  panel.append(header, steps, next);
  return panel;
}

let taskDetailLoad = 0;
let taskFlowLoad = 0;

function taskOutput(detail) {
  const outcome = detail.events.findLast((event) => event.kind === 'attempt_finished');
  const output = outcome?.detail?.agentOutput;
  const block = detailBlock(
    detail.task.accessMode === 'read_only' ? '审查结论' : '执行结果',
    element('pre', 'prompt-box', output),
  );
  block.id = 'task-output';
  block.hidden = typeof output !== 'string' || !output;
  return block;
}

function taskCheckpoint(detail) {
  const task = detail.task;
  const body = element('div');
  const tools = element('div', 'action-bar');
  const button = element('button', 'secondary-button', '查看改动');
  const result = element('pre', 'prompt-box worker-log');
  result.hidden = true;
  button.type = 'button';
  button.addEventListener('click', async () => {
    button.disabled = true;
    result.hidden = false;
    result.textContent = '正在读取检查点…';
    try {
      const diff = await api('/api/tasks/' + encodeURIComponent(task.id) + '/checkpoint');
      if (diff.checkpoint !== task.checkpoint) throw new DashboardRequestError('检查点已变化，请刷新任务详情');
      result.textContent = (diff.text || '此检查点没有文件改动') + (diff.truncated ? '\\n\\n改动预览已截断' : '');
      button.hidden = true;
    } catch (error) {
      result.textContent = errorMessage(error, '无法读取改动，请重试');
    } finally {
      button.disabled = false;
    }
  });
  tools.append(button);
  const published = detail.events.findLast((event) => event.kind === 'dashboard_published')?.detail;
  if (published?.head === task.checkpoint) {
    const gate = element('button', 'secondary-button', '查看已发布的合并请求');
    gate.type = 'button';
    gate.addEventListener('click', () => showRelatedGate({
      repository: published.repository, pullNumber: published.pullNumber, headSha: published.head,
    }));
    tools.append(gate);
  } else if (detail.canPublish) {
    const publish = element('button', 'primary-button', '发布到 GitHub');
    const failure = element('p', 'action-dialog-error');
    failure.setAttribute('role', 'alert');
    failure.hidden = true;
    publish.type = 'button';
    publish.addEventListener('click', async () => {
      publish.disabled = true;
      failure.hidden = true;
      try {
        const publication = await api('/api/tasks/' + encodeURIComponent(task.id) + '/publication');
        if (!publish.isConnected || !$('#task-dialog').open) return;
        if (publication.head !== task.checkpoint) throw new DashboardRequestError('检查点已变化，请刷新任务详情');
        const action = publication.pullNumber ? '更新合并请求 #' + publication.pullNumber : '创建合并请求';
        showGithubConfirmation(
          { action: 'publish', taskId: task.id, target: publication.target, publication },
          '发布检查点',
          '发布者 ' + publication.account + '。目标分支 ' + publication.base + '。确认后推送此检查点并' + action + '。',
          '确认发布',
        );
      } catch (error) {
        failure.textContent = errorMessage(error, '无法读取发布预览，请重试');
        failure.hidden = false;
      } finally {
        publish.disabled = false;
      }
    });
    tools.append(publish);
    body.append(failure);
  }
  body.prepend(tools);
  body.append(result);
  const block = detailBlock('检查点改动', body);
  block.id = 'task-checkpoint';
  block.dataset.checkpoint = task.checkpoint || '';
  block.dataset.publishable = String(detail.canPublish);
  block.hidden = task.accessMode !== 'write' || !task.checkpoint;
  return block;
}

async function refreshOpenTaskFlow(taskId) {
  const flow = $('#task-flow');
  const dialog = $('#task-dialog');
  if (!dialog.open || flow?.dataset.taskId !== taskId || state.pendingAction) return;
  const load = ++taskFlowLoad;
  try {
    const detail = await api('/api/tasks/' + encodeURIComponent(taskId));
    if (load === taskFlowLoad && flow.isConnected && dialog.open && !state.pendingAction) {
      flow.replaceWith(taskFlow(detail));
      $('#task-output')?.replaceWith(taskOutput(detail));
      const checkpoint = $('#task-checkpoint');
      if (checkpoint?.dataset.checkpoint !== (detail.task.checkpoint || '')
        || checkpoint?.dataset.publishable !== String(detail.canPublish)) {
        checkpoint?.replaceWith(taskCheckpoint(detail));
      }
    }
  } catch {
    // Keep the last recorded progress visible until the next update.
  }
}

async function openTask(taskId) {
  const dialog = $('#task-dialog');
  const content = $('#dialog-content');
  const load = ++taskDetailLoad;
  taskFlowLoad += 1;
  clearTimeout(startAvailabilityTimer);
  dialog.dataset.taskId = taskId;
  $('#dialog-title').textContent = '载入任务…';
  $('#dialog-meta').textContent = taskId;
  content.replaceChildren(element('div', 'empty-state', '正在读取任务状态'));
  if (!dialog.open) dialog.showModal();
  try {
    const detail = await api('/api/tasks/' + encodeURIComponent(taskId));
    if (load !== taskDetailLoad || !dialog.open) return;
    $('#dialog-title').textContent = detail.task.title;
    $('#dialog-meta').textContent = detail.task.id + ' · ' + detail.task.repoPath;
    content.replaceChildren();
    const grid = element('div', 'detail-grid');

    const facts = element('div');
    keyValue(facts, '优先级', detail.task.priority);
    keyValue(facts, '任务角色', labelFor(labels.taskRole, detail.task.accessMode, '未知角色'));
    keyValue(facts, '访问模式', labelFor(labels.accessMode, detail.task.accessMode, '未知模式'));
    keyValue(facts, '工作树路径', detail.task.workspacePath);
    keyValue(facts, '检查点', detail.task.checkpoint || '—');
    keyValue(facts, '创建时间', formatDate(detail.task.createdAt));
    keyValue(facts, '更新时间', formatDate(detail.task.updatedAt));
    grid.append(detailBlock('任务信息', facts));

    const attempts = element('div', 'timeline');
    (detail.attempts || []).slice().reverse().forEach((attempt) => {
      const item = element('div', 'timeline-item');
      item.append(element('strong', null, '#' + attempt.id + ' · '
        + labelFor(labels.agent, attempt.agent, attempt.agent) + ' · ' + labelFor(labels.attemptStage, attempt.stage, '未知阶段')));
      item.append(element('small', null, attempt.model + ' · ' + formatDate(attempt.startedAt)));
      attempts.append(item);
    });
    if (!attempts.children.length) attempts.append(element('small', null, '尚无执行尝试'));
    grid.append(detailBlock('执行尝试', attempts));

    const workerRuns = element('div', 'worker-runs');
    (detail.workerRuns || []).forEach((run) => {
      const item = element('article', 'worker-run');
      const head = element('div', 'worker-run-head');
      head.append(element('strong', null, '请求编号 ' + run.requestId));
      head.append(statusNode(
        run.state === 'exited'
          ? 'completed'
          : run.state === 'started'
            ? 'running'
            : run.state === 'failed'
              ? 'failed'
              : 'queued',
        labelFor(labels.workerState, run.state),
      ));
      item.append(head);
      item.append(element(
        'small',
        null,
        '进程编号 ' + (run.pid ?? '—') + ' · 退出码 ' + (run.exitCode ?? '—'),
      ));
      item.append(element(
        'small',
        null,
        '请求于 ' + formatOptionalDate(run.requestedAt)
          + ' · 启动于 ' + formatOptionalDate(run.startedAt)
          + ' · 退出于 ' + formatOptionalDate(run.exitedAt),
      ));
      if (run.error) {
        const diagnostic = element('details', 'error-banner');
        diagnostic.append(
          element('summary', null, '查看原始错误'),
          element('pre', 'prompt-box worker-log', run.error),
        );
        item.append(diagnostic);
      }
      if (run.logAvailable) {
        const log = element('pre', 'prompt-box worker-log');
        log.hidden = true;
        const button = element(
          'button',
          'secondary-button',
          '查看日志 · ' + formatBytes(run.logBytes),
        );
        button.type = 'button';
        button.addEventListener('click', async () => {
          button.disabled = true;
          try {
            const response = await api(
              '/api/tasks/' + encodeURIComponent(detail.task.id)
                + '/workers/' + encodeURIComponent(run.requestId) + '/log',
            );
            log.textContent = response.truncated
              ? '仅显示最后 ' + formatBytes(response.bytes) + '（源文件 '
                + formatBytes(response.sourceBytes) + '）\\n\\n' + response.text
              : response.text || '（日志为空）';
            log.hidden = false;
            button.textContent = '刷新日志 · ' + formatBytes(response.bytes);
          } catch (error) {
            log.textContent = errorMessage(error, '日志读取失败，请稍后重试');
            log.hidden = false;
          } finally {
            button.disabled = false;
          }
        });
        item.append(button, log);
      } else {
        item.append(element('small', null, '日志尚未写入或文件不可用'));
      }
      workerRuns.append(item);
    });
    if (!workerRuns.children.length) {
      workerRuns.append(element('small', null, '尚无执行记录'));
    }
    grid.append(detailBlock('执行记录', workerRuns));

    const prompt = element('div', 'prompt-box', detail.task.prompt);
    content.append(taskFlow(detail), taskOutput(detail), taskCheckpoint(detail), grid, detailBlock('任务提示词', prompt));

    const handoff = element('div', 'prompt-box');
    const note = detail.handoffNote?.note;
    for (const [key, title] of Object.entries(labels.handoffField)) {
      if (!note?.[key]?.length) continue;
      const entries = element('ul');
      for (const entry of note[key]) entries.append(element('li', null, entry));
      handoff.append(element('strong', null, title), entries);
    }
    if (!handoff.children.length) handoff.textContent = '当前检查点没有交接笔记';
    content.append(detailBlock('交接笔记', handoff));

    const timeline = element('div', 'timeline');
    (detail.events || []).slice(-30).reverse().forEach((event) => {
      const item = element('div', 'timeline-item');
      item.append(element('strong', null, labelFor(labels.eventKind, event.kind, '其他事件')));
      item.append(element('small', null, formatDate(event.createdAt)));
      timeline.append(item);
    });
    if (!timeline.children.length) timeline.append(element('small', null, '暂无事件'));
    content.append(detailBlock('事件记录', timeline));
  } catch (error) {
    if (load === taskDetailLoad && dialog.open) {
      content.replaceChildren(element('div', 'error-banner', errorMessage(error, '无法读取任务详情，请稍后重试')));
    }
  }
}

${dashboardSettingsJs}

bindSettings();
$$('.nav-item').forEach((button) => button.addEventListener('click', () => selectView(button.dataset.view)));
$$('[data-open-guide]').forEach((button) => button.addEventListener('click', () => $('#guide-dialog').showModal()));
$$('[data-create-task]').forEach((button) => button.addEventListener('click', openCreateTask));
$('#create-task-form').addEventListener('submit', createTask);
$('#create-task-cancel').addEventListener('click', () => $('#create-task-dialog').close());
$('#create-task-dialog').addEventListener('cancel', (event) => {
  if ($('#create-task-confirm').disabled) event.preventDefault();
});
$$('[data-open-view]').forEach((trigger) => trigger.addEventListener('click', (event) => {
  event.preventDefault();
  const view = trigger.dataset.openView;
  if (view === 'tasks') {
    showTaskPhase('');
    return;
  }
  if (view === 'github') {
    state.gateFocus = null;
    renderGithub();
  }
  selectView(view);
}));
$('#refresh-button').addEventListener('click', refresh);
$('#project-filter').addEventListener('change', (event) => {
  state.project = event.target.value;
  state.gateFocus = null;
  savePreference('quotaflow.dashboard.project', state.project);
  renderAll();
  connectEventStream();
  void refresh();
});
$('#time-filter').addEventListener('change', (event) => {
  state.timeRange = event.target.value;
  state.gateFocus = null;
  savePreference('quotaflow.dashboard.time', state.timeRange);
  renderAll();
});
$('#task-lane-filter').addEventListener('change', (event) => {
  state.lane = event.target.value;
  savePreference('quotaflow.dashboard.lane', state.lane);
  renderAll();
});
$('#review-filter').addEventListener('change', (event) => {
  state.review = event.target.value;
  savePreference('quotaflow.dashboard.review', state.review);
  renderAll();
});
$('#gate-history-filter').addEventListener('change', renderGithub);
$('#gate-focus-clear').addEventListener('click', () => {
  state.gateFocus = null;
  renderGithub();
});
for (const stage of taskStages) {
  const option = element('option', null, stage.title);
  option.value = stage.id;
  $('#task-phase-filter').append(option);
}
$('#task-phase-filter').addEventListener('change', renderTasks);
$('#task-role-filter').addEventListener('change', renderTasks);
$('#task-search').addEventListener('input', renderTasks);
$('#task-status-filter').addEventListener('change', renderTasks);
$('#history-clear-button').addEventListener('click', openHistoryDialog);
$('#history-scope').addEventListener('change', loadHistoryPreview);
$('#history-confirm').addEventListener('click', executeHistoryClear);
$('#history-cancel').addEventListener('click', () => $('#history-dialog').close());
$('#history-dialog').addEventListener('close', () => {
  pendingHistory = null;
});
$('#history-dialog').addEventListener('cancel', (event) => {
  if ($('#history-scope').disabled) event.preventDefault();
});
$('#dialog-close').addEventListener('click', () => $('#task-dialog').close());
$('#task-dialog').addEventListener('close', () => clearTimeout(startAvailabilityTimer));
$('#dialog-refresh').addEventListener('click', () => openTask($('#task-dialog').dataset.taskId));
$('#task-dialog').addEventListener('click', (event) => {
  if (event.target === $('#task-dialog')) $('#task-dialog').close();
});
$('#action-dialog-cancel').addEventListener('click', () => {
  state.pendingAction = null;
  $('#action-dialog').close();
});
$('#action-dialog-confirm').addEventListener('click', executePendingAction);
$('#action-dialog').addEventListener('close', () => {
  if (!$('#action-dialog-confirm').disabled) state.pendingAction = null;
});
$('#github-action-cancel').addEventListener('click', () => {
  state.pendingGithubAction = null;
  $('#github-action-dialog').close();
});
$('#github-action-confirm').addEventListener('click', executeGithubAction);
$('#github-action-input').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    executeGithubAction();
  }
});
$('#github-action-dialog').addEventListener('close', () => {
  if (!$('#github-action-confirm').disabled) state.pendingGithubAction = null;
});
$('#github-action-dialog').addEventListener('cancel', (event) => {
  if ($('#github-action-confirm').disabled) event.preventDefault();
});
window.addEventListener('pagehide', () => state.eventSource?.close());

const initialView = location.hash.slice(1);
if (!timeRangeMs(state.timeRange)) state.timeRange = '';
if (!['approved', 'missing', 'changes_requested'].includes(state.review)) state.review = '';
$('#time-filter').value = state.timeRange;
$('#review-filter').value = state.review;
selectView(Object.hasOwn(viewCopy, initialView) ? initialView : 'overview');
refresh();
setInterval(() => {
  if (!document.hidden && !$('#task-dialog').open) refresh();
}, 60000);`;
