import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { promisify } from 'node:util';
import type { GitHubProjectConfig, QuotaFlowConfig, Task } from './domain';
import type { TaskStore } from './store';
import { commitExists, worktreeGit } from './worktree';

const run = promisify(execFile);
const commitSha = /^[0-9a-f]{40}$/i;
const apiRoot = 'https://api.github.com';

export class DashboardPublishError extends Error {
  constructor(readonly code: string, readonly status = 409) {
    super(code);
  }
}

export interface DashboardPublication {
  repository: string;
  branch: string;
  base: string;
  head: string;
  account: string;
  pullNumber: number | null;
  target: string;
}

export interface DashboardPublisher {
  preview(task: Task): Promise<DashboardPublication>;
  publish(task: Task, confirmation: unknown, requestId: string): Promise<DashboardPublication>;
}

interface PullResponse {
  number?: number;
  state?: string;
  head?: { ref?: string; sha?: string; repo?: { full_name?: string } };
  base?: { ref?: string };
}

interface Push {
  project: GitHubProjectConfig;
  branch: string;
  head: string;
  previous: string | null;
}

function commandEnvironment(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (key.startsWith('GIT_') || ['GH_TOKEN', 'GITHUB_TOKEN', 'GH_ENTERPRISE_TOKEN', 'GITHUB_ENTERPRISE_TOKEN'].includes(key)) {
      delete env[key];
    }
  }
  return { ...env, GIT_TERMINAL_PROMPT: '0', GH_PROMPT_DISABLED: '1' };
}

export function localGitHubCli(): string | null {
  return Bun.which('gh') ?? (process.platform === 'darwin'
    ? Bun.which('gh', { PATH: '/opt/homebrew/bin:/usr/local/bin' })
    : null);
}

export async function localGitHubToken(gh: string): Promise<string | undefined> {
  try {
    const { stdout } = await run(gh, ['auth', 'token', '--hostname', 'github.com'], {
      env: commandEnvironment(), timeout: 10_000, maxBuffer: 4096, windowsHide: true,
    });
    if (stdout.trim()) return stdout.trim();
  } catch {
    // Treat missing authentication and an unavailable credential store alike.
  }
  return undefined;
}

async function pushCheckpoint({ project, branch, head, previous }: Push, gh?: string): Promise<void> {
  const url = `https://github.com/${project.repository}.git`;
  const ref = `refs/heads/${branch}`;
  const env = {
    ...commandEnvironment(),
    ...(gh ? { PATH: [dirname(gh), process.env.PATH ?? ''].join(delimiter) } : {}),
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: process.platform === 'win32' ? 'NUL' : '/dev/null',
  };
  const options = { env, timeout: 45_000, maxBuffer: 65_536, windowsHide: true };
  const directory = await mkdtemp(join(tmpdir(), 'quotaflow-publish-'));
  try {
    const objects = worktreeGit(project.repoPath, ['rev-parse', '--path-format=absolute', '--git-path', 'objects']);
    if (!objects || /[\r\n]/.test(objects)) throw new DashboardPublishError('publisher_checkpoint_required');
    await run('git', ['init', '--bare', '--quiet', '--template=', directory], options);
    await writeFile(join(directory, 'objects', 'info', 'alternates'), objects + '\n');
    await run('git', [
      '-C', directory, '-c', 'credential.helper=!gh auth git-credential', '-c', 'http.followRedirects=false',
      'push', '--porcelain', `--force-with-lease=${ref}:${previous ?? ''}`, url, `${head}:${ref}`,
    ], options);
  } catch (error) {
    if (error instanceof DashboardPublishError) throw error;
    throw new DashboardPublishError('publisher_push_failed');
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

interface PublisherOptions {
  store: TaskStore;
  config: QuotaFlowConfig;
  token: () => Promise<string>;
  fetcher?: typeof fetch;
  push?: (input: Push) => Promise<void>;
}

export function createDashboardPublisher({
  store,
  config,
  token,
  fetcher = fetch,
  push = pushCheckpoint,
}: PublisherOptions): DashboardPublisher {
  async function prepare(task: Task) {
    const source = store.events(task.id).find((event) => event.kind === 'task_created')?.detail;
    const repository = typeof source?.repository === 'string' && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(source.repository)
      ? source.repository.toLowerCase()
      : null;
    const projects = (config.githubProjects ?? []).filter((entry) =>
      entry.repoPath === task.repoPath && (!repository || entry.repository.toLowerCase() === repository));
    if (projects.length !== 1) throw new DashboardPublishError('repository_not_configured', 403);
    const project = projects[0]!;
    const head = task.checkpoint?.toLowerCase();
    if (
      task.status !== 'completed' || task.accessMode !== 'write' || !head || !commitSha.test(head)
      || !commitExists(project.repoPath, head)
      || store.activeAttempts().some((attempt) => attempt.taskId === task.id)
    ) {
      throw new DashboardPublishError('publisher_checkpoint_required');
    }
    const credential = await token();
    const root = `/repos/${project.repository}`;
    async function api<T>(path: string, body?: Record<string, unknown>, allowMissing = false): Promise<T | null> {
      const response = await fetcher(apiRoot + path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: {
          accept: 'application/vnd.github+json',
          authorization: `Bearer ${credential}`,
          'content-type': 'application/json',
          'x-github-api-version': '2022-11-28',
        },
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      if (allowMissing && response.status === 404) return null;
      if (response.status === 401 || response.status === 403) throw new DashboardPublishError('publisher_auth_required', 403);
      if (!response.ok) throw new DashboardPublishError('publisher_github_rejected');
      return await response.json() as T;
    }
    const actor = await api<{ type?: string; login?: string }>('/user');
    if (actor?.type !== 'User' || !actor.login) throw new DashboardPublishError('publisher_auth_required', 403);
    const related = (source?.source === 'github_action_plan' || source?.source === 'github_pr') && typeof source.pullNumber === 'number'
      ? source.pullNumber
      : null;
    let branch: string | undefined;
    let base: string | undefined;
    let previous: string | null = null;
    if (related !== null) {
      const pull = await api<PullResponse>(`${root}/pulls/${related}`);
      if (pull?.state !== 'open') throw new DashboardPublishError('pull_not_open');
      if (pull.head?.repo?.full_name?.toLowerCase() !== project.repository.toLowerCase()) {
        throw new DashboardPublishError('fork_not_allowed', 403);
      }
      branch = pull.head?.ref;
      base = pull.base?.ref;
      previous = pull.head?.sha?.toLowerCase() ?? null;
      if (!previous || !commitSha.test(previous) || (previous !== source?.headSha && previous !== head)) {
        throw new DashboardPublishError('head_sha_changed');
      }
      try {
        worktreeGit(project.repoPath, ['--no-replace-objects', 'merge-base', '--is-ancestor', previous, head]);
      } catch {
        throw new DashboardPublishError('publisher_not_fast_forward');
      }
    } else {
      branch = project.branchPrefixes[0] + task.id;
      base = (await api<{ default_branch?: string }>(root))?.default_branch;
    }
    if (!branch || !base || branch === base || !project.branchPrefixes.some((prefix) => branch!.startsWith(prefix))) {
      throw new DashboardPublishError('branch_not_allowed', 403);
    }
    try {
      worktreeGit(project.repoPath, ['check-ref-format', `refs/heads/${branch}`]);
    } catch {
      throw new DashboardPublishError('branch_not_allowed', 403);
    }
    if (related === null) {
      const ref = await api<{ object?: { sha?: string } }>(
        `${root}/git/ref/heads/${branch.split('/').map(encodeURIComponent).join('/')}`, undefined, true,
      );
      if (ref && ref.object?.sha?.toLowerCase() !== head) throw new DashboardPublishError('publisher_branch_exists');
      previous = ref ? head : null;
    }
    const preview: DashboardPublication = {
      repository: project.repository, branch, base, head, account: actor.login,
      pullNumber: related, target: `${project.repository}:${branch}@${head}`,
    };
    return { project, preview, previous, api, root };
  }

  return {
    async preview(task) {
      return (await prepare(task)).preview;
    },
    async publish(task, confirmation, requestId) {
      const { project, preview, previous, api, root } = await prepare(task);
      const expected = confirmation as Partial<DashboardPublication> | null;
      if (expected?.target !== preview.target || expected?.account !== preview.account || expected?.base !== preview.base
        || expected?.pullNumber !== preview.pullNumber) {
        throw new DashboardPublishError('confirmation_rejected', 403);
      }
      const { branch, head, base } = preview;
      const current = store.findTask(task.id);
      if (current?.checkpoint?.toLowerCase() !== head || current.status !== 'completed') {
        throw new DashboardPublishError('publisher_checkpoint_required');
      }
      const pullPath = `${root}/pulls`;
      const owner = project.repository.split('/')[0];
      const query = new URLSearchParams({ state: 'all', head: `${owner}:${branch}`, base });
      const findExisting = async () => (await api<PullResponse[]>(`${pullPath}?${query}`))?.[0];
      let pull = preview.pullNumber === null ? await findExisting() : null;
      if (pull && pull.state !== 'open') throw new DashboardPublishError('pull_not_open');

      if (previous !== head) await push({ project, branch, head, previous });
      if (preview.pullNumber !== null) {
        pull = await api<PullResponse>(`${pullPath}/${preview.pullNumber}`);
      } else if (!pull) {
        try {
          pull = await api<PullResponse>(pullPath, {
            title: task.title,
            body: `QuotaFlow 任务 ${task.id}\n\n检查点 \`${head}\``,
            head: branch,
            base,
            draft: false,
          });
        } catch (error) {
          pull = await findExisting();
          if (!pull) throw error;
        }
      }
      const number = pull?.number;
      if (
        typeof number !== 'number' || !Number.isSafeInteger(number) || number < 1 || pull?.state !== 'open'
        || pull.head?.ref !== branch || pull.head?.sha?.toLowerCase() !== head
        || pull.head?.repo?.full_name?.toLowerCase() !== project.repository.toLowerCase() || pull.base?.ref !== base
      ) {
        throw new DashboardPublishError('publisher_pull_unconfirmed');
      }
      const result = { ...preview, pullNumber: number };
      store.recordDashboardPublication(task.id, requestId, result);
      return result;
    },
  };
}

export function localDashboardPublisher(store: TaskStore, config: QuotaFlowConfig): DashboardPublisher | undefined {
  const gh = localGitHubCli();
  if (!gh || !config.githubProjects?.length || (config.githubApp?.apiUrl && new URL(config.githubApp.apiUrl).origin !== apiRoot)) {
    return undefined;
  }
  return createDashboardPublisher({
    store, config, push: (input) => pushCheckpoint(input, gh),
    token: async () => {
      const token = await localGitHubToken(gh);
      if (!token) throw new DashboardPublishError('publisher_auth_required', 403);
      return token;
    },
  });
}
