"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useFieldArray, useForm, useWatch, type Control, type UseFormRegister } from "react-hook-form";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { api, errorMessage } from "@/lib/api-client";
import { questionInputSchema } from "@/lib/validation/schemas";
import { fromLocalInput, toLocalInput } from "@/lib/utils/datetime-local";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Field } from "@/components/forms/field";

interface OptionValue {
  label: string;
  isCorrect: boolean;
}
interface QuestionValue {
  type: "SINGLE_CHOICE" | "MULTIPLE_CHOICE";
  prompt: string;
  marks: number;
  options: OptionValue[];
}
export interface QuizFormValues {
  title: string;
  description: string;
  instructions: string;
  passingPercent: number;
  timeLimitMinutes: number;
  maxAttempts: number;
  availableFrom: string;
  availableUntil: string;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  resultVisibility: "IMMEDIATE" | "AFTER_CLOSE" | "HIDDEN";
  showCorrectAnswers: boolean;
  questions: QuestionValue[];
}

export interface QuizBuilderInitial {
  id: string;
  title: string;
  description: string | null;
  instructions: string | null;
  passingPercent: number;
  timeLimitMinutes: number;
  maxAttempts: number;
  availableFrom: Date | string | null;
  availableUntil: Date | string | null;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  resultVisibility: "IMMEDIATE" | "AFTER_CLOSE" | "HIDDEN";
  showCorrectAnswers: boolean;
  questions: { type: "SINGLE_CHOICE" | "MULTIPLE_CHOICE"; prompt: string; marks: number; options: OptionValue[] }[];
}

const emptyQuestion = (): QuestionValue => ({
  type: "SINGLE_CHOICE",
  prompt: "",
  marks: 1,
  options: [
    { label: "", isCorrect: true },
    { label: "", isCorrect: false },
  ],
});

/** The running total watches the questions on its own, so a keystroke re-renders this line and not the whole form. */
function TotalMarks({ control }: { control: Control<QuizFormValues> }) {
  const questions = useWatch({ control, name: "questions" });
  return <>{questions.reduce((s, q) => s + (Number(q.marks) || 0), 0)}</>;
}

function OptionsEditor({ control, register, qIndex }: { control: Control<QuizFormValues>; register: UseFormRegister<QuizFormValues>; qIndex: number }) {
  // Watches only this question's type: a keystroke elsewhere does not re-render these options.
  const type: QuestionValue["type"] = useWatch({ control, name: `questions.${qIndex}.type` }) ?? "SINGLE_CHOICE";
  const { fields, append, remove } = useFieldArray({ control, name: `questions.${qIndex}.options` });
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 text-sm font-medium">Options ({type === "SINGLE_CHOICE" ? "mark exactly one correct" : "mark every correct option"})</legend>
      {fields.map((f, oi) => (
        <div key={f.id} className="flex items-center gap-2">
          <input type="checkbox" className="size-4 accent-[var(--primary)]" aria-label={`Option ${oi + 1} is correct`} {...register(`questions.${qIndex}.options.${oi}.isCorrect`)} />
          <Input placeholder={`Option ${oi + 1}`} aria-label={`Option ${oi + 1} text`} {...register(`questions.${qIndex}.options.${oi}.label`)} />
          <Button type="button" variant="ghost" size="icon" aria-label={`Remove option ${oi + 1}`} disabled={fields.length <= 2} onClick={() => remove(oi)}>
            <Trash2 />
          </Button>
        </div>
      ))}
      <Button type="button" variant="ghost" size="sm" disabled={fields.length >= 10} onClick={() => append({ label: "", isCorrect: false })}>
        <Plus /> Add option
      </Button>
    </fieldset>
  );
}

/** Create and edit quizzes. Questions are locked once interns have attempts (the server enforces this too). */
export function QuizBuilder({ basePath, moduleId, quiz, locked }: { basePath: string; moduleId?: string; quiz?: QuizBuilderInitial; locked?: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState(false);
  const form = useForm<QuizFormValues>({
    defaultValues: quiz
      ? {
          title: quiz.title,
          description: quiz.description ?? "",
          instructions: quiz.instructions ?? "",
          passingPercent: quiz.passingPercent,
          timeLimitMinutes: quiz.timeLimitMinutes,
          maxAttempts: quiz.maxAttempts,
          availableFrom: toLocalInput(quiz.availableFrom),
          availableUntil: toLocalInput(quiz.availableUntil),
          shuffleQuestions: quiz.shuffleQuestions,
          shuffleOptions: quiz.shuffleOptions,
          resultVisibility: quiz.resultVisibility,
          showCorrectAnswers: quiz.showCorrectAnswers,
          questions: quiz.questions,
        }
      : {
          title: "",
          description: "",
          instructions: "",
          passingPercent: 60,
          timeLimitMinutes: 20,
          maxAttempts: 1,
          availableFrom: "",
          availableUntil: "",
          shuffleQuestions: false,
          shuffleOptions: false,
          resultVisibility: "IMMEDIATE",
          showCorrectAnswers: false,
          questions: [emptyQuestion()],
        },
  });
  const questions = useFieldArray({ control: form.control, name: "questions" });

  async function onSubmit(v: QuizFormValues) {
    setError(null);
    const qs = v.questions.map((q) => ({ ...q, marks: Number(q.marks) }));
    for (const [i, q] of qs.entries()) {
      const r = questionInputSchema.safeParse(q);
      if (!r.success) {
        setError(`Question ${i + 1}: ${r.error.issues[0]?.message}`);
        return;
      }
    }
    const settings = {
      title: v.title,
      description: v.description,
      instructions: v.instructions,
      passingPercent: Number(v.passingPercent),
      timeLimitMinutes: Number(v.timeLimitMinutes),
      maxAttempts: Number(v.maxAttempts),
      availableFrom: fromLocalInput(v.availableFrom),
      availableUntil: fromLocalInput(v.availableUntil),
      shuffleQuestions: v.shuffleQuestions,
      shuffleOptions: v.shuffleOptions,
      resultVisibility: v.resultVisibility,
      showCorrectAnswers: v.showCorrectAnswers,
    };
    try {
      if (quiz) {
        await api(`/api/v1/quizzes/${quiz.id}`, { method: "PATCH", body: locked ? settings : { ...settings, questions: qs } });
        toast.success("Quiz saved");
        router.refresh();
      } else {
        const row = await api<{ id: string }>("/api/v1/quizzes", { method: "POST", body: { ...settings, moduleId, questions: qs } });
        toast.success("Quiz created as a draft");
        setCreated(true); // stays disabled while the next page loads, so a second click cannot create a copy
        router.push(`${basePath}/quizzes/${row.id}`);
      }
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const r = form.register;
  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6" noValidate>
      <Card>
        <CardHeader>
          <CardTitle as="h2">Settings</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <Field label="Title" htmlFor="title">
              <Input id="title" {...r("title", { required: true })} />
            </Field>
          </div>
          <div className="md:col-span-2">
            <Field label="Description" htmlFor="description">
              <Input id="description" {...r("description")} />
            </Field>
          </div>
          <div className="md:col-span-2">
            <Field label="Instructions shown before the start" htmlFor="instructions">
              <Textarea id="instructions" rows={3} {...r("instructions")} />
            </Field>
          </div>
          <Field label="Time limit (minutes)" htmlFor="timeLimitMinutes">
            <Input id="timeLimitMinutes" type="number" min={1} max={600} {...r("timeLimitMinutes")} />
          </Field>
          <Field label="Maximum attempts" htmlFor="maxAttempts">
            <Input id="maxAttempts" type="number" min={1} max={20} {...r("maxAttempts")} />
          </Field>
          <Field label="Passing percentage" htmlFor="passingPercent">
            <Input id="passingPercent" type="number" min={0} max={100} {...r("passingPercent")} />
          </Field>
          <Field label="Result visibility" htmlFor="resultVisibility" hint="'After close' needs a close time.">
            <NativeSelect id="resultVisibility" {...r("resultVisibility")}>
              <option value="IMMEDIATE">Immediately after submit</option>
              <option value="AFTER_CLOSE">After the quiz closes</option>
              <option value="HIDDEN">Hidden from interns</option>
            </NativeSelect>
          </Field>
          <Field label="Opens (optional)" htmlFor="availableFrom" hint="In your local time. The portal shows times in India time (IST).">
            <Input id="availableFrom" type="datetime-local" {...r("availableFrom")} />
          </Field>
          <Field label="Closes (optional)" htmlFor="availableUntil" hint="In your local time. The portal shows times in India time (IST).">
            <Input id="availableUntil" type="datetime-local" {...r("availableUntil")} />
          </Field>
          <div className="flex flex-col gap-2 md:col-span-2">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-[var(--primary)]" {...r("shuffleQuestions")} /> Randomize question order
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-[var(--primary)]" {...r("shuffleOptions")} /> Randomize option order
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-[var(--primary)]" {...r("showCorrectAnswers")} /> Show correct answers when results are released
            </label>
          </div>
        </CardContent>
      </Card>

      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold">
            Questions ({questions.fields.length}), total marks <TotalMarks control={form.control} />
          </h2>
        </div>
        {locked && <Alert variant="warning" className="mb-3">Interns have started this quiz. Questions are locked to protect results. You can still change settings.</Alert>}
        <fieldset disabled={locked} className="space-y-4">
          {questions.fields.map((f, qi) => (
            <Card key={f.id}>
              <CardContent className="space-y-3 pt-5">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium">Question {qi + 1}</p>
                  <Button type="button" variant="ghost" size="sm" disabled={questions.fields.length <= 1} onClick={() => questions.remove(qi)}>
                    <Trash2 /> Remove
                  </Button>
                </div>
                <Field label="Prompt" htmlFor={`q-${qi}-prompt`}>
                  <Textarea id={`q-${qi}-prompt`} rows={2} {...r(`questions.${qi}.prompt`)} />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Type" htmlFor={`q-${qi}-type`}>
                    <NativeSelect id={`q-${qi}-type`} {...r(`questions.${qi}.type`)}>
                      <option value="SINGLE_CHOICE">Single choice</option>
                      <option value="MULTIPLE_CHOICE">Multiple correct answers</option>
                    </NativeSelect>
                  </Field>
                  <Field label="Marks" htmlFor={`q-${qi}-marks`}>
                    <Input id={`q-${qi}-marks`} type="number" min={1} max={100} {...r(`questions.${qi}.marks`)} />
                  </Field>
                </div>
                <OptionsEditor control={form.control} register={r} qIndex={qi} />
              </CardContent>
            </Card>
          ))}
          <Button type="button" variant="outline" onClick={() => questions.append(emptyQuestion())} disabled={questions.fields.length >= 200}>
            <Plus /> Add question
          </Button>
        </fieldset>
      </div>
      {error && <Alert variant="destructive">{error}</Alert>}
      <div className="flex justify-end">
        <Button type="submit" disabled={form.formState.isSubmitting || created}>
          {form.formState.isSubmitting || created ? "Saving…" : quiz ? "Save quiz" : "Create quiz"}
        </Button>
      </div>
    </form>
  );
}
