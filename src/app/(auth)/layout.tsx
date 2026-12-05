export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <p className="text-sm font-semibold">Intern Training Portal</p>
          <p className="text-xs text-muted-foreground">Internal use only</p>
        </div>
        <div className="rounded-lg border border-border bg-background p-6 shadow-sm">{children}</div>
      </div>
    </div>
  );
}
