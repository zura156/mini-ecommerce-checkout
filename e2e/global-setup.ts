import { execSync } from 'node:child_process';
import { compose } from './stack.js';

function run(args: string): void {
  execSync(`${compose.command} ${args}`, {
    cwd: compose.cwd,
    env: { ...process.env, ...compose.env },
    stdio: 'inherit',
  });
}

/** Starts a fresh shop and returns the function that removes it with its data. */
export default function startShop(): () => void {
  const stop = () => run('down --volumes');
  stop();
  run('up --build --detach --wait');
  return stop;
}
