import Image from "next/image";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <main className="flex min-h-screen flex-col justify-center px-6 py-12 sm:px-12 lg:px-[12vw]">
        <div className="w-full max-w-sm">
          <Image src="/merro-logo.png" alt="Merro" width={695} height={91} priority className="mb-10 h-7 w-auto" />
          <p className="text-4xl font-semibold tracking-tight">Intern training</p>
          <p className="mb-10 mt-2 text-muted-foreground">Learn, take quizzes, submit work and read your mentor&apos;s feedback.</p>
          {children}
          <p className="mt-10 text-sm text-muted-foreground">For invited staff and interns only.</p>
        </div>
      </main>
    </div>
  );
}
