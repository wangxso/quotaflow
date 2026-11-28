import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { resolve } from 'node:path';
import { version } from '../package.json';

const platformNames = { darwin: 'macos', linux: 'linux', win32: 'windows' } as Record<string, string>;
export const hostTarget = `${platformNames[process.platform] ?? process.platform}-${process.arch}`;
export const releaseRoot = resolve(import.meta.dir, '../dist/standalone');

export function archiveName(target: string): string {
  return `quotaflow-${version}-${target}.tar.gz`;
}

export function executableName(target: string): string {
  return target.startsWith('windows-') ? 'quotaflow.exe' : 'quotaflow';
}

export function packageFiles(target: string): string[] {
  return ['BUILD.json', 'BUN-LICENSE.md', 'README.md', executableName(target), 'quotaflow.config.example.json'];
}

export function run(command: string[], cwd: string): string {
  const result = Bun.spawnSync(command, { cwd, stdin: 'ignore', windowsHide: true, timeout: 60_000 });
  const stdout = result.stdout.toString();
  if (result.exitCode !== 0) {
    throw new Error(`${command[0]} exited ${result.exitCode}\n${result.stderr.toString()}${stdout}`);
  }
  return stdout;
}

export async function sha256(path: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}
