# Firestore Security Specification

## 1. Data Invariants
1. **User Profile Isolation (`/users/{userId}`)**: Only the verified owner (`request.auth.uid == userId` and `email_verified == true`) can read, create, or update their profile. `uid` and `createdAt` are immutable. Optional `preferredLanguage` (`en` or `ta`), `targetScore` (integer 0–100), `education` (<= 200), `skills` (max 25 strings), `avatarUrl` (<= 300), `xp` (0–1000000), `level` (1–100), `weeklyGoalSessions` (1–30), `preferences` (allow-listed map for theme/personality/difficultyTier/duration/notifications/leaderboardOptIn), `currentStreakDays`/`longestStreakDays` (integers 0–3650), `lastPracticeDate` (string <= 20), `badges` (max 16 strings), and `resumeSummary` (structured parsed data only; never raw PDF/DOCX blobs) are strictly allow-listed and bounded.
2. **Custom Categories (`/categories/{categoryId}`)**: Only the verified owner (`ownerId == request.auth.uid`) can create, list, get, update, or delete their custom categories. `ownerId` and `createdAt` are immutable.
3. **Custom Questions (`/questions/{questionId}`)**: Only the verified owner (`ownerId == request.auth.uid`) can create, list, get, update, or delete their custom questions. `expectedKeywords` is bounded to max 12 items.
4. **Interview Sessions (`/sessions/{sessionId}`)**: Only the verified owner (`userId == request.auth.uid`) can read, create, update, or delete their sessions. Once `status == 'completed'`, the session reaches terminal state and cannot be modified by non-admin clients. Optional `personality`, `difficultyTier`, `targetDurationMin`, `companyStyleId`, `companyStyleName`, `language`, `rolePackId`, `totalFillerCount`, and `avgFillerRatePer100` are validated.
5. **Session Responses (`/sessions/{sessionId}/responses/{responseId}`)**: Master Gate requires parent session `/sessions/{sessionId}` to exist and belong to `request.auth.uid`, and `incoming().sessionId == sessionId` and `incoming().userId == request.auth.uid`. Includes optional bounded `grammarScore`, `vocabularyScore`, `confidenceScore`, `structureScore`, `answerQualityScore`, and coding/STAR fields; immutable after creation.
6. **ATS Resume Analyses (`/resumeAnalyses/{analysisId}`)**: Strictly owner-isolated (`userId == request.auth.uid`), immutable after creation (`createdAt == request.time`), stores structured ATS/JD match results without raw PDF/DOCX blobs.
7. **Career Roadmaps (`/careerRoadmaps/{roadmapId}`)**: Strictly owner-isolated (`userId == request.auth.uid`); owners can only update interactive `weeks`, `progressPercent`, and `updatedAt` fields.
8. **Coding Submissions (`/codingSubmissions/{submissionId}`)**: Strictly owner-isolated, supports `'python' | 'javascript' | 'java' | 'c' | 'cpp'`, immutable after creation.
9. **Answer Coach Sessions (`/coachSessions/{coachId}`)**: Strictly owner-isolated, bounded draft/rewritten answers, immutable after creation.
10. **Practice Certificates (`/certificates/{certId}`)**: Strictly owner-isolated (`userId == request.auth.uid`), immutable after issuance (`issuedAt == request.time`), contains zero email/phone PII.
11. **Opt-In Community Leaderboard (`/leaderboardEntries/{entryId}`)**: Publicly readable among signed-in verified users ONLY with zero PII (`uid`, `displayName`, `targetRole`, `xp`, `level`, `readinessScore`, `streakDays`, `updatedAt`); only the owner (`entryId == request.auth.uid`) can write or delete their own entry.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read on `/users/{uid}`**: `auth = null` -> DENIED.
2. **Cross-user PII read on `/users/{otherUid}`**: `auth.uid != otherUid` -> DENIED.
3. **Email spoofing without verification**: `email_verified: false` -> DENIED.
4. **Shadow field injection on `/users/{uid}` create**: Extra key `isAdmin: true` -> DENIED (`hasOnly` check).
5. **ID poisoning with 1KB path ID**: `/sessions/<1024-char-id>` -> DENIED (`isValidId` max 128 chars & regex).
6. **Spoofed `userId` on `/sessions/{id}` or `/resumeAnalyses/{id}` create**: `userId: 'victim_uid'` -> DENIED (`incoming().userId == request.auth.uid`).
7. **Timestamp spoofing on `/sessions/{id}` create**: `createdAt: <past timestamp != request.time>` -> DENIED (`incoming().createdAt == request.time`).
8. **Mutating completed session (terminal lock)**: Updating `overallScore` after `status == 'completed'` -> DENIED.
9. **Orphaned response without parent session**: Creating `/sessions/nonexistent/responses/r1` -> DENIED (`exists(...)` check).
10. **Cross-owner roadmap progress tampering**: Updating `/careerRoadmaps/{id}` owned by another user -> DENIED.
11. **Oversized transcript or code payload (> 8000 / > 12000 chars)**: Resource exhaustion -> DENIED.
12. **Blanket list scraping on `/sessions` or `/certificates`**: Querying without `where('userId', '==', auth.uid)` -> DENIED (`resource.data.userId == request.auth.uid`).
