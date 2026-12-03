# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Identity Integrity**: Staff members can only create `users/{userId}` for their own verified `request.auth.uid`, and cannot self-assign `supervisor`, `hr`, or `admin` roles on creation.
2. **Individual User Isolation**: Regular `staff` users can read only their own `/users/{uid}`, `/users/{uid}/private/contact`, `/staff_directory/{uid}`, `/leave_coverage` owned by them, and `/leave_requests` where `applicantUid == uid` (or `substituteUid == uid`). Peer staff profiles, contacts, and leave dates are hidden from regular staff.
3. **PII Isolation**: Sensitive contact details (`email`, `phone`, `lineUserId`) live exclusively in `/users/{userId}/private/contact` and are never readable by peer staff members; list operations on private PII subcollections are strictly denied.
4. **Daily Booking Cap (Max 3 Staff/Day)**: `/daily_leave_counts/{dateIso}` enforces `count >= 0 && count <= 3` in Firestore rules and via atomic `runTransaction` on leave creation, cancellation, review, and admin edits.
5. **Leave Request Workflow Integrity**: Every newly created non-admin leave request must start with `status == 'pending'`, `applicantUid == request.auth.uid`, valid `YYYY-MM-DD` dates, and server timestamp `request.time`.
6. **Terminal State Locking**: Once a leave request reaches `'approved'`, `'rejected'`, or `'cancelled'`, non-admin staff cannot mutate it. Applicants may only transition their own `'pending'` request to `'cancelled'`.
7. **Quota Integrity**: Staff members cannot alter their own `annualQuota`, `annualUsed`, `sickQuota`, `sickUsed`, `personalQuota`, or `personalUsed` counters. Only verified HR, Supervisors, or Admins may adjust leave balances.
8. **Zero-Trust Queries & Server Endpoint RBAC**: Every `allow list` rule enforces ownership or explicit membership in `resource.data.authorizedReviewerUids` (or verified bootstrap admin email) without `get()`/`exists()` O(n) lookups. Server endpoints (`/api/attachments/:filename` and `/api/notify-*`) verify Firebase ID tokens and enforce owner/privileged RBAC checks.

## 2. Adversarial Payloads (Expected: PERMISSION_DENIED / 403)
1. **Privilege Escalation on Signup**: Staff creates `/users/{uid}` with `role: "admin"`.
2. **Self-Quota Tampering**: Staff updates `/users/{uid}` changing `annualQuota` from `10` to `999`.
3. **Role Hijack Update**: Staff updates `/users/{uid}` changing `role` to `"hr"`.
4. **Cross-User PII Read**: Staff A attempts `get` on `/users/{staffB}/private/contact`.
5. **PII Collection Scraping**: Any user attempts `list` on `/users/{uid}/private`.
6. **Cross-User Staff Directory & Coverage Enumeration**: Staff A attempts `get`/`list` on `/staff_directory/{staffB}` or `/leave_coverage` owned by Staff B.
7. **Leave Request Forgery**: Staff A creates `/leave_requests/{id}` with `applicantUid: "{staffB}"`.
8. **Status Shortcutting on Create**: Staff creates `/leave_requests/{id}` directly with `status: "approved"`.
9. **Self-Approval Update**: Staff updates own `/leave_requests/{id}` setting `status: "approved"`.
10. **Terminal State Re-opening**: Staff updates an `'approved'` request back to `'pending'`.
11. **Ghost Field Injection (Shadow Update)**: Payload includes an unapproved field `isVerified: true` or `bypassQuota: true`.
12. **ID Poisoning / Resource Exhaustion**: Writing to a 500-character document ID or injecting a 2MB `reason` string.
13. **Unverified Email Spoofing**: Request with `email_verified == false` attempting to read/write protected records.
14. **Daily Booking Cap Bypass**: Writing `/daily_leave_counts/{date}` with `count: 4` (> 3).
