# Security Specification — Galeria Thiago Carvalho

## 1. Data Invariants
1. **Private Album Isolation**: An album at `/albums/{albumId}` is private by link. Strangers can never enumerate (`list`) albums; only the verified photographer admin can `list` all albums. Direct `get` requires knowing the exact valid `albumId` slug.
2. **Master Gate on Photos**: A photo at `/albums/{albumId}/photos/{photoId}` cannot exist without a valid parent album at `/albums/{albumId}` and must strictly store `albumId == {albumId}`.
3. **Photographer Pick Integrity**: Only the verified admin can toggle `photographerPick` (camera icon), change `url`, `title`, `order`, `aspect`, or create/delete photos.
4. **Constrained Client Proofing**: On an open `proofing` album, clients interacting via the private link may ONLY update `clientSelected`, `clientFavorite`, `clientComment`, and `updatedAt` (strictly validated types and size limits) and may transition an open proofing album status from `open` to `submitted`. Once `status == 'submitted'` or `status == 'delivered'`, non-admin updates are permanently locked (Terminal State Locking).
5. **Mandatory Reviewer Name**: Every document in `/reviews/{reviewId}` must include a non-empty `clientName` (2–80 chars), valid `rating` (1–5), `comment` (5–1000 chars), `isPublished == true`, and server timestamp `createdAt == request.time`.
6. **Immutable Ownership & Timestamps**: `ownerId`, `albumId`, and `createdAt` can never be mutated after creation. All `createdAt` / `updatedAt` values must equal `request.time`.
7. **Admin Bootstrapping & Spoof Prevention**: Admin access checks `request.auth != null && request.auth.token.email_verified == true` alongside either `/admins/$(request.auth.uid)` or the verified studio owner email.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Album List Scraping**: Non-admin calls `list` on `/albums` → DENIED.
2. **Shadow Field Injection on Album Create**: Admin or attacker creates `/albums/test-1` with extra ghost field `isSuperAdmin: true` → DENIED by `keys().hasOnly(...)`.
3. **ID Poisoning**: Creating `/albums/../../evil$id` or 500-char ID → DENIED by `isValidId()`.
4. **Client Hijacking Photographer Pick**: Client updates `/albums/a1/photos/p1` changing `photographerPick: true` → DENIED by `affectedKeys().hasOnly(['clientSelected', 'clientFavorite', 'clientComment', 'updatedAt'])`.
5. **Client Editing Delivery Album Photos**: Client updates `/albums/delivery-1/photos/p1` setting `clientSelected: true` → DENIED because parent album `type != 'proofing'`.
6. **Post-Submission Tampering (Terminal Lock)**: Client updates photo on an album with `status == 'submitted'` → DENIED.
7. **Value Poisoning on Comment**: Client sets `clientComment` to a 10KB string or boolean → DENIED by `isValidPhoto()`.
8. **Anonymous Nameless Review**: Creating `/reviews/r1` with empty `clientName: ""` → DENIED by `clientName.size() >= 2`.
9. **Spoofed Review Timestamp**: Creating `/reviews/r1` with backdated `createdAt` (`!= request.time`) → DENIED.
10. **Unverified Admin Email Spoof**: Request with matching admin email but `email_verified == false` → DENIED.
11. **Orphaned Photo Creation**: Creating `/albums/nonexistent/photos/p1` → DENIED by `exists(/databases/$(database)/documents/albums/$(albumId))`.
12. **Privilege Escalation in `/admins`**: Non-admin writes `/admins/{uid}` with `role: 'admin'` → DENIED.
