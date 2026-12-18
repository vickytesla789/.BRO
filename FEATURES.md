# .BROWSER — Feature Reference

For full architecture and setup details, see [README.md](README.md).

---

## 1. Kattabomman Security Engine (`.rtxvault`)
- **Hardware-Bound Containers (`KTBM`)**: Uses a 92-byte authenticated header (`KTBM` magic, 32-byte `deviceFingerprintTag`, 32-byte `fileSalt`, 24-byte `nonce`) bound as Additional Authenticated Data (AAD).
- **Originating-Device Enforcement**: Constant-time `sodium.memcmp` fingerprint verification rejects `.rtxvault` files copied from another computer with `FINGERPRINT MISMATCH` before decryption.
- **OS Keychain + Argon2id Master PIN**: Seals the 256-bit OS seed via Electron `safeStorage` and optionally combines it with a user Master PIN via `Argon2id` (`opslimit = 3`, `memlimit = 64 MB`).
- **Zero-String Memory Hygiene & Auto-Lock**: PINs are transmitted as UTF-8 `Uint8Array` buffers and wiped via `sodium.memzero()` alongside all temporary keys and plaintext buffers; locks automatically on inactivity, OS sleep/lock-screen, or app quit.
- **Runtime & Build Hardening**: Production DevTools lock, `assertTrustedSender` IPC origin guard, `Object.freeze()` preload bridges, and `@electron/fuses` ASAR integrity validation (`scripts/hardenBuild.ts`).

## 2. Knight Layer (4-Layer Encryption — ON/OFF)
- **Layer 1 — Post-Quantum Hybrid Key Exchange (`X25519 + ML-KEM-768`)**: Protects P2P browser chat and file transfers against classical and "Harvest Now, Decrypt Later" quantum attacks.
- **Layer 2 — Memory-Hard Key Derivation & Key Ratcheting (`Argon2id` + `HKDF-SHA256`)**: Derives single-use ephemeral keys per file, chunk, and message.
- **Layer 3 — Chunked Streaming Encryption (`XChaCha20-Poly1305`)**: Encrypts data in `16 KB` streaming chunks with 192-bit nonces and immediate per-chunk RAM wiping.
- **Layer 4 — Fixed-Size Block Padding**: Pads `.rtxvault` containers to `4 KB`, `64 KB`, or `1 MB` buckets with random noise.

## 3. Privacy, Profiles & Scam Protection
- **User-Specific Browser Lock**: Per-profile PIN/Biometric lock with Old PIN verification, Security Question recovery, escalating lockouts (10-minute lock / 30-minute block), and authenticated Profile Management.
- **Scam & Phishing Website Detector**: Pre-navigation and post-load analyzer detecting typosquatting/lookalike domains, Punycode homographs, raw IP hosts, suspicious redirect chains, user-blocked domains, and non-HTTPS credential/payment forms.
- **User-Specific Blocked Websites**: Block domains from the tab context menu (with confirmation) or manage them under **Settings → Profiles**.
- **Tracker Blocking, HTTPS-Only & Containers**: Isolated session containers with auto-shut timers and Ghost Mode windows.

## 4. Browser Workspace & Navigation
- **Split Screen**: Side-by-side dual `WebContentsView` browsing with a draggable divider and independent URL/navigation state per pane.
- **Search Across Tabs (`Ctrl/Cmd + Shift + F`)**: Glassmorphic command palette fuzzy-searching open tabs by title, URL, and cached page text.
- **Tab Right-Click Context Menu**: Pin/Unpin, Add to Favorite, Move to Container, Mute/Unmute, Open as Ghost Mode, Open in Separate Window, Open in Split Screen, and Block Tab.
- **Voice Navigation**: Microphone toggle using Web Speech API (`webkitSpeechRecognition`) with live transcript feedback mapped to browser actions (`new tab`, `close tab`, `split screen`, `summarize page`, `hide distractions`, `go back`, `go forward`, `open <url/query>`).
- **Hide Distractions (Element Zapper)**: Interactive DOM element picker that outlines hovered elements, hides clicked elements, persists CSS selectors per domain, and supports one-click **Restore Hidden Elements**.

## 5. AI, PDF, Research & Offline Tools
- **AI Summaries**: Collapsible right-hand drawer powered by Gemini API (API key encrypted via `safeStorage`) with structured bullet summaries and follow-up Q&A.
- **Inbuilt PDF Viewer & Editor**: Intercepts `.pdf` URLs and local PDF files using `pdfjs-dist` + `pdf-lib` with zoom, text search, highlight rectangles, freehand drawing, text annotations, and PDF export.
- **Research Vault**: Sidebar folders (`research-vault.json`) for clipping selected quotes via right-click context menu or toolbar button, with one-click Markdown (`.md`) export.
- **Offline Library**: Saves active pages as self-contained `.mhtml` files (`webContents.savePage`) inside `userData/offline-library/` for offline viewing from the Sidebar.
- **Screenshot & Print Tools**: Area, screen, and full-page scrolling capture with annotation editor and multi-format export (`PNG`, `JPG`, `WEBP`, `PDF`), plus live print preview.

## 6. LAN / Wi-Fi B2B Mesh & Community Pool
- **Zero-Config LAN Discovery**: Discovers nearby `.BROWSER` peers on the same Wi-Fi/LAN via mDNS (`_retinax-p2p._tcp.local`) with an extensible `SignalingTransport` interface ready for future WAN (`wss://` + STUN/TURN) support.
- **Ed25519 Verified Identity (`RTX-XXXX-XXXX`)**: Hardware-bound signing keypair stored in `identity.rtxvault`.
- **Encrypted B2B & Community Pool Mesh**: WebRTC `RTCDataChannel` group chat and `16 KB` chunked file sharing with SHA-256 verification and direct export into Kattabomman Vault.
