/** Renders user-generated text safely: React escapes it; line breaks are preserved. No HTML is interpreted. */
export function PlainText({ text, className }: { text: string | null | undefined; className?: string }) {
  if (!text) return null;
  return <div className={`whitespace-pre-wrap break-words text-sm leading-relaxed ${className ?? ""}`}>{text}</div>;
}
