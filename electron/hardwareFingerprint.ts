import { exec } from 'child_process';
import * as crypto from 'crypto';
import * as fs from 'fs/promises';
import * as os from 'os';
import { promisify } from 'util';
import _sodium from 'libsodium-wrappers-sumo';

const execAsync = promisify(exec);
const FINGERPRINT_TAG_KEY = Buffer.from('KATTABOMMAN-FP-TAG-v1', 'utf-8');

async function safeExec(cmd: string): Promise<string> {
  try {
    const { stdout } = await execAsync(cmd, { timeout: 3000, windowsHide: true });
    return (stdout || '').trim();
  } catch {
    return '';
  }
}

async function collectWindowsIdentifiers(): Promise<string[]> {
  const parts: string[] = [];
  const regOut = await safeExec('reg query "HKLM\\SOFTWARE\\Microsoft\\Cryptography" /v MachineGuid');
  const guidMatch = regOut.match(/MachineGuid\s+REG_SZ\s+([^\r\n]+)/i);
  if (guidMatch?.[1]) {
    parts.push(`win-guid:${guidMatch[1].trim().toLowerCase()}`);
  }

  let boardSerial = await safeExec(
    'powershell -NoProfile -Command "(Get-CimInstance Win32_BaseBoard).SerialNumber"'
  );
  if (!boardSerial) {
    const wmicOut = await safeExec('wmic baseboard get serialnumber');
    boardSerial = wmicOut
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l && !/^serialnumber$/i.test(l)) ?? '';
  }
  if (boardSerial) {
    parts.push(`win-board:${boardSerial.trim().toLowerCase()}`);
  }

  const biosSerial = await safeExec(
    'powershell -NoProfile -Command "(Get-CimInstance Win32_BIOS).SerialNumber"'
  );
  if (biosSerial) {
    parts.push(`win-bios:${biosSerial.trim().toLowerCase()}`);
  }
  return parts;
}

async function collectMacIdentifiers(): Promise<string[]> {
  const parts: string[] = [];
  const ioregOut = await safeExec('ioreg -rd1 -c IOPlatformExpertDevice');
  const uuidMatch = ioregOut.match(/"IOPlatformUUID"\s*=\s*"([^"]+)"/i);
  if (uuidMatch?.[1]) {
    parts.push(`mac-uuid:${uuidMatch[1].trim().toLowerCase()}`);
  }
  const serialMatch = ioregOut.match(/"IOPlatformSerialNumber"\s*=\s*"([^"]+)"/i);
  if (serialMatch?.[1]) {
    parts.push(`mac-serial:${serialMatch[1].trim().toLowerCase()}`);
  }
  return parts;
}

async function collectLinuxIdentifiers(): Promise<string[]> {
  const parts: string[] = [];
  for (const p of ['/etc/machine-id', '/var/lib/dbus/machine-id']) {
    try {
      const content = (await fs.readFile(p, 'utf-8')).trim().toLowerCase();
      if (content) {
        parts.push(`linux-mid:${content}`);
        break;
      }
    } catch {
      // Ignore unreadable path
    }
  }
  try {
    const uuid = (await fs.readFile('/sys/class/dmi/id/product_uuid', 'utf-8')).trim().toLowerCase();
    if (uuid) parts.push(`linux-uuid:${uuid}`);
  } catch {
    // Requires root on some distros; optional
  }
  return parts;
}

export async function getDeviceFingerprint(): Promise<Uint8Array> {
  await _sodium.ready;
  const platform = os.platform();
  const arch = os.arch();
  const cpuModel = (os.cpus()?.[0]?.model || 'unknown-cpu').trim().toLowerCase();

  let hwParts: string[] = [];
  if (platform === 'win32') {
    hwParts = await collectWindowsIdentifiers();
  } else if (platform === 'darwin') {
    hwParts = await collectMacIdentifiers();
  } else {
    hwParts = await collectLinuxIdentifiers();
  }

  const normalized = [
    'KATTABOMMAN-HW-BIND-v1',
    `platform:${platform}`,
    `arch:${arch}`,
    `cpu:${cpuModel}`,
    ...hwParts
  ].join('|');

  const digest = crypto.createHash('sha256').update(normalized, 'utf-8').digest();
  return new Uint8Array(digest);
}

export function getFingerprintTag(fp: Uint8Array): Uint8Array {
  return _sodium.crypto_generichash(32, fp, FINGERPRINT_TAG_KEY);
}
