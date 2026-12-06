export function EmptyState({ title, description, action }: { title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="rounded-lg bg-muted/60 px-5 py-6">
      <p className="text-sm font-medium">{title}</p>
      {description && <p className="mt-1 max-w-prose text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
