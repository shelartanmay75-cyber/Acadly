export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className="flex h-8 w-8 items-center justify-center rounded-lg border font-bold text-sm tracking-tight"
        style={{
          backgroundColor: "var(--cerulean-soft)",
          borderColor: "var(--cerulean)",
          color: "var(--cerulean)",
        }}
        aria-hidden="true"
      >
        A
      </div>
      {!compact && (
        <span
          className="text-base font-semibold tracking-tight"
          style={{ color: "var(--text-primary)" }}
        >
          Acadly
        </span>
      )}
    </div>
  );
}
