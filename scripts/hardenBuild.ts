import * as path from 'path';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { flipFuses, FuseV1Options, FuseVersion } = require('@electron/fuses') as {
  flipFuses: (
    electronBinaryPath: string,
    fuseConfig: Record<number | string, boolean | number>
  ) => Promise<void>;
  FuseVersion: { V1: number };
  FuseV1Options: {
    RunAsNode: number;
    EnableCookieEncryption: number;
    EnableNodeOptionsEnvironmentVariable: number;
    EnableNodeCliInspectArguments: number;
    EnableEmbeddedAsarIntegrityValidation: number;
    OnlyLoadAppFromAsar: number;
  };
};

export interface AfterPackContext {
  appOutDir: string;
  electronPlatformName: string;
  packager: {
    appInfo: {
      productFilename: string;
    };
  };
}

function resolveExecutablePath(context: AfterPackContext): string {
  const product = context.packager.appInfo.productFilename;
  if (context.electronPlatformName === 'darwin') {
    return path.join(context.appOutDir, `${product}.app`, 'Contents', 'MacOS', product);
  }
  if (context.electronPlatformName === 'win32') {
    return path.join(context.appOutDir, `${product}.exe`);
  }
  return path.join(context.appOutDir, product);
}

/**
 * electron-builder afterPack hook — flips Electron Fuses before code signing
 * to lock down ASAR integrity, disable Node CLI inspection, and enforce cookie encryption.
 */
export default async function hardenBuild(context: AfterPackContext): Promise<void> {
  const exePath = resolveExecutablePath(context);
  await flipFuses(exePath, {
    version: FuseVersion.V1,
    [FuseV1Options.RunAsNode]: false,
    [FuseV1Options.EnableCookieEncryption]: true,
    [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
    [FuseV1Options.EnableNodeCliInspectArguments]: false,
    [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
    [FuseV1Options.OnlyLoadAppFromAsar]: true
  });
  console.log(`[Kattabomman] Electron Fuses hardened on ${exePath}`);
}
