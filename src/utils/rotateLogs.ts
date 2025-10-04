import * as fs from 'fs/promises';
import * as fsSync from 'fs';
import * as path from 'path';

const MAX_LOG_SIZE = 5 * 1024 * 1024; // 5 MB
const MAX_BACKUPS = 5;

/**
 * Rotates a log file if it exceeds MAX_LOG_SIZE
 * Keeps N backup files (.1, .2, .3, .4, .5)
 */
export async function rotateLogIfNeeded(logPath: string): Promise<void> {
  try {
    const stats = await fs.stat(logPath);

    if (stats.size < MAX_LOG_SIZE) {
      return; // No rotation needed
    }

    // Rotate backups: .4 → .5, .3 → .4, .2 → .3, .1 → .2
    for (let i = MAX_BACKUPS - 1; i >= 1; i--) {
      const from = `${logPath}.${i}`;
      const to = `${logPath}.${i + 1}`;

      try {
        await fs.access(from);
        await fs.rename(from, to);
      } catch {
        // File doesn't exist, skip
      }
    }

    // Move current → .1
    await fs.rename(logPath, `${logPath}.1`);

    // Create new empty log file
    await fs.writeFile(logPath, '', 'utf-8');

    console.log(`[rotateLogs] Rotated ${path.basename(logPath)} (was ${(stats.size / 1024 / 1024).toFixed(2)} MB)`);
  } catch (error) {
    // File doesn't exist yet, no rotation needed
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.error(`[rotateLogs] Error rotating ${logPath}:`, error);
    }
  }
}

/**
 * Rotates all orchestrator and agent logs
 */
export async function rotateAllLogs(logsDir: string): Promise<void> {
  const logFiles = [
    'orchestrator.out.log',
    'orchestrator.err.log',
    'backend-agent.out.log',
    'backend-agent.err.log',
    'frontend-agent.out.log',
    'frontend-agent.err.log',
  ];

  for (const logFile of logFiles) {
    await rotateLogIfNeeded(path.join(logsDir, logFile));
  }
}

/**
 * Synchronous version for use in startup scripts
 */
export function rotateLogIfNeededSync(logPath: string): void {
  try {
    const stats = fsSync.statSync(logPath);

    if (stats.size < MAX_LOG_SIZE) {
      return;
    }

    // Rotate backups
    for (let i = MAX_BACKUPS - 1; i >= 1; i--) {
      const from = `${logPath}.${i}`;
      const to = `${logPath}.${i + 1}`;

      try {
        if (fsSync.existsSync(from)) {
          fsSync.renameSync(from, to);
        }
      } catch {
        // Skip
      }
    }

    // Move current → .1
    fsSync.renameSync(logPath, `${logPath}.1`);

    // Create new empty log file
    fsSync.writeFileSync(logPath, '', 'utf-8');

    console.log(`[rotateLogs] Rotated ${path.basename(logPath)} (was ${(stats.size / 1024 / 1024).toFixed(2)} MB)`);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.error(`[rotateLogs] Error rotating ${logPath}:`, error);
    }
  }
}

/**
 * Synchronous version for all logs
 */
export function rotateAllLogsSync(logsDir: string): void {
  const logFiles = [
    'orchestrator.out.log',
    'orchestrator.err.log',
    'backend-agent.out.log',
    'backend-agent.err.log',
    'frontend-agent.out.log',
    'frontend-agent.err.log',
  ];

  for (const logFile of logFiles) {
    rotateLogIfNeededSync(path.join(logsDir, logFile));
  }
}
