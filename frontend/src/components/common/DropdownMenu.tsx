import { useEffect, useRef, useState, type ReactNode } from "react";

export interface DropdownMenuItem {
  id: string;
  label: string;
  icon?: ReactNode;
  danger?: boolean;
  onSelect: () => void;
}

interface DropdownMenuProps {
  trigger: (props: { isOpen: boolean; toggle: () => void }) => ReactNode;
  header?: ReactNode;
  items: readonly DropdownMenuItem[];
  align?: "right" | "left";
}

export function DropdownMenu({
  trigger,
  header,
  items,
  align = "right",
}: DropdownMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div ref={containerRef} className="relative">
      {trigger({ isOpen, toggle: () => setIsOpen((open) => !open) })}

      {isOpen && (
        <div
          role="menu"
          className={`mgr-dropdown absolute z-40 mt-2 w-56 overflow-hidden rounded-xl border shadow-2xl shadow-black/30 ${
            align === "right" ? "right-0" : "left-0"
          }`}
          style={{
            backgroundColor: "var(--mgr-surface)",
            borderColor: "var(--mgr-border-hover)",
          }}
        >
          {header && (
            <div
              className="border-b px-3.5 py-2.5"
              style={{ borderColor: "var(--mgr-border)" }}
            >
              {header}
            </div>
          )}

          <div className="p-1.5">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsOpen(false);
                  item.onSelect();
                }}
                className="mgr-press flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium hover:bg-[var(--mgr-surface-hover)]"
                style={{
                  color: item.danger
                    ? "var(--mgr-rose)"
                    : "var(--mgr-text-primary)",
                }}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
