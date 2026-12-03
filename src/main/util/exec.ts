import { execFile } from 'node:child_process';

export function run(file: string, args: string[], timeoutMs = 30000): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      file,
      args,
      { windowsHide: true, timeout: timeoutMs, maxBuffer: 64 * 1024 * 1024, encoding: 'utf8' },
      (err, stdout) => (err ? reject(err) : resolve(stdout))
    );
  });
}

export function powershell(script: string, timeoutMs = 60000): Promise<string> {
  return run(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-Command',
      '[Console]::OutputEncoding=[System.Text.Encoding]::UTF8;' + script
    ],
    timeoutMs
  );
}
