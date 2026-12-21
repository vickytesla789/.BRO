import { app } from 'electron';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  AppEdition,
  BrowserSettings,
  HardwareTier,
  SystemResourceLimits,
  SystemSpecsProfile
} from '../shared/types';

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function readInstallerEditionFlag(): AppEdition | null {
  try {
    const exeDir = path.dirname(app.getPath('exe'));
    const candidates = [
      path.join(exeDir, 'edition.json'),
      path.join(app.getPath('userData'), 'edition.json')
    ];
    for (const p of candidates) {
      if (!fs.existsSync(p)) continue;
      const parsed = JSON.parse(fs.readFileSync(p, 'utf-8')) as { edition?: string };
      if (parsed.edition === 'minimal' || parsed.edition === 'full') {
        return parsed.edition;
      }
    }
  } catch {
    // Ignore unreadable installer flag
  }
  return null;
}

export function detectHardwareTier(totalRamGb: number, cpuCores: number, freeDiskGb: number): HardwareTier {
  if (totalRamGb <= 4.5 || cpuCores <= 2 || freeDiskGb < 2) {
    return 'low';
  }
  if (totalRamGb <= 8.5 || cpuCores <= 4) {
    return 'mid';
  }
  return 'high';
}

export function computeResourceLimits(edition: AppEdition, tier: HardwareTier): SystemResourceLimits {
  if (edition === 'minimal' || tier === 'low') {
    return {
      maxActiveTabsInRam: edition === 'minimal' ? 4 : 5,
      tabSleepMs: 90_000,
      disableMeshBackground: true,
      disableGlassBlur: true,
      disableWallpapers: true,
      disableSplitView: edition === 'minimal',
      maxHistoryEntries: 150,
      maxOfflinePages: 20
    };
  }
  if (tier === 'mid') {
    return {
      maxActiveTabsInRam: 10,
      tabSleepMs: 5 * 60_000,
      disableMeshBackground: false,
      disableGlassBlur: false,
      disableWallpapers: false,
      disableSplitView: false,
      maxHistoryEntries: 350,
      maxOfflinePages: 60
    };
  }
  return {
    maxActiveTabsInRam: 24,
    tabSleepMs: 10 * 60_000,
    disableMeshBackground: false,
    disableGlassBlur: false,
    disableWallpapers: false,
    disableSplitView: false,
    maxHistoryEntries: 500,
    maxOfflinePages: 100
  };
}

let cachedSpecs: SystemSpecsProfile | null = null;
let cachedSpecsAt = 0;
let cachedSpecsKey = '';

export function getSystemSpecsProfile(settings?: BrowserSettings): SystemSpecsProfile {
  const cacheKey = `${settings?.appEdition ?? ''}:${Boolean(settings?.editionChosen)}`;
  const now = Date.now();
  if (cachedSpecs && cachedSpecsKey === cacheKey && now - cachedSpecsAt < 30_000) {
    return cachedSpecs;
  }

  const totalRamGb = round1(os.totalmem() / (1024 ** 3));
  const freeRamGb = round1(os.freemem() / (1024 ** 3));
  const cpus = os.cpus();
  const cpuCores = Math.max(1, cpus.length);
  const cpuModel = (cpus[0]?.model || 'Unknown CPU').trim();

  let freeDiskGb = 10;
  let totalDiskGb = 100;
  try {
    const targetPath = app.getPath('userData');
    const stat = fs.statfsSync(targetPath);
    const blockSize = Number(stat.bsize || 4096);
    freeDiskGb = round1((Number(stat.bavail) * blockSize) / (1024 ** 3));
    totalDiskGb = round1((Number(stat.blocks) * blockSize) / (1024 ** 3));
  } catch {
    // Fallback if statfsSync unavailable
  }

  const tier = detectHardwareTier(totalRamGb, cpuCores, freeDiskGb);
  const recommendedEdition: AppEdition = tier === 'low' ? 'minimal' : 'full';
  const installerFlag = readInstallerEditionFlag();
  const editionChosen = Boolean(settings?.editionChosen || installerFlag);
  const activeEdition: AppEdition =
    settings?.appEdition ?? installerFlag ?? recommendedEdition;

  cachedSpecs = {
    totalRamGb,
    freeRamGb,
    cpuCores,
    cpuModel,
    freeDiskGb,
    totalDiskGb,
    tier,
    recommendedEdition,
    activeEdition,
    editionChosen,
    limits: computeResourceLimits(activeEdition, tier)
  };
  cachedSpecsAt = now;
  cachedSpecsKey = cacheKey;
  return cachedSpecs;
}

/**
 * Returns a settings patch for the chosen edition that reduces RAM/GPU load in Minimal mode
 * while keeping all speed, security, and privacy protections strictly enabled.
 */
export function getEditionSettingsPatch(edition: AppEdition): Partial<BrowserSettings> {
  const securityDefaults: Partial<BrowserSettings> = {
    httpsOnly: true,
    trackerBlocking: true,
    scamDetectorEnabled: true,
    incursionShieldEnabled: true,
    adGhostEnabled: true,
    sendDoNotTrack: true
  };

  if (edition === 'minimal') {
    return {
      ...securityDefaults,
      appEdition: 'minimal',
      editionChosen: true,
      performanceMode: 'eco',
      glassIntensity: 0,
      disableWebsiteAnimations: true,
      startupBoost: false,
      continueBackgroundRunning: false,
      enhanceVideos: false,
      showPrivacyReportOnStart: false,
      showReadingListOnStart: false
    };
  }

  return {
    ...securityDefaults,
    appEdition: 'full',
    editionChosen: true,
    performanceMode: 'balanced',
    glassIntensity: 70,
    disableWebsiteAnimations: false
  };
}
