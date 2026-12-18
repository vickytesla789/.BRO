import { app, safeStorage, shell } from 'electron';
import * as fs from 'fs';
import * as http from 'http';
import * as path from 'path';
import { createClient, Session, SupabaseClient, User } from '@supabase/supabase-js';
import _sodium from 'libsodium-wrappers-sumo';
import {
  BookmarkItem,
  BrowserSettings,
  CloudAuthProvider,
  CloudSyncAccount,
  CloudSyncState,
  OfflinePageEntry,
  PrivacyStats,
  ResearchClip,
  ResearchFolder,
  SyncStatus,
  SyncTombstone
} from '../shared/types';
import { BrowserStore } from './store';

interface EncryptedSyncEnvelope {
  v: 1;
  alg: 'xchacha20poly1305-argon2id';
  nonceB64: string;
  ciphertextB64: string;
}

interface SyncPayloadPlain {
  updatedAt: number;
  bookmarks: BookmarkItem[];
  researchFolders: ResearchFolder[];
  offlinePages: OfflinePageEntry[];
  deletedRecords: SyncTombstone[];
  privacyStats?: PrivacyStats;
  settings?: Partial<BrowserSettings>;
  settingsUpdatedAt?: number;
}

const SYNC_TABLE = 'browser_sync_vault';
const ARGON2_OPSLIMIT = 3;
const ARGON2_MEMLIMIT = 64 * 1024 * 1024;

function loadDotEnvIfPresent(): void {
  const candidates = [
    path.join(process.cwd(), '.env'),
    path.join(app.getAppPath(), '.env'),
    path.join(app.getPath('userData'), '.env')
  ];
  for (const envPath of candidates) {
    try {
      if (!fs.existsSync(envPath)) continue;
      const raw = fs.readFileSync(envPath, 'utf-8');
      for (const line of raw.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx <= 0) continue;
        const key = trimmed.slice(0, eqIdx).trim();
        let val = trimmed.slice(eqIdx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        if (!(key in process.env)) {
          process.env[key] = val;
        }
      }
      break;
    } catch {
      // Ignore unreadable .env
    }
  }
}

/**
 * Isolated auth token storage using Electron safeStorage (DPAPI/Keychain),
 * completely separate from browser tab cookies/sessions.
 */
class IsolatedAuthStorage {
  private filePath: string;
  private cache: Record<string, string> = {};

  constructor(userDataDir: string) {
    this.filePath = path.join(userDataDir, 'cloud-auth-session.json');
    this.load();
  }

  private load(): void {
    try {
      if (!fs.existsSync(this.filePath)) return;
      const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf-8')) as Record<string, string>;
      for (const [k, v] of Object.entries(raw)) {
        if (safeStorage.isEncryptionAvailable()) {
          try {
            this.cache[k] = safeStorage.decryptString(Buffer.from(v, 'base64'));
          } catch {
            // Skip unreadable entry
          }
        } else {
          this.cache[k] = v;
        }
      }
    } catch {
      this.cache = {};
    }
  }

  private persist(): void {
    try {
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(this.cache)) {
        out[k] = safeStorage.isEncryptionAvailable()
          ? safeStorage.encryptString(v).toString('base64')
          : v;
      }
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      fs.writeFileSync(this.filePath, JSON.stringify(out, null, 2), 'utf-8');
    } catch {
      // Ignore persistence error
    }
  }

  getItem(key: string): string | null {
    return this.cache[key] ?? null;
  }

  setItem(key: string, value: string): void {
    this.cache[key] = value;
    this.persist();
  }

  removeItem(key: string): void {
    delete this.cache[key];
    this.persist();
  }
}

export class CloudSyncManager {
  private store: BrowserStore;
  private onStateChanged: () => void;
  private onFocusAppWindow: () => void;
  private supabase: SupabaseClient | null = null;
  private configured = false;
  private status: SyncStatus = 'signed-out';
  private account: CloudSyncAccount | null = null;
  private lastSyncedAt: number | null = null;
  private lastError: string | null = null;
  private pendingChanges = 0;
  private passphraseFile: string;
  private syncPassphrase: string | null = null;
  private syncTimer: NodeJS.Timeout | null = null;
  private periodicTimer: NodeJS.Timeout | null = null;
  private oauthServer: http.Server | null = null;

  constructor(
    store: BrowserStore,
    onStateChanged: () => void,
    onFocusAppWindow: () => void
  ) {
    this.store = store;
    this.onStateChanged = onStateChanged;
    this.onFocusAppWindow = onFocusAppWindow;
    this.passphraseFile = path.join(app.getPath('userData'), 'cloud-sync-passphrase.enc');
    this.loadPassphrase();
  }

  async init(): Promise<void> {
    loadDotEnvIfPresent();
    await _sodium.ready;

    const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
    const anonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
    if (!url || !anonKey) {
      this.configured = false;
      this.status = 'signed-out';
      return;
    }

    this.configured = true;
    const storage = new IsolatedAuthStorage(app.getPath('userData'));
    this.supabase = createClient(url, anonKey, {
      auth: {
        storage,
        flowType: 'pkce',
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false
      }
    });

    this.supabase.auth.onAuthStateChange((_event, session) => {
      this.applySession(session);
      this.onStateChanged();
    });

    const { data } = await this.supabase.auth.getSession();
    this.applySession(data.session);

    if (this.periodicTimer) clearInterval(this.periodicTimer);
    this.periodicTimer = setInterval(() => {
      if (this.account && this.syncPassphrase) {
        this.syncNow().catch(() => {});
      }
    }, 90_000);
    this.periodicTimer.unref();

    if (this.account && this.syncPassphrase) {
      this.syncNow().catch(() => {});
    }
  }

  private loadPassphrase(): void {
    try {
      if (!fs.existsSync(this.passphraseFile)) return;
      const raw = fs.readFileSync(this.passphraseFile, 'utf-8').trim();
      if (!raw) return;
      this.syncPassphrase = safeStorage.isEncryptionAvailable()
        ? safeStorage.decryptString(Buffer.from(raw, 'base64'))
        : raw;
    } catch {
      this.syncPassphrase = null;
    }
  }

  setEncryptionPassphrase(passphrase: string): { ok: boolean; error?: string } {
    const clean = passphrase.trim();
    if (clean.length < 6) {
      return { ok: false, error: 'Sync Passphrase must be at least 6 characters.' };
    }
    this.syncPassphrase = clean;
    try {
      const encoded = safeStorage.isEncryptionAvailable()
        ? safeStorage.encryptString(clean).toString('base64')
        : clean;
      fs.mkdirSync(path.dirname(this.passphraseFile), { recursive: true });
      fs.writeFileSync(this.passphraseFile, encoded, 'utf-8');
    } catch {
      // Non-fatal; kept in memory
    }
    this.lastError = null;
    this.onStateChanged();
    if (this.account) {
      this.syncNow().catch(() => {});
    }
    return { ok: true };
  }

  private applySession(session: Session | null): void {
    if (!session?.user) {
      this.account = null;
      this.status = 'signed-out';
      return;
    }
    const user: User = session.user;
    const rawProvider = (user.app_metadata?.provider as string) || 'email';
    const provider: CloudAuthProvider =
      rawProvider === 'google' || rawProvider === 'apple' ? rawProvider : 'email';
    const email = user.email ?? null;
    const displayName =
      (user.user_metadata?.full_name as string) ||
      (user.user_metadata?.name as string) ||
      (email ? email.split('@')[0] : 'Browser User');

    this.account = {
      userId: user.id,
      email,
      displayName,
      avatarUrl: (user.user_metadata?.avatar_url as string) || null,
      provider,
      isPrivateRelay: Boolean(email?.toLowerCase().endsWith('@privaterelay.appleid.com')),
      signedInAt: Date.now()
    };
    if (this.status === 'signed-out') {
      this.status = 'idle';
    }
  }

  getState(): CloudSyncState {
    return {
      configured: this.configured,
      status: this.status,
      account: this.account,
      hasEncryptionPassphrase: Boolean(this.syncPassphrase),
      lastSyncedAt: this.lastSyncedAt,
      lastError: this.lastError,
      pendingChanges: this.pendingChanges
    };
  }

  notifyLocalMutation(): void {
    this.pendingChanges += 1;
    if (!this.account || !this.syncPassphrase) return;
    if (this.syncTimer) clearTimeout(this.syncTimer);
    this.syncTimer = setTimeout(() => {
      this.syncNow().catch(() => {});
    }, 4000);
  }

  async signInWithEmail(email: string, password: string): Promise<{ ok: boolean; error?: string }> {
    if (!this.supabase) return { ok: false, error: 'Supabase is not configured (.env missing).' };
    const { data, error } = await this.supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) return { ok: false, error: error.message };
    this.applySession(data.session);
    this.lastError = null;
    this.onStateChanged();
    if (this.syncPassphrase) {
      this.syncNow().catch(() => {});
    }
    return { ok: true };
  }

  async signUpWithEmail(
    email: string,
    password: string,
    displayName?: string
  ): Promise<{ ok: boolean; error?: string; needsConfirmation?: boolean }> {
    if (!this.supabase) return { ok: false, error: 'Supabase is not configured (.env missing).' };
    const { data, error } = await this.supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: displayName?.trim() ? { full_name: displayName.trim() } : undefined
      }
    });
    if (error) return { ok: false, error: error.message };
    this.applySession(data.session);
    this.lastError = null;
    this.onStateChanged();
    return { ok: true, needsConfirmation: !data.session };
  }

  /**
   * Desktop OAuth using system browser + loopback HTTP callback server
   * so Google & Apple OAuth are never blocked by embedded webview restrictions.
   */
  async signInWithOAuth(provider: 'google' | 'apple'): Promise<{ ok: boolean; error?: string }> {
    if (!this.supabase) return { ok: false, error: 'Supabase is not configured (.env missing).' };

    if (this.oauthServer) {
      try {
        this.oauthServer.close();
      } catch {
        // Ignore
      }
      this.oauthServer = null;
    }

    return new Promise((resolve) => {
      let settled = false;
      const finish = (res: { ok: boolean; error?: string }) => {
        if (settled) return;
        settled = true;
        resolve(res);
      };

      const server = http.createServer(async (req, res) => {
        try {
          const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
          if (reqUrl.pathname !== '/auth/callback') {
            res.writeHead(404);
            res.end('Not found');
            return;
          }
          const code = reqUrl.searchParams.get('code');
          const errDesc = reqUrl.searchParams.get('error_description') || reqUrl.searchParams.get('error');

          if (errDesc) {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end('<h3>Sign-in failed</h3><p>You can close this window and return to .BROWSER.</p>');
            server.close();
            this.oauthServer = null;
            finish({ ok: false, error: errDesc });
            return;
          }

          if (!code) {
            res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end('<h3>Missing authorization code</h3>');
            return;
          }

          const { data, error } = await this.supabase!.auth.exchangeCodeForSession(code);
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(
            '<body style="font-family:sans-serif;background:#0b1020;color:#fff;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;">' +
              '<div style="text-align:center;"><h2>Signed in to .BROWSER</h2><p>You can close this tab and return to the app.</p></div>' +
            '</body>'
          );
          server.close();
          this.oauthServer = null;

          if (error) {
            finish({ ok: false, error: error.message });
            return;
          }

          this.applySession(data.session);
          this.lastError = null;
          this.onStateChanged();
          this.onFocusAppWindow();
          if (this.syncPassphrase) {
            this.syncNow().catch(() => {});
          }
          finish({ ok: true });
        } catch (err) {
          finish({ ok: false, error: (err as Error).message || 'OAuth callback error' });
        }
      });

      this.oauthServer = server;
      server.listen(0, '127.0.0.1', async () => {
        const addr = server.address();
        const port = typeof addr === 'object' && addr ? addr.port : 0;
        const redirectTo = `http://127.0.0.1:${port}/auth/callback`;

        const { data, error } = await this.supabase!.auth.signInWithOAuth({
          provider,
          options: {
            redirectTo,
            skipBrowserRedirect: true
          }
        });

        if (error || !data?.url) {
          server.close();
          this.oauthServer = null;
          finish({ ok: false, error: error?.message || 'Failed to start OAuth flow.' });
          return;
        }

        await shell.openExternal(data.url);
      });

      // Timeout after 3 minutes if user abandons browser login
      setTimeout(() => {
        if (!settled) {
          try {
            server.close();
          } catch {
            // Ignore
          }
          this.oauthServer = null;
          finish({ ok: false, error: 'OAuth sign-in timed out.' });
        }
      }, 180_000).unref();
    });
  }

  async handleDeepLinkCallback(rawUrl: string): Promise<void> {
    if (!this.supabase) return;
    try {
      const parsed = new URL(rawUrl);
      const code = parsed.searchParams.get('code');
      if (!code) return;
      const { data, error } = await this.supabase.auth.exchangeCodeForSession(code);
      if (error) {
        this.lastError = error.message;
        this.onStateChanged();
        return;
      }
      this.applySession(data.session);
      this.lastError = null;
      this.onStateChanged();
      this.onFocusAppWindow();
      if (this.syncPassphrase) {
        this.syncNow().catch(() => {});
      }
    } catch {
      // Ignore malformed deep link
    }
  }

  async signOut(): Promise<void> {
    if (this.syncTimer) {
      clearTimeout(this.syncTimer);
      this.syncTimer = null;
    }
    if (this.supabase) {
      await this.supabase.auth.signOut().catch(() => {});
    }
    this.account = null;
    this.status = 'signed-out';
    this.lastError = null;
    this.onStateChanged();
  }

  private deriveZeroKnowledgeKey(userId: string, passphrase: string): Uint8Array {
    // 16-byte deterministic salt bound to the immutable user UUID so any device derives the exact same key
    const salt = _sodium.crypto_generichash(16, `RETINAX_ZK_SYNC_V1:${userId}`, null);
    return _sodium.crypto_pwhash(
      32,
      passphrase,
      salt,
      ARGON2_OPSLIMIT,
      ARGON2_MEMLIMIT,
      _sodium.crypto_pwhash_ALG_ARGON2ID13
    );
  }

  private encryptPayload(userId: string, passphrase: string, payload: SyncPayloadPlain): EncryptedSyncEnvelope {
    const key = this.deriveZeroKnowledgeKey(userId, passphrase);
    const nonce = _sodium.randombytes_buf(24);
    const plainBytes = Buffer.from(JSON.stringify(payload), 'utf-8');
    try {
      const cipher = _sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(
        plainBytes,
        Buffer.from(userId, 'utf-8'),
        null,
        nonce,
        key
      );
      return {
        v: 1,
        alg: 'xchacha20poly1305-argon2id',
        nonceB64: Buffer.from(nonce).toString('base64'),
        ciphertextB64: Buffer.from(cipher).toString('base64')
      };
    } finally {
      _sodium.memzero(key);
      _sodium.memzero(plainBytes);
    }
  }

  private decryptPayload(userId: string, passphrase: string, env: EncryptedSyncEnvelope): SyncPayloadPlain {
    const key = this.deriveZeroKnowledgeKey(userId, passphrase);
    const nonce = Buffer.from(env.nonceB64, 'base64');
    const cipher = Buffer.from(env.ciphertextB64, 'base64');
    let plain: Uint8Array | null = null;
    try {
      plain = _sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(
        null,
        cipher,
        Buffer.from(userId, 'utf-8'),
        nonce,
        key
      );
      return JSON.parse(Buffer.from(plain).toString('utf-8')) as SyncPayloadPlain;
    } finally {
      _sodium.memzero(key);
      if (plain) _sodium.memzero(plain);
    }
  }

  private mergeByLww<T extends { id: string; updatedAt?: number; createdAt?: number; savedAt?: number }>(
    localItems: T[],
    remoteItems: T[],
    tombstones: Map<string, number>
  ): T[] {
    const map = new Map<string, T>();
    const stampOf = (item: T) => item.updatedAt ?? item.createdAt ?? item.savedAt ?? 0;

    for (const item of [...remoteItems, ...localItems]) {
      const deletedAt = tombstones.get(item.id) ?? 0;
      const itemStamp = stampOf(item);
      if (deletedAt > 0 && deletedAt >= itemStamp) continue;
      const existing = map.get(item.id);
      if (!existing || itemStamp >= stampOf(existing)) {
        map.set(item.id, item);
      }
    }
    return Array.from(map.values());
  }

  async syncNow(): Promise<{ ok: boolean; error?: string }> {
    if (!this.supabase || !this.account) {
      return { ok: false, error: 'Not signed in.' };
    }
    if (!this.syncPassphrase) {
      this.status = 'error';
      this.lastError = 'Set your Zero-Knowledge Sync Passphrase to encrypt & sync data.';
      this.onStateChanged();
      return { ok: false, error: this.lastError };
    }

    this.status = 'syncing';
    this.lastError = null;
    this.onStateChanged();

    try {
      const userId = this.account.userId;
      const { data: remoteRow, error: fetchErr } = await this.supabase
        .from(SYNC_TABLE)
        .select('encrypted_payload, updated_at')
        .eq('user_id', userId)
        .maybeSingle();

      if (fetchErr) {
        const isNetwork = /fetch|network|enotfound|etimedout/i.test(fetchErr.message);
        this.status = isNetwork ? 'offline' : 'error';
        this.lastError = fetchErr.message;
        this.onStateChanged();
        return { ok: false, error: fetchErr.message };
      }

      const localData = this.store.getData();
      const localFolders = this.store.getResearchFolders();
      let remotePlain: SyncPayloadPlain | null = null;

      if (remoteRow?.encrypted_payload) {
        try {
          remotePlain = this.decryptPayload(
            userId,
            this.syncPassphrase,
            remoteRow.encrypted_payload as EncryptedSyncEnvelope
          );
        } catch {
          this.status = 'error';
          this.lastError = 'Incorrect Zero-Knowledge Sync Passphrase for remote vault.';
          this.onStateChanged();
          return { ok: false, error: this.lastError };
        }
      }

      // Merge tombstones (latest deletedAt per entityType+id)
      const combinedTombstones = [...(localData.deletedRecords ?? []), ...(remotePlain?.deletedRecords ?? [])];
      const tombstoneMap = new Map<string, SyncTombstone>();
      for (const t of combinedTombstones) {
        const key = `${t.entityType}:${t.id}`;
        const prev = tombstoneMap.get(key);
        if (!prev || t.deletedAt > prev.deletedAt) {
          tombstoneMap.set(key, t);
        }
      }
      const mergedTombstones = Array.from(tombstoneMap.values()).slice(-500);

      const getTombstoneIndex = (entityType: SyncTombstone['entityType']) => {
        const m = new Map<string, number>();
        for (const t of mergedTombstones) {
          if (t.entityType === entityType) m.set(t.id, t.deletedAt);
        }
        return m;
      };

      const mergedBookmarks = this.mergeByLww(
        localData.bookmarks,
        remotePlain?.bookmarks ?? [],
        getTombstoneIndex('bookmark')
      );

      const mergedOffline = this.mergeByLww(
        localData.offlinePages,
        remotePlain?.offlinePages ?? [],
        getTombstoneIndex('offlinePage')
      );

      const folderTombstones = getTombstoneIndex('researchFolder');
      const clipTombstones = getTombstoneIndex('researchClip');
      const rawMergedFolders = this.mergeByLww(
        localFolders,
        remotePlain?.researchFolders ?? [],
        folderTombstones
      );
      const mergedFolders: ResearchFolder[] = rawMergedFolders.map((folder) => {
        const localCounterpart = localFolders.find((f) => f.id === folder.id);
        const remoteCounterpart = remotePlain?.researchFolders.find((f) => f.id === folder.id);
        const mergedClips: ResearchClip[] = this.mergeByLww(
          localCounterpart?.clips ?? [],
          remoteCounterpart?.clips ?? [],
          clipTombstones
        );
        return { ...folder, clips: mergedClips };
      });

      const localSettingsStamp = localData.settingsUpdatedAt ?? 0;
      const remoteSettingsStamp = remotePlain?.settingsUpdatedAt ?? 0;
      const winningSettings =
        remotePlain?.settings && remoteSettingsStamp > localSettingsStamp
          ? remotePlain.settings
          : { ...localData.settings, defaultDownloadPath: undefined };
      const winningSettingsStamp = Math.max(localSettingsStamp, remoteSettingsStamp);

      this.store.applyRemoteSyncMerge({
        bookmarks: mergedBookmarks,
        researchFolders: mergedFolders,
        offlinePages: mergedOffline,
        deletedRecords: mergedTombstones,
        settings: winningSettings,
        settingsUpdatedAt: winningSettingsStamp
      });

      const nextPlain: SyncPayloadPlain = {
        updatedAt: Date.now(),
        bookmarks: mergedBookmarks,
        researchFolders: mergedFolders,
        offlinePages: mergedOffline,
        deletedRecords: mergedTombstones,
        privacyStats: localData.privacyStats,
        settings: winningSettings,
        settingsUpdatedAt: winningSettingsStamp
      };

      const encrypted = this.encryptPayload(userId, this.syncPassphrase, nextPlain);
      const { error: upsertErr } = await this.supabase.from(SYNC_TABLE).upsert(
        {
          user_id: userId,
          encrypted_payload: encrypted,
          updated_at: new Date().toISOString()
        },
        { onConflict: 'user_id' }
      );

      if (upsertErr) {
        this.status = 'error';
        this.lastError = upsertErr.message;
        this.onStateChanged();
        return { ok: false, error: upsertErr.message };
      }

      this.status = 'idle';
      this.lastSyncedAt = Date.now();
      this.pendingChanges = 0;
      this.lastError = null;
      this.onStateChanged();
      return { ok: true };
    } catch (err) {
      const msg = (err as Error).message || 'Sync failed.';
      this.status = /fetch|network/i.test(msg) ? 'offline' : 'error';
      this.lastError = msg;
      this.onStateChanged();
      return { ok: false, error: msg };
    }
  }
}
