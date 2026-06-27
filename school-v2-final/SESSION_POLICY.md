# VMPS ERP — Session & Security Policy

## Role-Based Session Expiry

| Role        | Session Duration | Storage       | Idle Timeout | Notes |
|-------------|-----------------|---------------|--------------|-------|
| Admin       | 4 hours         | sessionStorage | 4 hours     | Expires on tab close |
| Principal   | 4 hours         | sessionStorage | 4 hours     | Expires on tab close |
| Accountant  | 4 hours         | sessionStorage | 4 hours     | Expires on tab close |
| Teacher     | 8 hours         | sessionStorage | 8 hours     | Full school day + evening |
| Parent      | **No expiry**   | localStorage  | None         | Persistent across browser close |
| Student     | **No expiry**   | localStorage  | None         | Persistent across browser close |

**Persistent sessions (parent/student):** Token stored in both GAS `CacheService` (6h max, auto-refreshed) AND `PropertiesService` (permanent). On cache miss, `validateSession()` falls back to PropertiesService and restores the cache. The session only ends on explicit logout or account disabling.

**Time-limited sessions:** Token stored only in `CacheService`. Sliding window: every validated request refreshes the TTL. Session ends on tab close (sessionStorage), TTL expiry, password change, or account disabling.

## Payment Correction Window

Accountants can self-correct their own fee transactions **within 10 minutes** of collection — no approval required. The correction is logged in the audit trail. After 10 minutes, a principal/admin approval request is required.

## Portal Load Balancing (Admin)

Admin → ⚖️ Load Balancer → Block student/parent/teacher/accountant portals:
- Instant block with custom message shown to users
- Optional auto-unlock after N minutes (or manual unlock)
- All lock/unlock actions written to Audit Log
- Admin and Principal are **never** lockable
- Use during GAS quota recovery, maintenance, or high-traffic periods

## Security Architecture

- Tokens: UUID v4, never reused
- Passwords: SHA-256 hashed (never stored plaintext)  
- API secret: configurable via GAS ScriptProperties
- Role enforcement: both frontend (UX) AND backend (every request)
- Account disabling: takes effect immediately (next request validation)
- Audit log: every create/update/delete/login/logout/lock action recorded
