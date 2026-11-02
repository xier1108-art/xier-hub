export function Toast({ toast }: { toast: { message: string; error?: boolean } | null }) {
  if (!toast) return null;
  return <div className={`toast ${toast.error ? "toast--error" : ""}`}>{toast.message}</div>;
}
