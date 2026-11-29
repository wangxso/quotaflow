import { createHash, randomUUID } from 'node:crypto';
import { closeSync, fsyncSync, openSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { createConfigReader, normalizeConfig, runtimeConfigReader } from './config';
import type { QuotaFlowConfig } from './domain';

type SettingsObject = Record<string, unknown>;
type ConfigDocument = ReturnType<ReturnType<typeof createConfigReader>>;

export class DashboardSettingsError extends Error {
  constructor(readonly code: string, readonly status = 400, readonly detail?: string) {
    super(code);
  }
}

function record(value: unknown): SettingsObject {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new DashboardSettingsError('settings_invalid');
  return value as SettingsObject;
}

function list(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new DashboardSettingsError('settings_invalid');
  return value;
}

const projectFields = ['repository', 'repoPath', 'branchPrefixes', 'remote', 'allowForks', 'maxCiRerunsPerHead'];
const laneFields = ['id', 'agent', 'model', 'provider', 'account', 'priority', 'slots', 'executable', 'timeoutMs', 'windows'];
const windowFields = ['key', 'remaining', 'reserve', 'observedAt', 'resetAt'];
const budgetFields = ['account', 'unit', 'limit', 'reserve', 'windowMs', 'holdPerAttempt'];
const webhookFields = ['host', 'port', 'path', 'secretEnv', 'tokenEnv', 'fetchGate', 'requiredChecks'];

function fields(old: SettingsObject, next: SettingsObject, keys: string[]): SettingsObject {
  const value = { ...old };
  for (const key of keys) {
    delete value[key];
    if (Object.hasOwn(next, key)) value[key] = next[key];
  }
  return value;
}

function rows(
  previous: unknown,
  next: unknown,
  id: string,
  keys: string[],
  edit?: (row: SettingsObject, values: SettingsObject, old: SettingsObject) => void,
): SettingsObject[] {
  const identify = (row: SettingsObject) => {
    const key = row[id];
    return id === 'repository' && typeof key === 'string' ? key.toLowerCase() : key;
  };
  const oldRows = new Map((previous === undefined ? [] : list(previous)).map(record)
    .map((row) => [identify(row), row]));
  return list(next).map(record).map((values) => {
    const old = oldRows.get(identify(values)) ?? {};
    const row = fields(old, values, keys);
    edit?.(row, values, old);
    return row;
  });
}

function sha256(contents: string): string {
  return createHash('sha256').update(contents).digest('hex');
}

function describe(document: ConfigDocument, path: string, startup: QuotaFlowConfig) {
  const { raw, config, contents } = document;
  const projectRows = (raw.githubProjects as SettingsObject[] | undefined) ?? [];
  const service = config.githubWebhook;
  return {
    revision: sha256(contents),
    file: path,
    runtimeRestartRequired: config.database !== startup.database || config.worktreeRoot !== startup.worktreeRoot,
    database: config.database,
    worktreeRoot: config.worktreeRoot,
    projects: {
      defaultRepo: typeof raw.defaultRepo === 'string' ? raw.defaultRepo : '',
      items: (config.githubProjects ?? []).map((project, index) => ({
        ...project,
        repoPath: projectRows[index]?.repoPath ?? project.repoPath,
      })),
    },
    execution: {
      allowedProviders: config.routing.allowedProviders,
      allowMagpie: config.routing.routedModelApproval?.allowed ?? false,
      roleLanes: config.routing.roleLanes ?? {},
      items: config.lanes.map(({ id, agent, model, provider, account, priority, slots, executable, timeoutMs, windows, magpieQuota, baseUrl, command }) => ({
        id, agent, model, provider, account, priority, slots, executable, timeoutMs, windows, magpieQuota,
        hasEndpoint: Boolean(baseUrl),
        hasCommand: Boolean(command),
      })),
    },
    budgets: config.budgets ?? [],
    github: {
      allowBotApprovals: config.githubApproval?.allowBotApprovals ?? false,
      app: config.githubApp ? {
        appId: config.githubApp.appId,
        installationId: config.githubApp.installationId,
        hasPrivateKey: true,
      } : null,
      webhook: service ? {
        host: service.host,
        port: service.port,
        path: service.path,
        secretEnv: service.secretEnv,
        tokenEnv: service.tokenEnv,
        fetchGate: service.fetchGate ?? true,
        requiredChecks: service.requiredChecks ?? [],
      } : null,
    },
  };
}

function editExecution(raw: SettingsObject, values: SettingsObject) {
  if (typeof values.allowMagpie !== 'boolean') throw new DashboardSettingsError('settings_invalid');
  const routing = record(raw.routing);
  const oldApproval = routing.routedModelApproval as SettingsObject | undefined;
  raw.routing = {
    ...routing,
    allowedProviders: values.allowedProviders,
    ...(Object.hasOwn(values, 'roleLanes') ? { roleLanes: values.roleLanes } : {}),
    ...(values.allowMagpie !== (oldApproval?.allowed ?? false) ? {
      routedModelApproval: {
        allowed: values.allowMagpie,
        approvedBy: 'local-dashboard',
        approvedAt: new Date().toISOString(),
      },
    } : {}),
  };
  raw.lanes = rows(raw.lanes, values.items, 'id', laneFields, (lane, input, old) => {
    lane.windows = rows(old.windows, input.windows, 'key', windowFields);
    if (input.magpieQuota === null) delete lane.magpieQuota;
    else if (Object.hasOwn(input, 'magpieQuota')) lane.magpieQuota = input.magpieQuota;
    if (input.resetEndpoint === true) delete lane.baseUrl;
    if (typeof input.endpoint === 'string' && input.endpoint.trim()) {
      let url: URL;
      try {
        url = new URL(input.endpoint.trim());
      } catch {
        throw new DashboardSettingsError('settings_endpoint');
      }
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
        throw new DashboardSettingsError('settings_endpoint');
      }
      lane.baseUrl = input.endpoint.trim();
    }
  });
}

function editGitHub(raw: SettingsObject, values: SettingsObject) {
  if (typeof values.allowBotApprovals !== 'boolean') throw new DashboardSettingsError('settings_invalid');
  raw.githubApproval = { ...(raw.githubApproval as SettingsObject | undefined), allowBotApprovals: values.allowBotApprovals };
  if (values.app === null) {
    delete raw.githubApp;
  } else {
    const app = record(values.app);
    const old = (raw.githubApp as SettingsObject | undefined) ?? {};
    raw.githubApp = {
      ...fields(old, app, ['appId', 'installationId']),
      ...(typeof app.privateKeyPath === 'string' && app.privateKeyPath.trim() ? { privateKeyPath: app.privateKeyPath.trim() } : {}),
    };
  }
  if (values.webhook === null) {
    delete raw.githubWebhook;
  } else {
    const webhook = fields((raw.githubWebhook as SettingsObject | undefined) ?? {}, record(values.webhook), webhookFields);
    if (Array.isArray(webhook.requiredChecks) && !webhook.requiredChecks.length) delete webhook.requiredChecks;
    raw.githubWebhook = webhook;
  }
}

function webhookListener(config: QuotaFlowConfig) {
  const service = config.githubWebhook;
  return service ? [service.host, service.port, service.path, service.secretEnv, service.tokenEnv] : null;
}

function configError(error: unknown): DashboardSettingsError {
  const message = error instanceof Error ? error.message : '';
  const groups: Array<[RegExp, string]> = [
    [/duplicate GitHub project/, '项目的 GitHub 仓库名称需唯一。'],
    [/duplicate budget account/, '每个账户只能有一条预算策略。'],
    [/duplicate lane id/, '执行通道编号需唯一。'],
    [/windows.*duplicate key/, '同一通道内的额度窗口名称需唯一。'],
    [/reserve \+ holdPerAttempt must not exceed/, '预算上限需覆盖保留金额和单次预留。'],
    [/Magpie-routed lanes require/, '使用 Magpie 的通道需要开启 Magpie 路由授权。'],
    [/uses disallowed provider/, '请在执行设置中允许通道使用的服务来源。'],
    [/baseUrl is required/, '通过 Magpie 执行的 OpenCode 通道需要服务地址。'],
    [/githubApp.privateKeyPath/, '请输入 GitHub App 私钥文件路径。'],
    [/githubApp.appId|githubApp.installationId/, 'GitHub App 编号和安装编号需要填写正整数。'],
    [/githubWebhook.*Env/, 'Webhook 凭据请填写有效的环境变量名。'],
    [/githubWebhook.port/, 'Webhook 端口范围为 1 至 65535。'],
    [/githubWebhook.path/, 'Webhook 路径须以斜杠开头。'],
    [/githubWebhook.requiredChecks/, '必需检查名称需要有效且互不重复。'],
    [/githubProjects.*branchPrefixes/, '请为每个项目填写有效且互不重复的允许分支前缀。'],
    [/githubProjects.*repository/, 'GitHub 仓库名称格式为 所有者/仓库。'],
    [/githubProjects.*remote/, '远端请使用 Git 中已配置的远端名称。'],
    [/githubProjects.*maxCiRerunsPerHead/, '同一提交的自动复跑次数范围为 0 至 5。'],
    [/lanes.*slots/, '执行通道的并发数需要填写正整数。'],
    [/lanes.*timeoutMs/, '执行超时至少为 1 秒。'],
    [/routing\.roleLanes.*read-only-capable/, '协调者和审查者需要选择支持只读的执行通道。'],
    [/routing\.roleLanes/, '请为角色选择已有执行通道，或使用自动选择。'],
    [/magpieQuota.*baseUrl/, '启用 Magpie 自动额度需要有效的服务地址。'],
    [/magpieQuota.*reservePercent/, '保留额度百分比需要在 0 到 100 之间。'],
    [/magpieQuota/, '请核对 Magpie 通道及其上游服务和账户。'],
    [/lanes.*windows/, '请核对额度窗口的剩余量、保留量和时间。'],
    [/budgets/, '请核对预算的账户、单位、金额和窗口时长。'],
  ];
  return new DashboardSettingsError('settings_invalid', 400, groups.find(([pattern]) => pattern.test(message))?.[1]);
}

export function createDashboardSettings(file: string, startup: QuotaFlowConfig) {
  const path = resolve(file);
  const read = createConfigReader(path);
  return {
    current: runtimeConfigReader(read, startup),
    view() {
      return describe(read(), path, startup);
    },
    save(body: SettingsObject) {
      const document = read();
      if (body.revision !== sha256(document.contents)) throw new DashboardSettingsError('settings_changed', 409);
      const values = record(body.values);
      const raw = { ...document.raw };
      switch (body.section) {
        case 'projects':
          if (typeof values.defaultRepo !== 'string') throw new DashboardSettingsError('settings_invalid');
          if (values.defaultRepo.trim()) raw.defaultRepo = values.defaultRepo.trim();
          else delete raw.defaultRepo;
          raw.githubProjects = rows(raw.githubProjects, values.items, 'repository', projectFields);
          break;
        case 'execution':
          editExecution(raw, values);
          break;
        case 'budgets':
          raw.budgets = rows(raw.budgets, values.items, 'account', budgetFields);
          break;
        case 'github':
          editGitHub(raw, values);
          break;
        default:
          throw new DashboardSettingsError('settings_invalid');
      }
      let config: QuotaFlowConfig;
      try {
        config = normalizeConfig(raw, path);
      } catch (error) {
        throw configError(error);
      }
      const contents = JSON.stringify(raw, null, 2) + '\n';
      const target = realpathSync(path);
      const file = statSync(target);
      if (!file.isFile()) throw new DashboardSettingsError('settings_write_failed', 503);
      const temporary = join(dirname(target), `.${basename(target)}.${randomUUID()}.tmp`);
      try {
        const descriptor = openSync(temporary, 'wx', file.mode & 0o777);
        try {
          writeFileSync(descriptor, contents, 'utf8');
          fsyncSync(descriptor);
        } finally {
          closeSync(descriptor);
        }
        if (readFileSync(path, 'utf8') !== document.contents || realpathSync(path) !== target) {
          throw new DashboardSettingsError('settings_changed', 409);
        }
        renameSync(temporary, target);
      } finally {
        rmSync(temporary, { force: true });
      }
      return {
        ...describe({ raw, config, contents }, path, startup),
        webhookRestartRequired: JSON.stringify(webhookListener(config)) !== JSON.stringify(webhookListener(document.config)),
      };
    },
  };
}

export type DashboardSettings = ReturnType<typeof createDashboardSettings>;
