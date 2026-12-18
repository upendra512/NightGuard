import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

// Do not search PATH in the checkout. Only use a system Git installation.
export function git(args, cwd = process.cwd()) {
  const candidates =
    process.platform === 'win32'
      ? [String.raw`C:\Program Files\Git\cmd\git.exe`]
      : ['/usr/bin/git', '/usr/local/bin/git', '/opt/homebrew/bin/git'];
  const executable = candidates.find((file) => existsSync(file));
  if (!executable) throw new Error('Git is required in a standard installation directory');
  return execFileSync(executable, args, { cwd, encoding: 'utf8' }).trim();
}
