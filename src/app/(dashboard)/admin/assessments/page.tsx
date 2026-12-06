import { requirePageActor } from "@/lib/auth/page-guard";
import { listQuizzes } from "@/server/services/quiz-service";
import { listAssignments } from "@/server/services/assignment-service";
import { PageHeader, Section } from "@/components/shared/page-header";
import { StaffQuizTable } from "@/features/quizzes/quiz-staff-pages";
import { StaffAssignmentTable } from "@/features/assignments/assignment-staff-pages";

export const metadata = { title: "Assessments" };

export default async function Page() {
  const actor = await requirePageActor("ADMIN");
  const [quizzes, assignments] = await Promise.all([listQuizzes(actor, { limit: 50 }), listAssignments(actor, { limit: 50 })]);
  return (
    <>
      <PageHeader title="Assessments" description="The 50 newest quizzes and the 50 newest assignments. Create them from a module in a program." />
      <Section title="Quizzes">
        <StaffQuizTable quizzes={quizzes.items} basePath="/admin" />
      </Section>
      <Section title="Assignments">
        <StaffAssignmentTable assignments={assignments.items} basePath="/admin" />
      </Section>
    </>
  );
}
