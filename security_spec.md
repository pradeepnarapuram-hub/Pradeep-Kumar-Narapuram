# security_spec.md - MnemoCard Security Design

## 1. Data Invariants
- A Document must belong to the active, authenticated user.
- A Card must belong to the active, authenticated user and its parent document validation (if linked) must reside in the user's data namespace.
- No user can set their own role or spoof another user's `userId`.
- Timestamps must correspond to the server's time (`request.time`) for creation and updates.

## 2. The "Dirty Dozen" Payloads (Unauthorized Writes)
1. **Spoofed Ownership (Document):** Attempting to write a document with `userId` of another authenticated user.
2. **Missing Author Fields (Document):** Uploading a document without the mandatory `userId` field.
3. **Invalid Schema Expansion (Document):** Appending dummy admin fields like `{ isAdmin: true }` inside client payloads.
4. **Massive Payload injection (Document):** Appending 2MB of text into the `name` field to trigger Denial of Wallet resources.
5. **Unauthorized Multi-user Read (Document):** Attempting an open `allow list` query to scan other people's study documents.
6. **Card Spoofing (Card):** Creating a card where `userId` is set to user B while logged in as user A.
7. **Bypassing SM-2 Properties (Card):** Forcing `easiness` or `repetitions` to corrupt values (e.g. strings or nested structures).
8. **Setting Custom Creation Time (Card):** Proposing a pre-dated `createdAt` timestamp from 2020 instead of the real-time `request.time`.
9. **Mutable Creation Time during Update (Card):** Modifying the original `createdAt` of an existing card during study updates.
10. **State Shortcutting (Card):** Bypassing key structural checks by making an update that skips schema validation helper.
11. **Orphaned Card Links (Card):** Linking a card to a completely non-existent document ID or another user's document ID.
12. **Malformed Unique Identification (Card):** Sending strings containing dangerous characters or overlong payloads as IDs to bypass the ID boundary rules.

## 3. Test Cases Plan
- Every create/update request must initiate call to `isValid[Entity]()` helper.
- The default catch-all rule `match /{document=**} { allow read, write: if false; }` prevents unmapped collections.
- `allow list` operations are strictly constrained to `resource.data.userId == request.auth.uid`.
