-- Integrity rules that Prisma schema syntax cannot express.

-- At most one in-progress attempt per intern per quiz (prevents conflicting parallel attempts).
CREATE UNIQUE INDEX "quiz_attempts_one_in_progress"
  ON "quiz_attempts" ("quiz_id", "user_id")
  WHERE "status" = 'IN_PROGRESS';

-- Exactly one "latest" submission row per intern per assignment.
CREATE UNIQUE INDEX "assignment_submissions_one_latest"
  ON "assignment_submissions" ("assignment_id", "intern_id")
  WHERE "is_latest" = true;

-- Value checks.
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_passing_percent_range" CHECK ("passing_percent" BETWEEN 0 AND 100);
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_time_limit_positive" CHECK ("time_limit_minutes" > 0);
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_max_attempts_positive" CHECK ("max_attempts" > 0);
ALTER TABLE "questions" ADD CONSTRAINT "questions_marks_positive" CHECK ("marks" > 0);
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_max_marks_positive" CHECK ("max_marks" > 0);
ALTER TABLE "submission_evaluations" ADD CONSTRAINT "submission_evaluations_score_non_negative" CHECK ("score" IS NULL OR "score" >= 0);
ALTER TABLE "cohorts" ADD CONSTRAINT "cohorts_dates_ordered" CHECK ("end_date" >= "start_date");
