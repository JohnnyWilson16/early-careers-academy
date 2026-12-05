# Database

PostgreSQL 16, managed with Prisma 7 migrations (`prisma/migrations`). The schema source is `prisma/schema.prisma`.

## Conventions

- UUID primary keys (`gen_random_uuid` via Prisma `uuid()`), snake_case table and column names.
- `created_at` and `updated_at` on every mutable table. `audit_logs` is append-only and has only `created_at`.
- Status values are PostgreSQL enums.
- `organization_id` on every top-level business table (users, cohorts, programs, quizzes, assignments, announcements, audit logs). Child rows (modules, materials, questions, attempts, submissions) inherit scope through their parent, and every query joins up to the organization.
- No soft delete. Users are deactivated (`status = DEACTIVATED`), programs and quizzes are archived (`status = ARCHIVED`). Assessment history uses `ON DELETE RESTRICT` so it cannot vanish with a quiz or assignment.
- Multi-step changes run inside `prisma.$transaction`.

## ER diagram

```mermaid
erDiagram
  Organization ||--o{ User : has
  Organization ||--o{ Cohort : has
  Organization ||--o{ Program : has
  Organization ||--o{ Quiz : has
  Organization ||--o{ Assignment : has
  Organization ||--o{ Announcement : has
  Organization ||--o{ AuditLog : has
  Organization ||--o{ Invitation : has

  User ||--o{ Session : has
  User ||--o{ Account : has
  User ||--o| Invitation : "invited as"
  User ||--o{ UserRole : has
  Role ||--o{ UserRole : grants
  Role ||--o{ RolePermission : has
  Permission ||--o{ RolePermission : in

  Cohort ||--o{ CohortMember : has
  User ||--o{ CohortMember : "is member"
  Program ||--o{ ProgramCohort : "assigned to"
  Cohort ||--o{ ProgramCohort : receives

  Program ||--o{ Module : contains
  Module ||--o{ LearningMaterial : contains
  LearningMaterial ||--o{ MaterialProgress : "completed by"
  User ||--o{ MaterialProgress : completes

  Module ||--o{ Quiz : has
  Quiz ||--o{ Question : has
  Question ||--o{ QuestionOption : has
  Quiz ||--o{ QuizAttempt : has
  User ||--o{ QuizAttempt : makes
  QuizAttempt ||--o{ QuizAnswer : records
  Question ||--o{ QuizAnswer : answers

  Module ||--o{ Assignment : has
  Cohort ||--o{ Assignment : targets
  User |o--o{ Assignment : evaluates
  Assignment ||--o{ AssignmentSubmission : receives
  User ||--o{ AssignmentSubmission : submits
  AssignmentSubmission ||--o{ SubmissionFile : has
  AssignmentSubmission ||--o| SubmissionEvaluation : "evaluated by"
  User ||--o{ SubmissionEvaluation : writes

  Cohort |o--o{ Announcement : "scoped to"
  User ||--o{ Notification : receives
  User |o--o{ AuditLog : acts
```

## Key relationships

- **Organization** is the tenant boundary. A user belongs to exactly one organization.
- **User ↔ Role** is many-to-many through `user_roles`. **Role ↔ Permission** is many-to-many through `role_permissions`. Authorization reads both on each request.
- **Session / Account / Verification / RateLimit** are Better Auth tables. `accounts.password` holds the Better Auth (scrypt) hash. The app never reads it.
- **Invitation** belongs to one invited user (`user_id` unique). Only a SHA-256 hash of the token is stored.
- **CohortMember** links users to cohorts with a role (`INTERN`, `TRAINER`, `MENTOR`). Unique on `(cohort_id, user_id, role)`.
- **ProgramCohort** assigns programs to cohorts. An intern sees a program only through this table.
- **Program → Module → LearningMaterial** is the content hierarchy. `position` orders modules and materials.
- **MaterialProgress** is unique on `(material_id, user_id)`, so completion is idempotent.
- **Quiz** belongs to a module. **QuizAttempt** is unique on `(quiz_id, user_id, attempt_number)`. A partial unique index allows one `IN_PROGRESS` attempt per intern and quiz. `layout` stores the shuffled order. `expires_at` is the server deadline.
- **QuizAnswer** is unique on `(attempt_id, question_id)`. Saving an answer is an upsert.
- **Assignment** belongs to a module and targets one cohort. `evaluator_id` optionally names the reviewer.
- **AssignmentSubmission** keeps every version. Unique on `(assignment_id, intern_id, version)`. A partial unique index allows one `is_latest = true` row per intern and assignment.
- **SubmissionFile** is created when the upload URL is issued (`PENDING`) and linked to a submission once the intern submits.
- **SubmissionEvaluation** is one per submission version (`submission_id` unique). Score is validated against `assignments.max_marks` in the service and must be ≥ 0 in the database.
- **Notification** is per user. **Announcement** is organization-wide (`cohort_id` null) or per cohort.
- **AuditLog** records actor, action, entity, metadata and IP.

## Indexes and the queries they serve

| Index | Query |
|---|---|
| `users(organization_id, status)` | Admin user list filtered by status. |
| `cohort_members(user_id, role)` | "Which cohorts am I in as X?" (every scoped request). |
| `cohort_members(cohort_id, role)` | Cohort member lists, intern counts. |
| `program_cohorts(cohort_id)` | Programs for an intern's cohorts. |
| `modules(program_id, position)`, `learning_materials(module_id, position)` | Ordered content trees. |
| `material_progress(user_id)` | Intern progress. |
| `quiz_attempts(user_id, status)` | Intern attempt history and pending quizzes. |
| `quiz_attempts(status, expires_at)` | Sweep job for expired attempts. |
| `assignments(cohort_id, status, due_at)` | Intern assignment list, upcoming deadlines, reminder job. |
| `assignment_submissions(assignment_id, is_latest, status)` | Review queue, pending counts. |
| `assignment_submissions(intern_id, is_latest)` | Intern submission list. |
| `submission_evaluations(evaluator_id, evaluated_at)` | Mentor evaluation history. |
| `notifications(user_id, read_at, created_at)` | Unread badge and list. |
| `audit_logs(organization_id, created_at)` | Audit log page. |

## Migrations

| Migration | Content |
|---|---|
| `*_init` | All tables, enums, foreign keys, indexes. |
| `*_integrity_constraints` | Partial unique indexes and CHECK constraints that Prisma cannot express. |

Workflow:

- Development: `npx prisma migrate dev --name <change>` creates and applies a migration.
- CI and production: `npx prisma migrate deploy` applies pending migrations only. It never resets data.
- Never edit an applied migration. Add a new one.

## Backup and recovery

- Use the managed provider's automated daily backups with point-in-time recovery (7+ days).
- Before each production migration, take a manual snapshot.
- Logical backup: `pg_dump --format=custom --no-owner "$DATABASE_URL" > backup.dump`.
- Restore into a fresh database: `pg_restore --no-owner --dbname "$TARGET_URL" backup.dump`, then `npx prisma migrate deploy`.
- Object storage: turn on bucket versioning. File metadata in PostgreSQL references object keys, so restore both from the same point in time.
- Test a restore every quarter.
