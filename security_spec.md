# EventFlow Firestore Security Specification

## 1. Data Invariants
1. **Identity & PII Isolation**: A user profile in `/users/{userId}` may only be read, created, or updated by `request.auth.uid == userId` with a verified email (`request.auth.token.email_verified == true`). No user can list or read another user's profile.
2. **Event Ownership**: Every `/events/{eventId}` document must carry `ownerId == request.auth.uid` on creation and preserve `ownerId` immutably on updates.
3. **Master Gate Enforcement**: Every subcollection under `/events/{eventId}/...` (plans, venues, catering, budgetItems, scheduleItems, tasks, risks, researchSources, weatherSnapshots, agentRuns, assistantMessages) verifies via `get(/databases/$(database)/documents/events/$(eventId)).data.ownerId == request.auth.uid` on `get`, `create`, `update`, and `delete`, and requires `resource.data.ownerId == request.auth.uid` on `list`.
4. **Immutable Provenance & Temporal Integrity**: `createdAt` must equal `request.time` on `create` and remain unchanged on `update`; `updatedAt` must equal `request.time` on both `create` and `update`.
5. **Path & Size Bounds**: Every document ID path variable matches `^[a-zA-Z0-9_\-]+$` with length <= 128, and every string and array field enforces explicit size caps.
6. **Public Event Split & Registration Integrity**: `/publicEvents/{eventId}` exposes only non-PII event summary details and live `registeredCount` seat counters. Participant PII in `/events/{eventId}/registrations/{registrationId}` can only be read or listed by the event owner or the original submitter (`submittedByUid`), and creating a registration atomically verifies seat capacity (`registeredCount < participantCount`), enforces `getAfter` seat counter increment (`+1`), and creates a non-PII `/events/{eventId}/registrationLocks/{lockId}` keyed by normalized email hash to prevent duplicate `(eventId, email)` registrations.

## 2. Adversarial "Dirty Dozen" Attack Payloads
1. **Identity Spoofing on Event Create**: Creating `/events/evt_1` with `ownerId: "victim_uid"` while authenticated as `attacker_uid`. Expected: `PERMISSION_DENIED`.
2. **Shadow Field Injection**: Creating `/events/evt_2` with valid fields plus undeclared ghost field `isVerifiedAdmin: true`. Expected: `PERMISSION_DENIED`.
3. **Path ID Poisoning**: Attempting `get` or `create` on `/events/invalid$id..slash/tasks/t1`. Expected: `PERMISSION_DENIED`.
4. **Cross-Tenant Subcollection Read**: Attacker reads `/events/victim_evt/budgetItems/b1` where parent event `ownerId != attacker_uid`. Expected: `PERMISSION_DENIED`.
5. **Blanket List Query Scraping**: Attacker runs `collection(db, 'events')` without filtering by `ownerId == attacker_uid`. Expected: `PERMISSION_DENIED`.
6. **PII Leakage on `/users`**: Attacker reads `/users/victim_uid`. Expected: `PERMISSION_DENIED`.
7. **Unverified Email Write**: Authenticated user with `email_verified: false` tries to create an event. Expected: `PERMISSION_DENIED`.
8. **Immutable Field Tampering**: Owner updates `/events/evt_1` attempting to reassign `ownerId` or forge `createdAt`. Expected: `PERMISSION_DENIED`.
9. **Update Value Poisoning**: Owner updates `/events/evt_1/tasks/t1` setting `status: "hacked_status"` or a 10KB `title`. Expected: `PERMISSION_DENIED`.
10. **Unbounded Array Bomb**: Owner creates `/events/evt_1/plans/p1` with 100 items in `assumptions`. Expected: `PERMISSION_DENIED`.
11. **Client Timestamp Forgery**: Creating a record with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`. Expected: `PERMISSION_DENIED`.
12. **Orphan Subcollection Write**: Creating `/events/nonexistent_evt/tasks/t1` without a valid parent event owned by the caller. Expected: `PERMISSION_DENIED`.
