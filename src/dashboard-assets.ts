import { dashboardLabels } from './dashboard-labels';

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
      <a class="brand" href="#overview" aria-label="QuotaFlow 概览">
        <span class="brand-mark" aria-hidden="true"></span>
        <span>
          <strong>QuotaFlow</strong>
          <small>本地工作台</small>
        </span>
      </a>

      <p class="sidebar-section">工作区</p>
      <nav class="nav" aria-label="工作台导航">
        <button class="nav-item is-active" type="button" data-view="overview">
          <span>概览</span>
        </button>
        <button class="nav-item" type="button" data-view="tasks">
          <span>任务</span>
        </button>
        <button class="nav-item" type="button" data-view="github">
          <span>合并门禁</span>
        </button>
        <button class="nav-item" type="button" data-view="budgets">
          <span>预算</span>
        </button>
      </nav>

      <section class="sidebar-recents" aria-labelledby="recent-task-label">
        <p id="recent-task-label" class="sidebar-section">最近任务</p>
        <div id="sidebar-recents"></div>
      </section>

      <div class="sidebar-note">
        <span class="local-dot" aria-hidden="true"></span>
        <div>
          <strong>本地控制</strong>
          <small>任务和合并操作需确认</small>
        </div>
      </div>
    </aside>

    <main class="main">
      <header class="topbar">
        <div>
          <h1 id="view-title">概览</h1>
          <p id="view-subtitle" class="view-subtitle">任务、门禁和资源状态的统一视图</p>
        </div>
        <div class="live-block">
          <label class="project-filter">
            <span>项目</span>
            <select id="project-filter">
              <option value="">全部项目</option>
            </select>
          </label>
          <label class="project-filter">
            <span>时间</span>
            <select id="time-filter">
              <option value="">全部时间</option>
              <option value="1h">最近 1 小时</option>
              <option value="24h">最近 24 小时</option>
              <option value="7d">最近 7 天</option>
              <option value="30d">最近 30 天</option>
            </select>
          </label>
          <span class="live-pill" data-state="connecting"><span aria-hidden="true"></span><b id="live-label">正在连接</b></span>
          <button id="refresh-button" class="icon-button" type="button" aria-label="刷新数据" title="刷新数据">↻</button>
          <small id="last-updated">等待数据</small>
        </div>
      </header>

      <div id="error-banner" class="error-banner" hidden role="alert"></div>

      <section class="view is-visible" data-view-panel="overview" aria-labelledby="view-title">
        <div id="metrics" class="metrics" aria-label="关键指标"></div>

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
          </div>
          <div id="execution-map" class="execution-map"></div>
        </section>
      </section>

      <section class="view" data-view-panel="tasks" aria-labelledby="view-title">
        <section class="panel">
          <div class="panel-heading panel-heading-wrap">
            <div>
              <h2>任务队列</h2>
            </div>
            <div class="task-tools">
              <label class="search-field">
                <span class="sr-only">搜索任务</span>
                <input id="task-search" type="search" placeholder="搜索标题、编号或仓库">
              </label>
              <label class="select-field">
                <span class="sr-only">状态筛选</span>
                <select id="task-status-filter">
                  <option value="">全部状态</option>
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
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>任务</th>
                  <th>状态</th>
                  <th>优先级</th>
                  <th>模式</th>
                  <th>更新时间</th>
                  <th></th>
                </tr>
              </thead>
              <tbody id="task-table-body"></tbody>
            </table>
          </div>
          <div id="task-empty" class="empty-state" hidden>没有匹配的任务</div>
        </section>
      </section>

      <section class="view" data-view-panel="github" aria-labelledby="view-title">
        <div id="github-metrics" class="metrics metrics-compact" aria-label="合并门禁指标"></div>
        <div class="overview-grid">
          <section class="panel panel-wide">
            <div class="panel-heading panel-heading-wrap">
              <div>
                <h2>最近门禁</h2>
              </div>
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
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>合并请求</th>
                    <th>当前提交</th>
                    <th>状态</th>
                    <th>原因</th>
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
    </main>
  </div>

  <dialog id="task-dialog" class="task-dialog" aria-labelledby="dialog-title">
    <div class="dialog-shell">
      <header class="dialog-header">
        <div>
          <h2 id="dialog-title">任务详情</h2>
          <p id="dialog-meta" class="view-subtitle"></p>
        </div>
        <button id="dialog-close" class="icon-button" type="button" aria-label="关闭详情">×</button>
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
  --bg: #090d10;
  --bg-raised: #0e1418;
  --panel: rgba(16, 23, 28, 0.88);
  --panel-strong: #121b20;
  --line: #243139;
  --line-soft: rgba(123, 153, 165, 0.14);
  --text: #eef5f1;
  --muted: #8ea1a5;
  --faint: #5e7075;
  --mint: #8eb7ff;
  --mint-dim: rgba(142, 183, 255, 0.11);
  --amber: #f0b86b;
  --red: #ef7f78;
  --blue: #84b9ff;
  --shadow: 0 24px 70px rgba(0, 0, 0, 0.38);
  --mono: "IBM Plex Mono", "SFMono-Regular", Consolas, monospace;
  --sans: "Avenir Next", "Helvetica Neue", ui-sans-serif, sans-serif;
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
button, input, select { font: inherit; }
button { color: inherit; }
button, a, select { -webkit-tap-highlight-color: transparent; }
button:focus-visible, a:focus-visible, input:focus-visible, select:focus-visible {
  outline: 2px solid var(--mint);
  outline-offset: 3px;
}
.sr-only {
  position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
  overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0;
}
.shell { display: grid; grid-template-columns: 224px minmax(0, 1fr); min-height: 100vh; }
.sidebar {
  position: sticky; top: 0; height: 100vh; padding: 18px 12px;
  display: flex; flex-direction: column; gap: 20px;
  border-right: 1px solid var(--line-soft);
  background: rgba(7, 11, 13, 0.82);
  backdrop-filter: blur(16px);
}
.brand {
  display: flex; align-items: center; gap: 10px; color: var(--text);
  text-decoration: none; padding: 0 8px 8px;
}
.brand-mark {
  width: 10px; height: 10px; background: var(--mint);
  box-shadow: 0 0 18px rgba(142, 183, 255, 0.48);
}
.brand strong { display: block; font-size: 14px; letter-spacing: -0.02em; }
.brand small { display: block; color: var(--muted); font: 10px/1.3 var(--mono); text-transform: uppercase; letter-spacing: 0.13em; }
.sidebar-section {
  margin: 0; padding: 0 10px 6px; color: var(--faint);
  font: 9px/1 var(--mono); text-transform: uppercase; letter-spacing: 0.12em;
}
.nav { display: grid; gap: 6px; }
.nav-item {
  display: block;
  width: 100%; border: 1px solid transparent; background: transparent;
  color: var(--muted); text-align: left; padding: 9px 11px; cursor: pointer;
  font-size: 12px;
}
.nav-item:hover { color: var(--text); background: rgba(255,255,255,0.025); }
.nav-item.is-active { color: var(--text); border-color: var(--line); background: var(--panel); }
.sidebar-recents { min-height: 0; overflow: auto; }
.sidebar-recent {
  display: block; width: 100%; border: 0; background: transparent; color: var(--muted);
  padding: 8px 10px; text-align: left; cursor: pointer;
}
.sidebar-recent:hover { color: var(--text); background: rgba(255,255,255,0.025); }
.sidebar-recent span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; }
.sidebar-recent small { display: block; margin-top: 4px; color: var(--faint); font: 9px/1 var(--mono); }
.sidebar-note { margin-top: auto; display: flex; gap: 10px; align-items: flex-start; padding: 14px 10px; border-top: 1px solid var(--line); }
.sidebar-note strong, .sidebar-note small { display: block; }
.sidebar-note strong { font-size: 12px; }
.sidebar-note small { margin-top: 3px; color: var(--muted); font-size: 10px; }
.local-dot { width: 7px; height: 7px; margin-top: 5px; border-radius: 50%; background: var(--mint); box-shadow: 0 0 12px var(--mint); }
.main { min-width: 0; padding: 22px clamp(20px, 3vw, 40px) 48px; }
.topbar {
  display: flex; justify-content: space-between; align-items: flex-end; gap: 26px;
  margin-bottom: 18px; padding-bottom: 15px; border-bottom: 1px solid var(--line-soft);
}
h1, h2, h3, p { margin-top: 0; }
h1 { margin-bottom: 5px; font-size: 27px; line-height: 1; letter-spacing: -0.04em; font-weight: 600; }
h2 { margin-bottom: 0; font-size: 15px; letter-spacing: -0.02em; font-weight: 600; }
h3 { margin-bottom: 5px; font-size: 14px; }
.view-subtitle { margin-bottom: 0; color: var(--muted); font-size: 13px; }
.live-block { display: flex; align-items: center; gap: 10px; }
.live-block small { color: var(--muted); font: 10px/1 var(--mono); white-space: nowrap; }
.project-filter { display: flex; align-items: center; gap: 7px; color: var(--faint); font: 9px/1 var(--mono); }
.project-filter select {
  max-width: 210px; height: 32px; border: 1px solid var(--line); background: var(--bg-raised);
  color: var(--text); padding: 0 28px 0 9px; font: 10px/1 var(--mono);
}
.live-pill {
  display: inline-flex; align-items: center; gap: 7px; padding: 7px 10px;
  border: 1px solid rgba(119,224,181,0.28); color: var(--mint); background: var(--mint-dim);
  font: 10px/1 var(--mono); white-space: nowrap;
}
.live-pill span { width: 6px; height: 6px; border-radius: 50%; background: var(--mint); box-shadow: 0 0 10px var(--mint); }
.live-pill b { font-weight: 500; }
.live-pill[data-state="connecting"] { color: var(--amber); border-color: rgba(240,184,107,0.3); background: rgba(240,184,107,0.08); }
.live-pill[data-state="offline"] { color: var(--red); border-color: rgba(239,127,120,0.3); background: rgba(239,127,120,0.08); }
.live-pill[data-state="offline"] span { background: var(--red); box-shadow: 0 0 10px var(--red); }
.icon-button {
  display: grid; place-items: center; width: 34px; height: 34px;
  border: 1px solid var(--line); background: var(--bg-raised); cursor: pointer;
  color: var(--muted); font: 18px/1 var(--mono);
}
.icon-button:hover { color: var(--text); border-color: var(--muted); }
.error-banner { margin-bottom: 18px; padding: 12px 14px; border: 1px solid rgba(239,127,120,0.4); color: #ffd2cf; background: rgba(239,127,120,0.09); font-size: 13px; }
.view { display: none; animation: reveal 220ms ease-out; }
.view.is-visible { display: block; }
@keyframes reveal { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
.metrics { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; margin-bottom: 18px; }
.metrics-compact { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.metric-card {
  position: relative; min-height: 88px; padding: 13px 14px; overflow: hidden;
  border: 1px solid var(--line); background: var(--panel);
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
.panel { border: 1px solid var(--line); background: var(--panel); box-shadow: var(--shadow); }
.panel-heading { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 13px 15px; border-bottom: 1px solid var(--line-soft); }
.panel-heading-wrap { align-items: flex-end; }
.text-button { border: 0; background: transparent; color: var(--mint); cursor: pointer; font: 11px/1 var(--mono); }
.text-button:hover { text-decoration: underline; text-underline-offset: 4px; }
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
.dialog-content { overflow: auto; padding: 22px; }
.detail-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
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
.action-bar { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 14px; }
.primary-button, .secondary-button, .danger-button {
  min-height: 34px; padding: 0 13px; border: 1px solid var(--line);
  background: var(--bg-raised); color: var(--text); cursor: pointer; font-size: 11px;
}
.primary-button { border-color: rgba(142,183,255,0.45); background: var(--mint-dim); color: var(--mint); }
.secondary-button:hover { border-color: var(--muted); }
.danger-button { border-color: rgba(239,127,120,0.45); color: var(--red); background: rgba(239,127,120,0.07); }
.primary-button:disabled, .secondary-button:disabled, .danger-button:disabled { opacity: 0.45; cursor: wait; }
.action-dialog {
  width: min(430px, calc(100vw - 32px)); padding: 0; color: var(--text);
  border: 1px solid var(--line); background: #0c1216; box-shadow: var(--shadow);
}
.action-dialog::backdrop { background: rgba(2,5,7,0.76); backdrop-filter: blur(4px); }
.action-dialog-shell { padding: 22px; }
.action-dialog-shell h2 { margin-bottom: 10px; }
.action-dialog-shell p { color: var(--muted); font-size: 12px; line-height: 1.6; }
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
  .overview-grid { grid-template-columns: 1fr; }
}
@media (max-width: 760px) {
  .shell { grid-template-columns: 1fr; }
  .sidebar { position: static; height: auto; padding: 16px; gap: 16px; border-right: 0; border-bottom: 1px solid var(--line); }
  .nav { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .nav-item { text-align: center; padding: 9px 4px; font-size: 10px; }
  .sidebar-section, .sidebar-recents, .sidebar-note { display: none; }
  .main { padding: 24px 14px 40px; }
  .topbar { align-items: flex-start; flex-direction: column; }
  .live-block { width: 100%; flex-wrap: wrap; }
  .project-filter { width: 100%; }
  .project-filter select { max-width: none; flex: 1; }
  .metrics, .metrics-compact { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .panel-heading-wrap { align-items: stretch; flex-direction: column; }
  .task-tools { flex-direction: column; }
  .search-field input { width: 100%; }
  .detail-grid { grid-template-columns: 1fr; }
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: 0.01ms !important; scroll-behavior: auto !important; }
}`;

export const dashboardJs = `const labels = ${JSON.stringify(dashboardLabels)};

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
};

const viewCopy = {
  overview: ['概览', '任务、门禁和资源状态的统一视图'],
  tasks: ['任务', '查看队列、状态、优先级和运行模式'],
  github: ['合并门禁', '查看当前提交的检查、审查和复跑记录'],
  budgets: ['预算', '查看预算窗口、执行通道和账户资源策略'],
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

function visibleGates() {
  return (state.github.gates || []).filter((gate) =>
    matchesProject(gate.repository) && matchesTime(gate.updatedAt) && matchesReview(gate));
}

function visibleReruns() {
  return (state.github.reruns || []).filter((rerun) =>
    matchesProject(rerun.repository) && matchesTime(rerun.updatedAt));
}

function countByStatus(tasks) {
  return tasks.reduce((counts, task) => {
    counts[task.status] = (counts[task.status] || 0) + 1;
    return counts;
  }, {});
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

function showGithubActionConfirmation(gate, action) {
  const target = githubConfirmTarget(gate);
  state.pendingGithubAction = {
    gate,
    action,
    target,
    requestId: requestId(),
  };
  const approve = action === 'approve';
  $('#github-action-title').textContent = approve ? '提交机器人批准' : '合并请求确认';
  $('#github-action-message').textContent = approve
    ? '仓库应用将正式批准当前提交。提交前会重新核对合并请求、当前提交和审查状态。'
    : '将为当前提交创建合并提交。合并前会复核自动检查、审查结果和可合并状态。当前提交变化或未通过门禁时会停止。';
  $('#github-action-target').textContent = target;
  $('#github-action-input').value = '';
  $('#github-action-input').placeholder = target;
  $('#github-action-error').hidden = true;
  $('#github-action-error').textContent = '';
  $('#github-action-confirm').textContent = approve ? '确认批准' : '确认合并';
  $('#github-action-confirm').className = approve ? 'primary-button' : 'danger-button';
  $('#github-action-confirm').disabled = false;
  $('#github-action-cancel').disabled = false;
  $('#github-action-dialog').showModal();
  $('#github-action-input').focus();
}

async function executeGithubAction() {
  const pending = state.pendingGithubAction;
  const session = state.session;
  const input = $('#github-action-input');
  const errorBox = $('#github-action-error');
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
  const confirm = $('#github-action-confirm');
  const cancel = $('#github-action-cancel');
  confirm.disabled = true;
  cancel.disabled = true;
  errorBox.hidden = true;
  try {
    const response = await fetch('/api/github/actions', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'content-type': 'application/json',
        'x-quotaflow-csrf': session.csrfToken,
      },
      body: JSON.stringify({
        action: pending.action,
        repository: pending.gate.repository,
        pullNumber: pending.gate.pullNumber,
        expectedHeadSha: pending.gate.headSha,
        confirmTarget: pending.target,
        requestId: pending.requestId,
      }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw requestError(body, response.status);
    if (body?.outcome?.status === 'failed') {
      throw new DashboardRequestError('该请求此前执行失败，请先核对仓库状态');
    }
    $('#github-action-dialog').close();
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

async function refresh() {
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
    setError(errorMessage(error, '无法读取工作台数据，请刷新后重试'));
  } finally {
    button.disabled = false;
  }
}

function populateProjectFilter() {
  const select = $('#project-filter');
  const projects = new Set([
    ...(state.config?.repositories || []).map((repository) => repository.repository),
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
  let changed = false;
  for (const event of events) {
    if (!Number.isSafeInteger(event.id) || event.id <= state.lastEventId) continue;
    state.lastEventId = event.id;
    if (event.task && matchesProject(event.task.repository)) {
      byTask.set(event.task.id, event.task);
      changed = true;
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
    .sort((left, right) => right.createdAt - left.createdAt)
    .slice(0, 40);
  renderOverview();
  renderTasks();
  $('#last-updated').textContent = '实时更新 ' + formatDate(Date.now());
  setLiveState('live');
}

function selectView(view) {
  if (!viewCopy[view]) return;
  state.view = view;
  $$('.nav-item').forEach((button) => button.classList.toggle('is-active', button.dataset.view === view));
  $$('.view').forEach((panel) => panel.classList.toggle('is-visible', panel.dataset.viewPanel === view));
  $('#view-title').textContent = viewCopy[view][0];
  $('#view-subtitle').textContent = viewCopy[view][1];
  history.replaceState(null, '', '#' + view);
}

function renderAll() {
  populateProjectFilter();
  populateLaneFilter();
  renderOverview();
  renderTasks();
  renderGithub();
  renderBudgets();
}

function metricCard(label, value, detail, tone) {
  const card = element('article', 'metric-card');
  if (tone) card.dataset.tone = tone;
  card.append(element('span', 'metric-label', label));
  card.append(element('strong', 'metric-value', value));
  card.append(element('span', 'metric-detail', detail));
  return card;
}

function renderOverview() {
  if (!state.overview) return;
  const tasks = visibleTasks().slice().sort((left, right) => right.updatedAt - left.updatedAt);
  const counts = countByStatus(tasks);
  const gates = visibleGates();
  const reruns = visibleReruns();
  const metrics = $('#metrics');
  metrics.replaceChildren(
    metricCard('运行中', counts.running || 0, (counts.cancelling || 0) + ' 项正在取消', 'mint'),
    metricCard('等待中', (counts.waiting_quota || 0) + (counts.waiting_dependency || 0) + (counts.waiting_human || 0), '等待额度、依赖或人工处理', 'amber'),
    metricCard('已完成', counts.completed || 0, '共 ' + tasks.length + ' 项任务', 'blue'),
    metricCard('受阻或失败', (counts.blocked || 0) + (counts.failed || 0), (counts.blocked || 0) + ' 项受阻 · ' + (counts.failed || 0) + ' 项失败', 'red'),
    metricCard('合并受阻', gates.filter((gate) => gate.evaluation?.status === 'blocked').length, reruns.length + ' 条复跑记录', 'mint'),
  );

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

function populateStatusFilter() {
  const select = $('#task-status-filter');
  const current = select.value;
  select.replaceChildren();
  const all = element('option', null, '全部状态');
  all.value = '';
  select.append(all);
  [...new Set(visibleTasks().map((task) => task.status))].sort().forEach((status) => {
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

function filteredTasks() {
  const search = $('#task-search').value.trim().toLowerCase();
  const status = $('#task-status-filter').value;
  return visibleTasks().filter((task) => {
    if (status && task.status !== status) return false;
    if (!search) return true;
    return [task.id, task.title, task.repository, task.repoPath].some((value) => String(value).toLowerCase().includes(search));
  });
}

function renderTasks() {
  populateStatusFilter();
  const items = filteredTasks();
  const body = $('#task-table-body');
  body.replaceChildren();
  items.forEach((task) => {
    const row = element('tr');
    row.addEventListener('click', () => openTask(task.id));
    const taskCell = element('td');
    taskCell.append(element('span', 'cell-main', task.title));
    taskCell.append(element('span', 'cell-sub', task.repository + ' · ' + task.id));
    const statusCell = element('td');
    statusCell.append(statusNode(task.status));
    const priorityCell = element('td', 'priority', task.priority);
    const modeCell = element('td', 'mono', labelFor(labels.accessMode, task.accessMode, '未知模式'));
    const updatedCell = element('td', 'mono', formatRelative(task.updatedAt));
    const actionCell = element('td');
    const inspect = element('button', 'text-button', '查看详情 →');
    inspect.type = 'button';
    inspect.addEventListener('click', (event) => {
      event.stopPropagation();
      openTask(task.id);
    });
    actionCell.append(inspect);
    row.append(taskCell, statusCell, priorityCell, modeCell, updatedCell, actionCell);
    body.append(row);
  });
  $('#task-empty').hidden = items.length > 0;
}

function renderGithub() {
  const gates = visibleGates();
  const reruns = visibleReruns();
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
    const writesEnabled = state.session?.githubRepositories?.includes(gate.repository);
    const gateStatus = gate.evaluation?.status;
    const reasons = (gate.evaluation?.reasons || [])
      .map((reason) => labelFor(labels.gateReason, reason.code, '其他门禁原因'));
    row.append(
      element('td', 'mono', '#' + gate.pullNumber),
      element('td', 'mono', shortSha(gate.headSha)),
      element('td', null, ''),
      element('td', null, [...new Set(reasons)].join('、') || (gateStatus === 'ready_for_human_merge' ? '全部检查通过' : '—')),
      element('td', 'mono', formatRelative(gate.updatedAt)),
      actions,
    );
    row.children[2].append(statusNode(gateStatus, labelFor(labels.gateStatus, gateStatus)));
    if (
      reviewStatus(gate) === 'missing'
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
  $('#gate-empty').hidden = gates.length > 0;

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

async function openTask(taskId) {
  const dialog = $('#task-dialog');
  const content = $('#dialog-content');
  $('#dialog-title').textContent = '载入任务…';
  $('#dialog-meta').textContent = taskId;
  content.replaceChildren(element('div', 'empty-state', '正在读取任务状态'));
  dialog.showModal();
  try {
    const detail = await api('/api/tasks/' + encodeURIComponent(taskId));
    $('#dialog-title').textContent = detail.task.title;
    $('#dialog-meta').textContent = detail.task.id + ' · ' + detail.task.repoPath;
    content.replaceChildren();
    const grid = element('div', 'detail-grid');

    const facts = element('div');
    keyValue(facts, '状态', labelFor(labels.taskStatus, detail.task.status));
    keyValue(facts, '优先级', detail.task.priority);
    keyValue(facts, '访问模式', labelFor(labels.accessMode, detail.task.accessMode, '未知模式'));
    keyValue(facts, '检查点', shortSha(detail.task.checkpoint));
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

    const actions = element('div', 'action-bar');
    if (!['completed', 'cancelled'].includes(detail.task.status)) {
      const cancel = element('button', 'danger-button', '取消任务');
      cancel.type = 'button';
      cancel.addEventListener('click', () => showActionConfirmation(detail.task, 'cancel'));
      actions.append(cancel);
    }
    if (['failed', 'blocked', 'waiting_quota', 'waiting_dependency', 'waiting_human'].includes(detail.task.status)) {
      const retry = element('button', 'primary-button', '重新入队');
      retry.type = 'button';
      retry.addEventListener('click', () => showActionConfirmation(detail.task, 'retry'));
      actions.append(retry);
    }
    if (
      ['queued', 'waiting_quota'].includes(detail.task.status)
      && state.session?.actions?.includes('start')
    ) {
      const start = element('button', 'primary-button', '启动执行');
      start.type = 'button';
      start.addEventListener('click', () => showActionConfirmation(detail.task, 'start'));
      actions.append(start);
    }
    const prompt = element('div', 'prompt-box', detail.task.prompt);
    if (actions.children.length) grid.append(detailBlock('任务操作', actions));
    content.append(grid, detailBlock('任务提示词', prompt));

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
    content.replaceChildren(element('div', 'error-banner', errorMessage(error, '无法读取任务详情，请稍后重试')));
  }
}

$$('.nav-item').forEach((button) => button.addEventListener('click', () => selectView(button.dataset.view)));
$$('[data-open-view]').forEach((button) => button.addEventListener('click', () => selectView(button.dataset.openView)));
$('#refresh-button').addEventListener('click', refresh);
$('#project-filter').addEventListener('change', (event) => {
  state.project = event.target.value;
  savePreference('quotaflow.dashboard.project', state.project);
  renderAll();
  connectEventStream();
});
$('#time-filter').addEventListener('change', (event) => {
  state.timeRange = event.target.value;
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
$('#task-search').addEventListener('input', renderTasks);
$('#task-status-filter').addEventListener('change', renderTasks);
$('#dialog-close').addEventListener('click', () => $('#task-dialog').close());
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
window.addEventListener('beforeunload', () => state.eventSource?.close());

const initialView = location.hash.slice(1);
if (!timeRangeMs(state.timeRange)) state.timeRange = '';
if (!['approved', 'missing', 'changes_requested'].includes(state.review)) state.review = '';
$('#time-filter').value = state.timeRange;
$('#review-filter').value = state.review;
selectView(viewCopy[initialView] ? initialView : 'overview');
refresh();
setInterval(() => {
  if (!document.hidden && !$('#task-dialog').open) refresh();
}, 60000);`;
