import { cookies } from "next/headers";
import { Logo } from "@/components/layout/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { THEME_COOKIE } from "@/lib/theme";

export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const theme =
    (await cookies()).get(THEME_COOKIE)?.value === "dark" ? "dark" : "light";
  return (
    <div className="relative min-h-screen">
      <ThemeToggle initial={theme} className="absolute right-4 top-4" />
      <main className="flex min-h-screen flex-col justify-center px-6 py-12 sm:px-12 lg:px-[12vw]">
        <div className="w-full max-w-sm">
          <div className="mb-10">
            <Logo className="h-7" />
          </div>
          <p className="text-4xl font-semibold tracking-tight">
            Intern training
          </p>
          <p className="mb-10 mt-2 text-muted-foreground">
            Learn, take quizzes, submit work and read your mentor&apos;s
            feedback.
          </p>
          {children}
          <p className="mt-10 text-sm text-muted-foreground">
            For invited staff and interns only.
          </p>
        </div>
      </main>
    </div>
  );
}
