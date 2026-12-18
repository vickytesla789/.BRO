# .BROWSER Cloud Profile Auth & Zero-Knowledge Sync Setup Guide

This guide configures **Supabase Auth (Google, Apple, Email)** + **Zero-Knowledge Encrypted Sync** for `.BROWSER`.

---

## 1. Create Supabase Project & Database Table

1. Create a new project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** and run the contents of [`supabase/schema.sql`](./supabase/schema.sql).
   - This creates `public.browser_sync_vault` keyed strictly by immutable `user_id uuid` (`auth.users.id`) and enables **Row-Level Security (RLS)** so users can only read/write their own rows.
3. Copy `.env.example` to `.env` in the project root and set:
   ```env
   SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
   ```
4. In **Supabase Dashboard → Authentication → URL Configuration**:
   - Add Redirect URLs:
     - `http://127.0.0.1:*/auth/callback`
     - `retinax://auth/callback`

---

## 2. Configure Google OAuth (Google Cloud Console)

1. Go to [Google Cloud Console](https://console.cloud.google.com/) → **APIs & Services → OAuth consent screen**:
   - Choose **External**, fill in App Name (`.BROWSER`), support email, and save.
2. Go to **Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Web application** (Supabase exchanges the code server-side).
   - Authorized redirect URI:
     ```
     https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback
     ```
3. Copy the **Client ID** and **Client Secret**.
4. In **Supabase Dashboard → Authentication → Providers → Google**:
   - Enable **Google**, paste the Client ID & Client Secret, and save.

---

## 3. Configure Apple Sign-In (Apple Developer Portal)

1. Go to [Apple Developer Portal](https://developer.apple.com/account/) → **Certificates, Identifiers & Profiles**:
2. Register an **App ID** (if you don't have one) and enable **Sign in with Apple**.
3. Create a **Services ID** (e.g., `com.retinax.browser.auth`), enable **Sign in with Apple**, and click **Configure**:
   - Primary App ID: select your App ID.
   - Domains and Subdomains: `YOUR_PROJECT_REF.supabase.co`
   - Return URLs:
     ```
     https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback
     ```
4. Go to **Keys → Create a Key**, enable **Sign in with Apple**, download the `.p8` private key, and note the **Key ID** and **Team ID**.
5. In **Supabase Dashboard → Authentication → Providers → Apple**:
   - Enable **Apple**, enter the **Services ID** (as Client ID), **Team ID**, **Key ID**, and paste the `.p8` key contents (or generate the client secret JWT per Supabase docs).
6. **Hide My Email Support**: `.BROWSER` keys all synced data strictly by the immutable Supabase `user.id` UUID, so users who choose Apple's private relay (`@privaterelay.appleid.com`) keep their profile and synced data intact across devices.

---

## 4. Security & Zero-Knowledge Sync Architecture

- **Desktop OAuth Loopback**: OAuth opens in the user's system browser and returns via an ephemeral `http://127.0.0.1:<port>/auth/callback` PKCE server, avoiding Google/Apple embedded-webview blocks.
- **Session Isolation**: Auth tokens are stored in `cloud-auth-session.json` encrypted with Electron `safeStorage` (DPAPI/Keychain), completely isolated from browser tab cookies/sessions.
- **Zero-Knowledge Client Encryption**: Before upload, bookmarks, Research Vault folders/clips, offline library metadata, and preferences are encrypted locally with **XChaCha20-Poly1305** using a 256-bit key derived from your **Sync Passphrase** via **Argon2id** + deterministic salt bound to `user_id`.
