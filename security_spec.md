# Security Specification: Calendário de Férias do Time

## 1. Data Invariants
1. **Default Deny**: Every unmatched path is strictly denied.
2. **Verified Identity**: All authenticated reads and writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **PII Isolation**: Private user emails live strictly in `/users/{userId}` and can only be read or written by the owner or an administrator. Shared calendar views read non-PII profiles from `/teamMembers/{userId}`.
4. **Anti-Privilege-Escalation**: A collaborator creating or updating their own `/teamMembers/{userId}` document cannot set `role` to `'admin'`, cannot modify `vacationBalance`, and cannot deactivate themselves. Only an existing administrator (or verified bootstrap admin) can modify roles, balances, or `/admins/{userId}`.
5. **Vacation Integrity & Terminal Locking**:
   - A collaborator can only create a vacation request with `collaboratorUid == request.auth.uid` and `status == 'pending'`.
   - Collaborators can only edit or delete their own requests while `status == 'pending'`. Once `approved` or `rejected`, collaborators cannot mutate the document.
   - Only administrators can transition `status` to `'approved'` or `'rejected'` or modify other collaborators' requests.
   - `periods` is strictly bounded between 1 and 3 elements, `totalDays` between 1 and 60, and all string fields have explicit `.size()` bounds.
6. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time`, and `createdAt` and `collaboratorUid` are immutable after creation.
7. **Secure List Queries**: No blanket `allow list: if isSignedIn();` and no `get()`/`exists()` inside `allow list` rules.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unverified Email Spoof**: User with `email_verified: false` tries to read `/settings/global` or write `/vacations/{id}` -> `PERMISSION_DENIED`.
2. **Self-Assigned Admin**: Non-admin user creates `/teamMembers/{uid}` with `role: 'admin'` -> `PERMISSION_DENIED`.
3. **Balance Inflation**: Collaborator updates own `/teamMembers/{uid}` to set `vacationBalance: 60` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection (Ghost Field)**: User creates `/vacations/{id}` with extra field `isBypassed: true` -> `PERMISSION_DENIED` (`hasOnly` check).
5. **Identity Spoofing**: Collaborator A creates `/vacations/{id}` with `collaboratorUid: 'userB'` -> `PERMISSION_DENIED`.
6. **Status Shortcutting**: Collaborator creates `/vacations/{id}` with `status: 'approved'` -> `PERMISSION_DENIED`.
7. **Self-Approval Update**: Collaborator updates own pending vacation with `status: 'approved'` -> `PERMISSION_DENIED`.
8. **Terminal State Bypass**: Collaborator attempts to edit their own vacation after it became `'approved'` or `'rejected'` -> `PERMISSION_DENIED`.
9. **Resource Poisoning (Oversized ID / String)**: User sends 1500-char string in `vacationId`, `team`, or `rejectionReason` -> `PERMISSION_DENIED`.
10. **Unbounded Array Attack**: User sends 10 periods in `/vacations/{id}` or 100 teams in `/settings/global` -> `PERMISSION_DENIED`.
11. **PII Leak Attempt**: Collaborator A tries to read `/users/{userB}` -> `PERMISSION_DENIED`.
12. **Client Timestamp Forgery**: User submits `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> `PERMISSION_DENIED`.
