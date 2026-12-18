import { app, IpcMainInvokeEvent, Menu, WebContents } from 'electron';
import * as path from 'path';

function isDevToolsShortcut(input: Electron.Input): boolean {
  if (input.type !== 'keyDown') return false;
  const key = (input.key || '').toUpperCase();
  if (key === 'F12') return true;
  const ctrlOrCmd = input.control || input.meta;
  if (ctrlOrCmd && input.shift && (key === 'I' || key === 'J')) return true;
  if (input.meta && input.alt && key === 'I') return true;
  return false;
}

export function installRuntimeSecurityGuard(): void {
  if (app.isPackaged) {
    Menu.setApplicationMenu(null);
  }

  app.on('web-contents-created', (_event, contents) => {
    if (app.isPackaged) {
      contents.on('devtools-opened', () => {
        try {
          contents.closeDevTools();
        } catch {
          // Ignore
        }
      });

      contents.on('before-input-event', (event, input) => {
        if (isDevToolsShortcut(input)) {
          event.preventDefault();
        }
      });
    }
  });
}

export function isTrustedMainUiFrame(
  frameUrl: string,
  isPackaged: boolean,
  distIndexPath: string
): boolean {
  if (!frameUrl) return false;
  try {
    const parsed = new URL(frameUrl);
    const normalizedTarget = path.resolve(distIndexPath).replace(/\\/g, '/').toLowerCase();
    const normalizedFrame = decodeURIComponent(parsed.pathname).replace(/^\/([a-zA-Z]:)/, '$1').replace(/\\/g, '/').toLowerCase();
    const isDistFile = parsed.protocol === 'file:' && normalizedFrame === normalizedTarget;
    if (isPackaged) {
      return isDistFile;
    }
    return isDistFile || parsed.origin === 'http://localhost:5173';
  } catch {
    return false;
  }
}

export function assertTrustedSender(
  event: IpcMainInvokeEvent,
  mainUiWebContents: WebContents | null | undefined,
  opts?: { isPackaged?: boolean; distIndexPath?: string }
): void {
  if (!mainUiWebContents || event.sender !== mainUiWebContents) {
    throw new Error('UNTRUSTED IPC SENDER: Kattabomman Vault access denied.');
  }
  const frameUrl = event.senderFrame?.url || '';
  const isPackaged = opts?.isPackaged ?? app.isPackaged;
  const distIndexPath =
    opts?.distIndexPath ?? path.join(__dirname, '../../dist/index.html');
  if (!isTrustedMainUiFrame(frameUrl, isPackaged, distIndexPath)) {
    throw new Error('UNTRUSTED IPC ORIGIN: Kattabomman Vault access denied.');
  }
}
