import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { QuotaFlowConfig } from './domain';
import { GitHubApiError, type GitHubPullDetails } from './github-api';
import { hashGitHubPayload } from './github';
import { dashboardRequestIdPattern } from './dashboard-worker-logs';
import type { TaskStore } from './store';
import { fetchGitHubCommits, worktreeGit } from './worktree';

export type ReadGitHubPull = (repository: string, number: number) => Promise<GitHubPullDetails>;

export class DashboardPrTaskError extends Error {
  constructor(readonly code: string, readonly status: number) {
    super(code);
  }
}

function pullTarget(value: unknown): { repository: string; pullNumber: number } {
  if (typeof value === 'string' && value.length <= 2048) {
    const url = URL.parse(value.trim());
    if (url?.origin === 'https://github.com' && !url.username && !url.password) {
      const match = /^\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)\/pull\/([1-9]\d*)(?:\/|$)/.exec(url.pathname);
      const pullNumber = Number(match?.[2]);
      if (match && Number.isSafeInteger(pullNumber)) return { repository: match[1]!.toLowerCase(), pullNumber };
    }
  }
  throw new DashboardPrTaskError('invalid_pull_url', 400);
}

export function createDashboardPrTasks(store: TaskStore, config: QuotaFlowConfig, readPull: ReadGitHubPull) {
  function target(url: unknown) {
    const { repository, pullNumber } = pullTarget(url);
    const project = config.githubProjects?.find((candidate) => candidate.repository.toLowerCase() === repository);
    if (!project) throw new DashboardPrTaskError('task_repository_not_configured', 403);
    return { repository, pullNumber, project };
  }

  async function preview({ repository, pullNumber, project }: ReturnType<typeof target>) {
    let pull: GitHubPullDetails;
    try {
      pull = await readPull(repository, pullNumber);
    } catch (error) {
      if (error instanceof GitHubApiError) {
        if (error.status === 404) throw new DashboardPrTaskError('github_pull_not_found', 404);
        if (error.status === 401 || error.status === 403) throw new DashboardPrTaskError('github_permission_denied', 403);
      }
      throw new DashboardPrTaskError('github_api_unavailable', 502);
    }
    const writeBlock = !project.allowForks && pull.headRepository !== repository
      ? (pull.headRepository ? 'fork_not_allowed' : 'head_repository_missing') : null;
    return { ...pull, repository, pullNumber, writeBlock, url: `https://github.com/${repository}/pull/${pullNumber}` };
  }

  return {
    preview: (url: unknown) => preview(target(url)),
    async create(input: Record<string, unknown>) {
      const selection = target(input.url);
      const { repository, pullNumber, project } = selection;
      const { requestId, accessMode, headSha, baseSha } = input;
      if (typeof requestId !== 'string' || !dashboardRequestIdPattern.test(requestId)) {
        throw new DashboardPrTaskError('invalid_request_id', 400);
      }
      if (accessMode !== 'read_only' && accessMode !== 'write') throw new DashboardPrTaskError('invalid_access_mode', 400);
      if (typeof headSha !== 'string' || !/^[0-9a-f]{40}$/.test(headSha)
        || typeof baseSha !== 'string' || !/^[0-9a-f]{40}$/.test(baseSha)) {
        throw new DashboardPrTaskError('confirmation_rejected', 403);
      }
      const instructions = typeof input.instructions === 'string' ? input.instructions.trim() : '';
      if (instructions.length > 2800 || instructions.includes('\x00') || (accessMode === 'write' && !instructions)) {
        throw new DashboardPrTaskError('invalid_pr_task_instructions', 400);
      }

      const id = 'qf-pr-' + hashGitHubPayload([requestId, repository, pullNumber, headSha, baseSha, accessMode, instructions]).slice(0, 32);
      const existing = store.findTask(id);
      if (existing) return { task: existing, created: false };
      const pull = await preview(selection);
      if (pull.headSha !== headSha || pull.baseSha !== baseSha) throw new DashboardPrTaskError('github_pull_changed', 409);
      if (accessMode === 'write' && pull.writeBlock) throw new DashboardPrTaskError(pull.writeBlock, 403);
      try {
        await fetchGitHubCommits(project.repoPath, project.remote ?? 'origin', [headSha, baseSha]);
        for (const sha of new Set([headSha, baseSha])) {
          worktreeGit(project.repoPath, ['update-ref', `refs/quotaflow/pulls/${pullNumber}/${sha}`, sha]);
        }
      } catch {
        throw new DashboardPrTaskError('github_pull_commits_unavailable', 502);
      }

      const workspacePath = join(config.worktreeRoot, id);
      if (existsSync(workspacePath) && !store.findTask(id)) throw new DashboardPrTaskError('github_pr_task_workspace_exists', 409);
      const reviewing = accessMode === 'read_only';
      const title = `PR #${pullNumber} · ${reviewing ? '代码审查' : '代码修改'} · ${pull.title.replace(/\s+/g, ' ')}`.slice(0, 160);
      const prompt = [
        `合并请求 ${pull.url}`,
        `源提交 ${headSha}`,
        `目标提交 ${baseSha}`,
        '工作树以源提交为起点。使用以下命令查看此 PR 的完整改动。',
        `git diff --no-ext-diff --no-textconv ${baseSha}...${headSha} --`,
        reviewing
          ? '保持工作树只读。检查改动、相关调用方及测试覆盖，按严重程度给出有文件和行号的具体发现。如果没有阻塞问题，请明确说明。'
          : '按任务要求在独立工作树修改代码，运行相关测试，并总结改动和验证结果。',
        ...(instructions ? ['', '任务要求', instructions] : []),
        '',
        '仅在工作台汇报结果。推送、评论、批准和合并由操作人在工作台单独确认。',
      ].join('\n');
      return store.createTaskOnce({
        id, title, prompt, repoPath: project.repoPath, workspacePath, accessMode, initialCheckpoint: headSha,
        eventDetail: { source: 'github_pr', repository, pullNumber, headSha, baseSha, requestId, actor: 'local-dashboard' },
      });
    },
  };
}
