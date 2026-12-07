# EVO STUDY — Security Specification & Data Invariants

## 1. Data Invariants
1. **Default Deny**: All unmatched Firestore paths deny read and write access (`match /{document=**} { allow read, write: if false; }`).
2. **Email Verification Gate**: Every authenticated write (except unauthenticated creation of `demoRequests` with `PENDING` status and `null` admin fields) requires `request.auth.token.email_verified == true`.
3. **Bootstrap Admin**: Only `reda.elhajji.43@gmail.com` with `email_verified == true` may bootstrap `role: 'ADMIN'` on profile creation or upgrade its own role to `'ADMIN'`. Other accounts always initialize as `role: 'STUDENT'` and `plan: 'FREE'`.
4. **Grades & Study Notes Ownership & Relational Integrity**:
   - A `grade` document requires `userId == request.auth.uid`, valid bounded `score >= 0 && score <= maxScore`, `maxScore > 0 && maxScore <= 1000`, `coefficient >= 0.1 && coefficient <= 50`, optional `assessmentType in ['DS', 'DM', 'TP', 'INTERRO', 'EXAM']`, and a valid `subjectId` referencing a `subjects` document owned by `request.auth.uid`.
   - A `studyNote` document requires `userId == request.auth.uid`, bounded `title` (`1..160`), bounded `content` (`1..25000`), and bounded `tags` array (`size <= 10`, first item `is string` when non-empty).
5. **Tasks, Subjects & Study Sessions**:
   - `subjects` enforce `coefficient >= 0.5 && coefficient <= 20` and `targetAverage >= 0 && targetAverage <= 20`.
   - `tasks` enforce `type in ['HOMEWORK', 'EXAM', 'REVISION', 'PROJECT']` and optional `subjectId` ownership via `existsAfter`/`getAfter`.
   - `studySessions` enforce optional `chapterLabel` (`size <= 140`) and bounded `durationMinutes` (`1..600`).
6. **Payments (Morocco MAD) & Plan Upgrades**:
   - A `payments` document created by a verified user MUST enforce `userId == request.auth.uid`, `userEmail == request.auth.token.email`, `status == 'PENDING_VERIFICATION'`, valid `billingCycle in ['MONTHLY', 'ANNUAL']`, exact valid `amountMad` (`49` for MONTHLY, `390` for ANNUAL), `receiptNumber == null`, `validatedAt == null`, `validatedBy == null`.
   - Only `isAdmin()` can transition `payments/{paymentId}` to `'PAID'` or `'REJECTED'` and upgrade `profiles/{uid}.plan` to `'PREMIUM'`.
7. **PII Isolation**:
   - `profiles`, `payments`, and `demoRequests` are strictly restricted to owner or `ADMIN`. Public `leaderboard` contains only `displayName`, `xp`, `weeklyXp`, `monthlyXp`, and `streak`.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Self-Privilege Escalation**: Creating a profile with `role: 'ADMIN'` from any email other than verified `reda.elhajji.43@gmail.com`.
2. **Unverified Admin Spoof**: Attempting `isAdmin()` operations when `email == 'reda.elhajji.43@gmail.com'` and `email_verified == false`.
3. **Self-Assigned Premium Plan**: Updating own `profiles/{uid}` directly to `plan: 'PREMIUM'` without `isAdmin()`.
4. **Self-Paid Order Forgery**: Creating `payments/{id}` with `status: 'PAID'` or updating own `payments/{id}` to `'PAID'`.
5. **Cross-Tenant Grade Creation**: Creating `grades/{id}` with `subjectId` belonging to another user's `subjects` document.
6. **Impossible Grade Score**: Creating `grades/{id}` with `score: 25, maxScore: 20` or `score: -2`.
7. **Tampered MAD Amount**: Creating `payments/{id}` with `billingCycle: 'ANNUAL'` and `amountMad: 1`.
8. **Shadow Field Injection**: Submitting `isVerified: true` or `adminOverride: true` on any collection (`hasOnly` rejects).
9. **Pre-Approved Demo Request**: Unauthenticated POST to `demoRequests` with `status: 'APPROVED'` or non-null `activationCode`.
10. **Stolen Demo Code Redemption**: User B attempting to activate a code issued to User A's email.
11. **Blanket List Scraping**: Listing `grades`, `tasks`, `studyNotes`, `payments`, or `profiles` without `where('userId', '==', uid)`.
12. **ID Poisoning**: Creating or reading a document with ID exceeding 128 characters or containing `/`.
