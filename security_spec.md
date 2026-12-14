# Security Specification (Payload-First TDD)

## 1. Data Invariants
1. A `UserProfile` document at `/users/{userId}` may only be read, created, or updated by its authenticated owner (`request.auth.uid == userId`) or a verified admin (`request.auth.token.email == 'marlonsverano777@gmail.com' && request.auth.token.email_verified == true` or existing `/admins/{uid}` doc).
2. `uid` in `/users/{userId}` must match the document path `{userId}`, match `request.auth.uid` on create, and remain immutable on update.
3. Non-admins cannot self-assign `role: 'admin'` on create or escalate `role` on update.
4. `equippedDeck` must always contain at most 6 entries (`size() >= 1 && size() <= 6`) and `unlockedPets` at most 6 entries.
5. `unlockedUnits` map cannot exceed 40 entries, and numeric fields (`goldenNectar`, `wins`, `losses`) must be non-negative bounded integers.
6. `createdAt` and `updatedAt` must equal `request.time` on create; `createdAt` is immutable and `updatedAt == request.time` on update.
7. List queries on `/users` are restricted to admin only (or owner uid match) to prevent PII email scraping.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated read/write**: Unauthenticated client attempts `get(/users/alice)` -> DENIED.
2. **Cross-user PII read**: Signed-in Bob attempts `get(/users/alice)` -> DENIED.
3. **Blanket list scraping**: Signed-in Bob attempts `list(/users)` -> DENIED.
4. **Privilege escalation on create**: Bob creates `/users/bob` with `role: 'admin'` -> DENIED.
5. **Privilege escalation on update**: Bob updates `/users/bob` changing `role` from `'player'` to `'admin'` -> DENIED.
6. **Email spoofing**: Attacker with `email: 'marlonsverano777@gmail.com'` and `email_verified: false` attempts admin read -> DENIED.
7. **Shadow / Ghost field**: Alice creates `/users/alice` with extra `isVip: true` -> DENIED (`hasOnly` rejects).
8. **ID Poisoning**: Alice writes `/users/invalid$id!` -> DENIED (`isValidId` rejects).
9. **Timestamp forgery**: Alice writes `createdAt: '2020-01-01'` instead of `request.time` -> DENIED.
10. **Immutable field mutation**: Alice updates `/users/alice` changing `uid` or `createdAt` -> DENIED.
11. **Oversized array / map DoW**: Alice writes 100 items into `equippedDeck` or `unlockedPets` -> DENIED.
12. **Type poisoning**: Alice updates `goldenNectar: "999999"` (string) or `-50` (negative) -> DENIED.
