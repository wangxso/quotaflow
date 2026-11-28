import { copyFileSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parseArgs } from 'node:util';
import { version } from '../package.json';
import { archiveName, executableName, hostTarget, packageFiles, releaseRoot, run, sha256 } from './standalone-artifact';

const targets = {
  'macos-arm64': 'bun-darwin-arm64',
  'macos-x64': 'bun-darwin-x64',
  'linux-arm64': 'bun-linux-arm64',
  'linux-x64': 'bun-linux-x64',
  'windows-arm64': 'bun-windows-arm64',
  'windows-x64': 'bun-windows-x64',
} as const;

type Target = keyof typeof targets;

function makeArchive(staging: string, archive: string, packageName: string, target: Target) {
  if (process.platform === 'win32' && !target.startsWith('windows-')) {
    // Windows file attributes cannot carry Unix execute bits into the archive.
    const entries = packageFiles(target).map((name) => {
      const mode = name === executableName(target) ? '0755' : '0644';
      return `${packageName}/${name} type=file mode=${mode}`;
    });
    writeFileSync(join(staging, 'archive.mtree'), [
      '#mtree', `${packageName} type=dir mode=0755`, ...entries, '',
    ].join('\n'));
    const tar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');
    run([tar, '-czf', archive, '@archive.mtree'], staging);
    return;
  }
  const macOS = process.platform === 'darwin';
  run([
    macOS ? '/usr/bin/tar' : 'tar', '-czf', archive,
    ...(macOS ? ['--no-mac-metadata'] : []), packageName,
  ], staging);
}

async function build(target: Target, notice: string) {
  const archive = archiveName(target);
  const packageName = basename(archive, '.tar.gz');
  const staging = mkdtempSync(join(releaseRoot, '.standalone-'));
  const folder = join(staging, packageName);
  try {
    mkdirSync(folder);
    const compiler = Bun.spawn([
      process.execPath, 'build', join(import.meta.dir, '../src/cli.ts'), '--compile',
      `--target=${targets[target]}`,
      `--outfile=${join(folder, executableName(target))}`,
      '--no-compile-autoload-dotenv', '--no-compile-autoload-bunfig',
    ], { cwd: staging, stdin: 'ignore', stdout: 'inherit', stderr: 'inherit' });
    if (await compiler.exited !== 0) throw new Error(`Standalone build failed for ${target}`);

    copyFileSync(join(import.meta.dir, '../docs/deployment/standalone.md'), join(folder, 'README.md'));
    copyFileSync(join(import.meta.dir, '../quotaflow.config.example.json'), join(folder, 'quotaflow.config.example.json'));
    writeFileSync(join(folder, 'BUN-LICENSE.md'), notice);
    writeFileSync(join(folder, 'BUILD.json'), JSON.stringify({
      version,
      target,
      bunVersion: Bun.version,
      bunBundlerRevision: Bun.revision,
    }, null, 2) + '\n');

    const stagedArchive = join(staging, archive);
    makeArchive(staging, stagedArchive, packageName, target);
    const checksum = `${await sha256(stagedArchive)}  ${archive}\n`;
    writeFileSync(`${stagedArchive}.sha256`, checksum);
    renameSync(stagedArchive, join(releaseRoot, archive));
    renameSync(`${stagedArchive}.sha256`, join(releaseRoot, `${archive}.sha256`));
    console.log(checksum.trimEnd());
  } finally {
    rmSync(staging, { recursive: true, force: true, maxRetries: 5 });
  }
}

const { values } = parseArgs({
  args: process.argv.slice(2),
  options: { target: { type: 'string' }, all: { type: 'boolean' }, help: { type: 'boolean' } },
});
if (values.help) {
  console.log(`Usage: bun run build:standalone [--target <platform-arch> | --all]\nTargets: ${Object.keys(targets).join(', ')}`);
} else {
  if (values.all && values.target) throw new Error('Select either --all or --target');
  const target = values.target ?? hostTarget;
  if (!values.all && !Object.hasOwn(targets, target)) throw new Error(`Unsupported standalone target ${target}`);
  const noticeUrl = `https://raw.githubusercontent.com/oven-sh/bun/bun-v${Bun.version}/LICENSE.md`;
  const noticeResponse = await fetch(noticeUrl, { signal: AbortSignal.timeout(30_000) });
  if (!noticeResponse.ok) throw new Error(`Could not fetch Bun's license notice (${noticeResponse.status})`);
  const notice = `Source: ${noticeUrl}\n\n${await noticeResponse.text()}`;
  mkdirSync(releaseRoot, { recursive: true });
  for (const item of values.all ? Object.keys(targets) as Target[] : [target as Target]) {
    await build(item, notice);
  }
}
