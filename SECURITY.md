# Security Audit & Pentest Report — Semarang Cell Hub

- **Audit Date**: 2026-12-01
- **Scope**: Full codebase OWASP Top 10 audit, dependency audit (`npm audit`), and Cloud Firestore Security Rules Red Team assessment (`firestore.rules`).

---

## Audit Log

| Date | Scope | Result |
| --- | --- | --- |
| 2026-12-01 | Full OWASP + Firestore Rules Audit | Critical & Major architectural/access-control risks identified (no server auth on Firebase/R2 endpoints, Stored XSS surface on `/api/r2/upload`) |

---

## 1. Firestore Security Rules Audit (`firestore.rules`)

**Score: `1 / 5` (Critical)**

### Findings Summary

| Check | Severity | Issue | Recommendation |
| --- | --- | --- | --- |
| Unauthenticated Read Access (PII & Business Data) | **Critical** | `stok` (`firestore.rules#L97-L100`) and `allHistory` (`firestore.rules#L105-L108`) allow `allow read: if true;`. Anyone with the public `projectId` (`konten-semarang`) can read daily revenue metrics (`cash`, `transfer_bca`, `transfer_bri`, `debit`, `total_payment`), salesperson names (`user`), and store stock counts directly via Firestore SDK/REST without passing `StoreSecurityGate`. | Enable Firebase Authentication (e.g., Email/Password for store staff with verified claims/allowlist) and gate `read` behind `request.auth != null`. |
| Unauthenticated Create/Update/Delete | **Critical** | `contents` (`firestore.rules#L72-L76`) and `prompt_templates` (`firestore.rules#L89-L92`) permit `allow create, update` and `allow delete: if true;` without `request.auth`. Any unauthenticated internet caller can delete all planner records or poison `prompt_templates/content_prompt`. | Require `request.auth != null` (and team role claim) for all `create`, `update`, and `delete` rules across `contents` and `prompt_templates`. |
| Schema Pollution / Update Bypass (`contents`) | **Major** | `isValidContent(data)` (`firestore.rules#L53-L69`) uses `data.keys().hasAll(...)` without `hasOnly(...)`. An attacker can inject arbitrary extra properties/nested payloads on `create` or `update` (storage exhaustion), omit `id == contentId`, pass negative/zero `no`, and mutate `createdAt` on `update`. | Add `hasOnly(...)` allowlist, validate `data.no > 0`, enforce `data.id == contentId`, and freeze immutable `createdAt` on `update` (`!('createdAt' in request.resource.data) || request.resource.data.createdAt == resource.data.createdAt`). |
| Unauthenticated `prompt_templates` Delete & Poisoning | **Moderate** | While `isValidPromptTemplate` validates `hasOnly`, `id == templateId`, and `1..50000` chars, `allow delete: if true` and auth-free `create`/`update` leave shared AI system prompt templates exposed to external tampering. | Restrict writes and deletes to authenticated staff accounts and validate `updatedAt` freshness or server-side workflow. |

---

## 2. Application & Infrastructure Security Audit (OWASP Top 10)

### 🔴 Critical Findings

1. **Client-Side Only Password Gate & Hardcoded Secret (OWASP A01 / A07 — Broken Access Control / Identification Failure)**
   - **Location**: `src/components/StoreSecurityGate.tsx#L9-L44`, `#L75-L78`
   - **Details**: The access password (`"Semarang01@"`) is hardcoded in client JavaScript (`ACCESS_PASSWORD`), verified client-side, and stored as a boolean in `sessionStorage`. Any visitor can extract the password from the public JS bundle or bypass the gate by directly querying Firestore.
   - **Fix**: Replace client passcode gating with Firebase Auth (or server-verified `HttpOnly` signed session cookie via Next.js Middleware/API Route) and enforce authorization in `firestore.rules`.

2. **Unauthenticated File Upload & Same-Origin Stored XSS via `/api/r2/upload` (OWASP A01 / A03 / A04)**
   - **Location**: `src/app/api/r2/upload/route.ts#L5-L62`, `src/app/r2/[...path]/route.ts#L6-L71`
   - **Details**:
     - `POST /api/r2/upload` has **no authentication** and **no rate limit or file-size limit** (`file.arrayBuffer()` buffers unbounded files in memory), allowing arbitrary bucket fill/cost abuse and overwriting existing files (`${cleanSku}_${index}.${ext}`).
     - It trusts client-supplied `file.type` and arbitrary filename extensions without an allowlist, and `/r2/[...path]` reflects stored `Content-Type` headers without `X-Content-Type-Options: nosniff`. Uploading an `.svg` (`image/svg+xml`) or `.html` payload executes JavaScript on the app's own origin (Same-Origin Stored XSS).
     - `route.ts#L58` returns raw `err?.message` to callers.
   - **Fix**:
     - Require authenticated session verification on `POST /api/r2/upload`.
     - Enforce a strict MIME + extension allowlist (`image/jpeg`, `image/png`, `image/webp`, `image/gif` — explicitly disallow `svg`/`html`) verified via magic bytes, and enforce max size (e.g., 5–10 MB).
     - Set `X-Content-Type-Options: nosniff` and safe `Content-Security-Policy: sandbox` on `/r2/[...path]` responses, and sanitize error responses.

3. **Unrestricted Key Fallback & Prefix Escape on R2 Proxy `/r2/[...path]` (OWASP A01)**
   - **Location**: `src/app/r2/[...path]/route.ts#L16-L45`
   - **Details**: `candidateKeys` falls back from `tocco_esc/${rawPath}` to unprefixed `rawPath`, allowing unauthenticated callers to read any arbitrary object key in the R2 bucket (`adistianr2`), and lacks path segment traversal validation (`..`, null bytes).
   - **Fix**: Restrict reads strictly to sanitized keys inside `tocco_esc/` (`!rawPath.includes("..")` and validate allowed filename characters) and remove the root-bucket fallback if unprefixed objects are private.

### 🟡 Warnings / Moderate Findings

4. **CSV Formula Injection (CWE-1236)**
   - **Location**: `src/lib/csvHelper.ts#L101-L127`
   - **Details**: `contentItemsToCSV` escapes quotes and delimiters but does not neutralize cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` when opened in Excel/Google Sheets.
   - **Fix**: Prefix values starting with formula characters using `'`.

5. **Missing HTTP Security Headers (`next.config.ts`)**
   - **Location**: `next.config.ts`
   - **Details**: No `headers()` configuration is present for `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` / `frame-ancestors`, `Referrer-Policy`, or baseline `Content-Security-Policy`.
   - **Fix**: Configure security headers via `next.config.ts` `headers()`.

6. **Raw Prop Interpolation in Exported SVG (`src/lib/posterIcons.tsx#L186`)**
   - **Location**: `src/lib/posterIcons.tsx#L141, #L186`
   - **Details**: React rendering (`renderPosterIcon`) uses `dangerouslySetInnerHTML` with static `POSTER_ICONS` lookup only (safe). However, `buildCombinedSvgRow` interpolates unescaped `item.icon` directly into the generated SVG `id` attribute (`id="icon-${item.icon}-${idx + 1}"`) before writing HTML/SVG to clipboard.
   - **Fix**: Use the normalized key `norm` from `normalizePosterIconKey(item.icon)` instead of raw `item.icon`.

7. **Dependency Vulnerabilities (`npm audit`)**
   - `npm audit` reported **12 vulnerabilities** (`1 critical`, `4 high`, `7 moderate`):
     - **Runtime/Transitive**: `firebase@13.1.0` -> `@firebase/firestore` -> `@grpc/grpc-js <=1.13.5` (`high`, GHSA-m9gg-hp2v-232j / CWE-295 certificate auth edge case in Node gRPC transport).
     - **Dev/Tooling**: `cross-spawn@7.0.6` (`critical`) and `minimatch` (`moderate`) via `eslint@9.39.5` / `eslint-config-next`.
   - **Fix**: Track `firebase` SDK updates for patched `@grpc/grpc-js` (>=1.13.6) and keep dev tooling updated safely via `npm audit`.

### 🟢 Passed Controls

- **Server Secrets Hygiene**: Cloudflare R2 credentials (`R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`) exist only in server-side `src/lib/r2.ts` via `process.env`; `.env*` is excluded by `.gitignore` and zero `.env*` files exist in git history.
- **Dangerous Sink Scan**: Zero occurrences of `eval(`, `new Function(`, `document.write(`, direct `innerHTML =`, or raw SQL string concatenation across `src/`.
- **Admin-Only Sales & Stock Collections**: `allHistory` and `stok` block all direct client writes in `firestore.rules` (`allow write: if false`).
