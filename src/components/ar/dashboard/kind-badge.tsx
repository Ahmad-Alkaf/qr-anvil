import { PencilLine, Zap } from "lucide-react";
import { cn } from "@/lib/utils";

export function KindBadge({ isEditable }: { isEditable: boolean }) {
  const Icon = isEditable ? PencilLine : Zap;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium",
        isEditable ? "bg-blue-900/30 text-blue-300" : "bg-green-900/30 text-green-300",
      )}
    >
      <Icon aria-hidden="true" className="h-3 w-3" />
      {isEditable ? "قابل للتعديل" : "عادي"}
    </span>
  );
}
