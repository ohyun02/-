# Firestore Security Specification (`security_spec.md`)

## 1. Data Invariants
1. **Default Deny**: No Firestore document or collection is readable or writable unless explicitly permitted by a matching rule block.
2. **Lesson Access Control**:
   - Public visitors (unauthenticated or signed-in) may `get` or `list` `/lessons/{lessonId}` ONLY when `resource.data.status == 'published'`.
   - Draft lessons (`status == 'draft'`) may ONLY be read, listed, created, updated, or deleted by verified Admins (`isBootstrappedAdmin()` / `isAdmin()`).
   - Every lesson write must pass `isValidLesson(incoming())`, satisfy `isValidId(lessonId)`, enforce `authorUid == request.auth.uid` on create (and immutability on update), and enforce `serverCreatedAt == request.time` / `serverUpdatedAt == request.time`.
3. **Site Settings Access Control**:
   - `/settings/site` is publicly readable (`get` only, no `list`) and contains non-PII presentation/SEO config.
   - Only verified Admins may create or update `/settings/site`, validated by `isValidSiteSettings(incoming())` with strict key and size bounds and `serverUpdatedAt == request.time`.
4. **Admin Roster Isolation**:
   - `/admins/{adminId}` contains admin emails (PII). Reads are restricted strictly to the owner (`request.auth.uid == adminId`) or bootstrapped admin; writes are restricted to bootstrapped admin (`ohyun9302@gmail.com` with `email_verified == true`).
5. **User Progress Isolation**:
   - `/userProgress/{userId}` is strictly private to `request.auth.uid == userId` (`get`, `create`, `update`, `delete`), with `list` disabled (`false`) and `incoming().userId == request.auth.uid` enforced.

## 2. The "Dirty Dozen" Adversarial Payloads
1. Unauthenticated `create` on `/lessons/evil-lesson` -> `PERMISSION_DENIED`
2. Non-admin verified user `create` on `/lessons/evil-lesson` -> `PERMISSION_DENIED`
3. Unverified email matching admin email (`email_verified: false`) `create` on `/lessons/spoof` -> `PERMISSION_DENIED`
4. Admin `create` on `/lessons/bad` with injected ghost field `{ isAdminOverride: true }` -> `PERMISSION_DENIED`
5. Admin `create` on `/lessons/x` with oversized `id` (> 128 chars or invalid characters like `../evil`) -> `PERMISSION_DENIED`
6. Admin `create` on `/lessons/x` with client-forged `serverCreatedAt` instead of `request.time` -> `PERMISSION_DENIED`
7. Admin `update` on `/lessons/x` attempting to mutate immutable `authorUid` or `serverCreatedAt` -> `PERMISSION_DENIED`
8. Unauthenticated `list` on `/lessons` without `where('status', '==', 'published')` -> `PERMISSION_DENIED`
9. Unauthenticated `get` on `/lessons/draft-1` where `status == 'draft'` -> `PERMISSION_DENIED`
10. Non-admin user `create`/`update` on `/settings/site` -> `PERMISSION_DENIED`
11. Authenticated user A `get`/`update` on `/userProgress/userB` -> `PERMISSION_DENIED`
12. Authenticated user `create` on `/admins/self` (privilege escalation) -> `PERMISSION_DENIED`
