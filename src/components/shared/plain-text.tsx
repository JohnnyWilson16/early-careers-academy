import { cn } from "@/lib/utils/cn";

/**
 * Renders user-generated text safely: React escapes it; line breaks are preserved. No HTML is interpreted.
 * `voice` sets it in the serif reserved for words a person wrote for another person.
 */
export function PlainText({ text, className, voice }: { text: string | null | undefined; className?: string; voice?: boolean }) {
  if (!text) return null;
  return <div className={cn("whitespace-pre-wrap break-words", voice ? "voice" : "text-sm leading-relaxed", className)}>{text}</div>;
}
