import { exec } from 'child_process';
import { promisify } from 'util';
import path from 'path';
import { fileURLToPath } from 'url';

const execAsync = promisify(exec);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface TerminalSpawnOptions {
  agentId: string;
  role: string;
  projectName: string;
  workingDir: string;
}

export class TerminalSpawner {
  /**
   * Detect which terminal emulator to use (iTerm2 or Terminal.app)
   */
  private static async detectTerminal(): Promise<'iterm' | 'terminal'> {
    try {
      // Check if iTerm2 is running or installed
      await execAsync('osascript -e \'tell application "System Events" to get name of processes\' | grep -i iterm');
      return 'iterm';
    } catch {
      return 'terminal';
    }
  }

  /**
   * Spawns a new terminal window running the sub-agent
   * Automatically detects iTerm2 vs Terminal.app
   */
  static async spawnInTerminal(options: TerminalSpawnOptions): Promise<void> {
    const terminalType = await this.detectTerminal();

    if (terminalType === 'iterm') {
      await this.spawnInITerm(options);
    } else {
      await this.spawnInTerminalApp(options);
    }
  }

  /**
   * Spawn in Terminal.app
   */
  private static async spawnInTerminalApp(options: TerminalSpawnOptions): Promise<void> {
    const { agentId, role, projectName, workingDir } = options;

    // Format: "Orchestra-lite: Backend subagent"
    const capitalizedRole = role.charAt(0).toUpperCase() + role.slice(1);
    const windowTitle = `${projectName}: ${capitalizedRole} subagent`;

    // Wrapper script handles ALL env loading - no inline env vars
    const wrapperScript = path.join(workingDir, 'spawn-agent.sh');
    const subagentPath = path.join(workingDir, 'dist', 'agents', 'subagent.js');
    const command = `${wrapperScript} ${subagentPath} spawn ${agentId} ${role}`;

    // AppleScript with no env quoting - wrapper handles everything
    const appleScript = `tell application "Terminal"
  do script "${command}"
  set custom title of front window to "${windowTitle}"
  activate
end tell`;

    try {
      await execAsync(`osascript -e '${appleScript.replace(/'/g, "'\"'\"'")}'`);
      console.log(`✅ Spawned Terminal.app window for ${role}: ${windowTitle}`);
    } catch (error) {
      console.error(`❌ Failed to spawn Terminal.app window for ${agentId}:`, error);
      throw error;
    }
  }

  /**
   * Spawn in iTerm2
   * Wrapper-only approach - no inline env vars
   */
  private static async spawnInITerm(options: TerminalSpawnOptions): Promise<void> {
    const { agentId, role, projectName, workingDir } = options;

    // Format: "Orchestra-lite: Backend subagent"
    const capitalizedRole = role.charAt(0).toUpperCase() + role.slice(1);
    const agentTitle = `${projectName}: ${capitalizedRole} subagent`;

    // Wrapper script handles ALL env loading - no inline env vars
    const wrapperScript = path.join(workingDir, 'spawn-agent.sh');
    const subagentPath = path.join(workingDir, 'dist', 'agents', 'subagent.js');
    const command = `${wrapperScript} ${subagentPath} spawn ${agentId} ${role}`;

    // AppleScript with no env quoting - wrapper handles everything
    const appleScript = `tell application "iTerm"
  create window with default profile
  tell current session of current window
    set name to "${agentTitle}"
    write text "${command}"
  end tell
  activate
end tell`;

    try {
      await execAsync(`osascript -e '${appleScript.replace(/'/g, "'\"'\"'")}'`);
      console.log(`✅ Spawned iTerm2 window: ${agentTitle}`);
    } catch (error) {
      console.error(`❌ Failed to spawn iTerm2 window for ${agentId}:`, error);
      throw error;
    }
  }
}
