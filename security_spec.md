# EVO STUDY Firestore Security Specification

## 1. Data Invariants
- `profiles/{userId}`: Only the owning authenticated user or an `ADMIN` may read PII (`email`). Students cannot self-assign `role` (`MODERATOR` / `ADMIN`) or `plan: 'PREMIUM'`. Upgrading `plan` to `PREMIUM_DEMO` requires either `isAdmin()` or an atomic batch activating an `APPROVED`, unexpired, unused `demoRequests` record matching the caller's verified email.
- `leaderboard/{userId}`: Contains zero PII (`email` forbidden). Readable by signed-in users; writable only by the owner (`userId == request.auth.uid`) or `ADMIN`.
- `demoRequests/{requestId}`: Publicly creatable only with `status == 'PENDING'` and null approval fields. Readable and listable only by `ADMIN` or by a verified user querying their own `email`. Only `ADMIN` can approve or reject; the matching verified user may atomically mark `usedAt` and `usedByUid` once.
- `subjects`, `tasks`, `flashcardDecks`, `flashcards`, `studySessions`, `activityLogs`, `backups`: Strictly scoped by `userId == request.auth.uid` (and `isAdmin()` read/audit if needed). `tasks` with `subjectId` verify the referenced subject exists and belongs to the same user; `flashcards` verify the parent `deckId` belongs to the user.
- `templates/{templateId}`: Approved public templates are readable by signed-in users; private or pending templates are readable only by `authorId`, `MODERATOR`, or `ADMIN`. Only `MODERATOR` or `ADMIN` may change `moderationStatus`.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. Self-escalation on `profiles/{uid}` create with `role: "ADMIN"` or `plan: "PREMIUM"`.
2. Shadow field injection (`isSuperAdmin: true`) on `profiles/{uid}` update.
3. Unverified email user writing `subjects` (`request.auth.token.email_verified == false`).
4. Cross-user PII `get` or `list` on `profiles` by a `STUDENT`.
5. Activating another user's `demoRequests` document (`email != request.auth.token.email`).
6. Creating a `demoRequests` document with `status: "APPROVED"` or pre-populated `activationCode`.
7. Creating a `tasks` document referencing a `subjectId` owned by another user.
8. Creating a `flashcards` document referencing a `deckId` owned by another user.
9. Injecting a 1.5KB string into document ID (`isValidId` failure) or `title` (> maxLength).
10. Spoofing `createdAt` with a client timestamp instead of `request.time`.
11. Unscoped `list` query on `tasks` without `where('userId', '==', uid)`.
12. `STUDENT` updating `templates/{id}` to set `moderationStatus: "APPROVED"`.
