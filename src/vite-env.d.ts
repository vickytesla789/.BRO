import type { KattabommanAPI, RetinaXNetworkAPI, RetinaXVaultAPI, SafariAPI } from '../electron/preload';

declare global {
  interface Window {
    safariAPI: SafariAPI;
    retinaxVault: RetinaXVaultAPI;
    kattabomman: KattabommanAPI;
    retinaxNetwork: RetinaXNetworkAPI;
  }
}

export {};
