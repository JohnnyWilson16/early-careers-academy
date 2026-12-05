# REST API reference (`/api/v1`)

All request schemas live in `src/lib/validation/schemas.ts`. The same Zod schemas validate client forms and server handlers. Route handlers are in `src/app/api/v1/**/route.ts`. Business rules and scope checks are in `src/server/services/*`.

## Conventions

| Topic | Rule |
|---|---|
| Authentication | Better Auth session cookie (`better-auth.session_token`, `__Secure-` prefix in production). Sign in with `POST /api/auth/sign-in/email` `{ email, password }`. Sign out with `POST /api/auth/sign-out`. |
| CSRF | Every non-GET request must come from the app origin. `withApi()` checks `Sec-Fetch-Site` and `Origin` against the request origin and `APP_URL`. API clients must send `Origin: <APP_URL>`. Otherwise: `403`. |
| Success envelope | `{ "data": ... }`. `POST` returns `201`. Other methods return `200`. Responses carry `Cache-Control: no-store`. |
| Error envelope | `{ "error": { "code", "message", "details?", "requestId" } }`. No stack traces or database details. The `requestId` is also in the server log line. |
| Pagination | Cursor based. Query `?limit=1..100` (default 25) and `?cursor=<id>`. Response `{ items: [...], nextCursor: string \| null }`. |
| Ids | UUID. A malformed id returns `404`, the same as a missing record. |
| Scope | Records outside the caller's organization or cohort scope return `404`, not `403`, so the API does not reveal that they exist. A missing permission returns `403`. |
| Permission gate | Routes with a permission in the tables below check it before they read the body. The service checks it again together with resource scope. |
| Dates | ISO 8601 strings. Empty strings in optional date and id fields mean "none". |

### Error codes

| HTTP | `code` | When |
|---|---|---|
| 400 | `BAD_REQUEST` | Body is not valid JSON. |
| 401 | `UNAUTHENTICATED` | No valid session, or the account is not active. |
| 403 | `FORBIDDEN` | Missing permission, or a cross-site write. |
| 404 | `NOT_FOUND` | Record does not exist or is outside the caller's scope. |
| 409 | `CONFLICT` | Unique value exists (for example email), or a parallel request won a race. |
| 409 | `INVALID_STATE` | The action is not allowed in the record's current state (closed quiz, used attempts, already evaluated, deadline passed). |
| 422 | `VALIDATION_ERROR` | Zod or business validation failed. `details` holds field issues. |
| 429 | `RATE_LIMITED` | Too many requests. `Retry-After` header is set. |
| 500 | `INTERNAL_ERROR` | Unexpected error. Logged with the request id. |

### Rate limits

| Endpoint | Limit | Key |
|---|---|---|
| `POST /api/auth/sign-in/email` | 5 per 60 s | client IP |
| `POST /api/auth/request-password-reset` | 3 per 300 s | client IP |
| `POST /api/auth/reset-password` | 5 per 300 s | client IP |
| Other Better Auth routes | 100 per 60 s | client IP |
| `POST /api/v1/users/invitations`, `POST /api/v1/users/:id/invitation` | 30 per hour | user |
| Upload URL endpoints | 60 per 10 min | user |
| `GET /api/v1/materials/:id/download-url` | 120 per 10 min | user |
| `GET /api/v1/reports/cohorts/:id` | 30 per 10 min | user |
| `POST /api/v1/invitations/accept` | 10 per 15 min | client IP |

Counters are stored in PostgreSQL (`rate_limits`), so they hold across app instances. The client IP comes from `X-Forwarded-For`. Run the app behind a proxy that sets this header.

## Health

| Method and path | Auth | Response |
|---|---|---|
| `GET /api/health` | none | `200 { status: "ok" }` when the database answers, else `503 { status: "unavailable" }`. |

## Profile

| Method and path | Request | Response | Permission | Scope and ownership | Errors |
|---|---|---|---|---|---|
| `GET /me` | – | User with `roles`, `permissions`, `organization`, `cohorts` | signed in | Own record only | 401 |
| `PATCH /me` | `updateProfileSchema`: `name`, `title?`, `phone?` | Updated user | signed in | Own record only. Roles and email cannot change here. | 401, 422 |

## Users and invitations

| Method and path | Request | Response | Permission | Scope and ownership | Errors |
|---|---|---|---|---|---|
| `GET /users` | Query `role?`, `status?`, `q?`, pagination | Page of users with cohort memberships | `users:read` | Admin: organization. Trainer and mentor: users in their cohorts. | 401, 403 |
| `POST /users/invitations` | `inviteUserSchema`: `name`, `email`, `role`, `cohortId?` | `{ user, invitationUrl, expiresAt }` | `users:manage` | Cohort must be in the organization. Admins are not added to cohorts. Only the token hash is stored. | 403, 404, 409 (email exists), 422, 429 |
| `GET /users/:id` | – | User with roles, memberships, invitation state | `users:read` | Same scope as the list | 403, 404 |
| `PATCH /users/:id` | `updateUserSchema`: `name?`, `title?`, `roles?` | Updated user | `users:manage` | Same organization. An admin cannot remove their own `ADMIN` role. Audited. | 403, 404, 409, 422 |
| `PATCH /users/:id/status` | `userStatusSchema`: `status` = `ACTIVE` or `DEACTIVATED` | Updated user | `users:manage` | Not self. Deactivation deletes all sessions. Audited. | 403, 404, 409, 422 |
| `POST /users/:id/invitation` | – | `{ invitationUrl, expiresAt }` | `users:manage` | Only for `INVITED` users. Replaces the old token. | 403, 404, 409, 429 |
| `POST /invitations/accept` | `acceptInvitationSchema`: `token`, `password`, `confirmPassword` | `{ email }` | public | Token must be pending and not expired. Single use (conditional update). Password hashed by Better Auth. | 404, 409 (used or expired), 422, 429 |

## Cohorts

| Method and path | Request | Response | Permission | Scope and ownership | Errors |
|---|---|---|---|---|---|
| `GET /cohorts` | Query `status?`, pagination | Page of cohorts with intern, trainer, mentor and program counts | `cohorts:read` | Admin: organization. Trainer and mentor: their cohorts. | 403 |
| `POST /cohorts` | `createCohortSchema`: `name`, `description?`, `startDate`, `endDate`, `status?` | Cohort | `cohorts:manage` | Name unique per organization. End date on or after start date. Audited. | 403, 409, 422 |
| `GET /cohorts/:id` | – | Cohort with members and programs | `cohorts:read` | In the caller's cohort scope | 403, 404 |
| `PATCH /cohorts/:id` | `updateCohortSchema` (partial) | Cohort | `cohorts:manage` | Same organization. Audited. | 403, 404, 409, 422 |
| `POST /cohorts/:id/members` | `addCohortMembersSchema`: `userIds[]`, `role` | `{ added }` | `cohorts:manage` | Each user must be in the organization and hold the matching global role. Duplicates are skipped. Audited. | 403, 404, 422 |
| `DELETE /cohorts/:id/members/:userId` | Query `role?` | `{ removed }` | `cohorts:manage` | Same organization. History stays. Audited. | 403, 404 |
| `POST /cohorts/:id/programs` | `cohortProgramSchema`: `programId` | `{ cohortId, programId }` | `programs:assign` | Both in the organization. Interns are notified when the program is published. Audited. | 403, 404, 409 |
| `DELETE /cohorts/:id/programs/:programId` | – | `{ removed }` | `programs:assign` | Same organization. Audited. | 403, 404 |

## Programs and modules

| Method and path | Request | Response | Permission | Scope and ownership | Errors |
|---|---|---|---|---|---|
| `GET /programs` | Query `status?`, pagination | Page of programs | signed in | Intern: published programs assigned to their cohorts. Trainer: programs they created or that are assigned to cohorts they train. Mentor: programs of their cohorts. Admin: all. | 403 |
| `POST /programs` | `createProgramSchema`: `title`, `description?` | Program (draft) | `programs:manage` | Creator becomes owner. Audited. | 403, 422 |
| `GET /programs/:id` | – | Manage view (staff) or intern view with modules, materials and progress | signed in | Same rules as the list. Interns see only published modules whose `availableFrom` has passed. | 404 |
| `PATCH /programs/:id` | `updateProgramSchema`: `title?`, `description?`, `status?` | Program | `programs:manage` | Manageable program. Publishing needs at least one module and notifies assigned interns. Audited. | 403, 404, 409, 422 |
| `POST /programs/:id/modules` | `createModuleSchema`: `title`, `description?`, `availableFrom?` | Module | `programs:manage` | Manageable program | 403, 404, 422 |
| `PATCH /modules/:id` | `updateModuleSchema`: `title?`, `description?`, `availableFrom?`, `isPublished?`, `position?` | Module | `programs:manage` | Manageable program. `position` reorders modules in one transaction. | 403, 404, 422 |

## Learning materials

| Method and path | Request | Response | Permission | Scope and ownership | Errors |
|---|---|---|---|---|---|
| `GET /modules/:id/materials` | – | Materials. Intern view adds `completedAt`. | signed in | Staff: manageable or readable program. Intern: module must be accessible. Interns see only published, ready materials. | 404 |
| `POST /modules/:id/materials` | `createLinkMaterialSchema`: `type` = `VIDEO_LINK`, `EXTERNAL_LINK` (`url`, https only) or `TEXT` (`content`) | Material | `programs:manage` | Manageable program. Notifies interns when the program is published. | 403, 404, 422 |
| `POST /materials/upload-url` | `materialUploadUrlSchema`: `moduleId`, `title`, `description?`, `fileName`, `mimeType`, `sizeBytes` | `{ materialId, upload: { url, method: "PUT", headers, expiresAt } }` | `programs:manage` | Extension and MIME must match the allow-list (PDF, DOC/DOCX, PPT/PPTX, images). Size limit `MAX_UPLOAD_MB`. The server creates the object key. | 403, 404, 422, 429 |
| `POST /materials/:id/confirm-upload` | – | Material (`uploadStatus: READY`) | `programs:manage` | Object must exist with the declared size. | 403, 404, 409 |
| `PATCH /materials/:id` | `updateMaterialSchema`: `title?`, `description?`, `isPublished?` | Material | `programs:manage` | Manageable program | 403, 404, 422 |
| `GET /materials/:id/download-url` | – | `{ url, expiresAt }` (signed, `SIGNED_URL_TTL_SECONDS`) | signed in | Permission and scope checked before the URL is signed. Interns: published, ready material in an accessible module. | 401, 404, 429 |
| `POST /materials/:id/complete` | – | `{ materialId, completedAt }` | `learning:access` | Accessible material. Idempotent (upsert). | 403, 404 |

## Quizzes

| Method and path | Request | Response | Permission | Scope and ownership | Errors |
|---|---|---|---|---|---|
| `GET /quizzes` | Query `moduleId?`, pagination | Page of quizzes. Intern rows add attempt counts and best score when released. | signed in | Staff: manageable or readable programs. Intern: published quizzes in accessible modules. | 403 |
| `POST /quizzes` | `createQuizSchema`: settings, `moduleId`, `questions[]` | Quiz (draft) | `quizzes:manage` | Manageable module. `AFTER_CLOSE` visibility needs `availableUntil`. Single choice needs exactly one correct option. | 403, 404, 422 |
| `GET /quizzes/:id` | – | Staff: full quiz with correct flags. Intern: settings, question count, own attempts. **Never** correct flags. | signed in | Same scope as the list | 404 |
| `PATCH /quizzes/:id` | `updateQuizSchema` (partial, `questions?` replaces all) | Quiz | `quizzes:manage` | Questions are locked once any attempt exists. | 403, 404, 409, 422 |
| `POST /quizzes/:id/publish` | – | Quiz | `quizzes:manage` | Needs at least one question. Notifies interns. Audited. | 403, 404, 409 |
| `GET /quizzes/:id/results` | Pagination | `{ quiz, items: attempts with user, score, percentage, passed }` | `assessments:read` | Staff scope. Only interns in the caller's cohorts. | 403, 404 |
| `POST /quizzes/:id/attempts` | – | Attempt (`201`). Returns the open attempt when one exists. | `quizzes:attempt` | Published quiz in an accessible module, inside its window, attempts left. Layout (shuffle) fixed at start. Deadline = start + time limit, capped by close time. | 403, 404, 409 |
| `GET /quiz-attempts/:id` | – | Attempt for the taking screen: ordered questions and options, saved answers, `expiresAt`, `serverNow`. No correct flags. | `quizzes:attempt` | Own attempt only. An expired attempt is finalized on read. | 404 |
| `PATCH /quiz-attempts/:id/answers` | `saveAnswersSchema`: `answers[]` of `{ questionId, selectedOptionIds[] }` | `{ saved, expiresAt }` | `quizzes:attempt` | Own, in-progress, not expired. Options must belong to their question. Single choice takes one option. | 404, 409, 422 |
| `POST /quiz-attempts/:id/submit` | – | Result (see below) | `quizzes:attempt` | Own attempt. Idempotent. A submit later than the deadline plus 5 s counts as auto-submitted. | 404 |
| `GET /quiz-attempts/:id/result` | – | `{ status, score, maxScore, percentage, passed, resultReleased, questions? }` | owner, or `assessments:read` | Owner sees score only when the visibility rule releases it, and correct answers only when `showCorrectAnswers` is on. Staff in scope see everything. | 404, 409 (in progress) |

## Assignments and submissions

| Method and path | Request | Response | Permission | Scope and ownership | Errors |
|---|---|---|---|---|---|
| `GET /assignments` | Query `cohortId?`, `moduleId?`, pagination | Page of assignments. Intern rows add own latest submission status. | signed in | Staff: cohort scope. Intern: published assignments for their cohorts. | 403 |
| `POST /assignments` | `createAssignmentSchema`: `moduleId`, `cohortId`, `title`, `instructions`, `dueAt`, `maxMarks`, formats, `allowLateSubmissions`, `evaluatorId?` | Assignment (draft) | `assignments:manage` | Trainer must train the cohort. The program must be assigned to the cohort. The evaluator must be an active mentor or trainer of the cohort, or an admin. | 403, 404, 422 |
| `GET /assignments/:id` | – | Assignment. Intern view adds `canSubmit`, `pastDue`, own submissions. | signed in | Same scope as the list | 404 |
| `PATCH /assignments/:id` | `updateAssignmentSchema` (partial, `status?`) | Assignment | `assignments:manage` | Manageable assignment. `maxMarks` is locked once an evaluation exists. Publishing notifies interns. | 403, 404, 409, 422 |
| `POST /assignments/:id/reference-files/upload-url` | `fileUploadRequestSchema` | `{ key, upload }` | `assignments:manage` | Manageable assignment. Allow-list and size limit. | 403, 404, 422, 429 |
| `POST /assignments/:id/reference-files` | `{ key, fileName, mimeType, sizeBytes }` | Updated reference file list | `assignments:manage` | The key must belong to this assignment and the object must exist. | 403, 404, 409, 422 |
| `GET /assignments/:id/reference-files?key=` | – | `{ url, expiresAt }` | signed in | Anyone who can read the assignment | 404 |
| `POST /assignments/:id/files/upload-url` | `fileUploadRequestSchema` | `{ fileId, upload }` | `assignments:submit` | Intern of the cohort. Assignment must accept files. Allow-list adds ZIP and text. | 403, 404, 422, 429 |
| `POST /assignments/:id/submissions` | `createSubmissionSchema`: `textResponse?`, `url?` (https), `fileIds[]` | Submission version (`201`) | `assignments:submit` | Published assignment for the intern's cohort. First submission, or a resubmission only after `REVISION_REQUESTED`. Formats must match. Files must be uploaded by this intern for this assignment. Late submissions only when allowed (`isLate` is set). Older versions are kept. | 403, 404, 409, 422 |
| `GET /submissions` | `submissionListQuerySchema`: `scope` = `mine`, `review` or `all`, filters `status?`, `cohortId?`, `assignmentId?`, `internId?`, pagination | Page of latest versions with intern and assignment | signed in | Intern: own only (any scope). `review`: submissions the caller may evaluate. `all`: staff cohort scope. | 403 |
| `GET /submissions/:id` | – | Submission with files, evaluation, version history and `permissions.canEvaluate` | signed in | Owner intern, an allowed evaluator, or staff in cohort scope | 404 |
| `GET /submissions/:id/files/:fileId/download-url` | – | `{ url, expiresAt }` | signed in | Same access as the submission | 404 |
| `POST /submissions/:id/review` | – | `{ id, status: "UNDER_REVIEW" }` | `submissions:evaluate` | Allowed evaluator, latest version | 403, 404, 409 |
| `PATCH /submissions/:id/evaluation` | `evaluationSchema`: `decision` = `ACCEPTED` or `REVISION_REQUESTED`, `score?`, `feedback` | Evaluation | `submissions:evaluate` | Evaluator rule: admin; the named evaluator; or a mentor of the cohort when no evaluator is named. Latest version, not yet evaluated. Score required to accept and must be 0..`maxMarks`. Notifies the intern (in-app and email adapter). Audited. | 403, 404, 409, 422 |
| `GET /evaluations` | Pagination | Evaluations the caller wrote | `submissions:evaluate` | Own evaluations | 403 |

## Progress and analytics

| Method and path | Request | Response | Permission | Scope and ownership | Errors |
|---|---|---|---|---|---|
| `GET /progress/me` | – | `InternProgress`: per program and module items, completion, quiz and assignment averages | signed in | Own record only (staff get an empty record). Unreleased quiz scores are left out. | 401 |
| `GET /progress/interns/:id` | – | `InternProgress` | `progress:read` (or self) | Intern must be in the caller's cohort scope | 404 |
| `GET /analytics/admin` | – | Organization totals, cohort progress, quiz performance | `analytics:read` + admin | Organization | 403 |
| `GET /analytics/trainer` | – | Cohorts, engagement, module completion, quiz performance, pending work | `analytics:read` | Trainer's cohorts | 403 |
| `GET /analytics/mentor` | – | Interns, pending reviews, revision requests, interns who need support | `analytics:read` + mentor or admin | Mentor's cohorts | 403 |
| `GET /analytics/me` | – | Intern dashboard: programs, deadlines, pending quizzes and assignments, recent scores, latest feedback | signed in | Own record only | 401 |
| `GET /analytics/cohorts/:id` | – | `{ cohort, summary, rows[] }` per intern | `analytics:read` | Cohort in scope | 403, 404 |
| `GET /analytics/interns/:id` | – | Intern detail: progress, attempts, submissions | self, or `progress:read` | Self, or an intern in the caller's cohort scope. Others get 404. | 404 |
| `GET /reports/cohorts/:id` | – | `text/csv` attachment | `reports:export` | Cohort in scope. Cells that start with `= + - @` are prefixed to block formula injection. Audited. | 403, 404, 429 |

## Announcements and notifications

| Method and path | Request | Response | Permission | Scope and ownership | Errors |
|---|---|---|---|---|---|
| `GET /announcements` | Pagination | Page of announcements | signed in | Organization-wide announcements plus those for the caller's cohorts | – |
| `POST /announcements` | `createAnnouncementSchema`: `title`, `body`, `cohortId?` | Announcement | `announcements:create` | Trainers must name a cohort they train. Only admins post organization-wide. Notifies the audience. | 403, 404, 422 |
| `GET /notifications` | Query `unread?`, pagination | `{ items, nextCursor, unreadCount }` | signed in | Own notifications | – |
| `PATCH /notifications/:id/read` | – | Notification | signed in | Own notification | 404 |
| `POST /notifications/read-all` | – | `{ updated }` | signed in | Own notifications | – |

## Settings and audit

| Method and path | Request | Response | Permission | Scope and ownership | Errors |
|---|---|---|---|---|---|
| `GET /settings` | – | Organization | signed in | Own organization | – |
| `PATCH /settings` | `updateSettingsSchema`: `name` | Organization | `settings:manage` | Own organization. Audited. | 403, 422 |
| `GET /audit-logs` | Query `action?`, `entityType?`, pagination | Page of audit entries with actor | `audit:read` | Own organization | 403 |

## Development storage endpoint

`PUT|GET /api/v1/storage/local?token=...` exists only for `STORAGE_DRIVER=local`. The token is an HMAC-signed, expiring grant for one object key. Production refuses the local driver at startup.
