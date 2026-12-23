"use client";

import { Trash2, Loader2 } from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";

const ENGLISH_TEXT = {
  confirm: "Are you sure you want to delete this QR code? This cannot be undone.",
  error: "Failed to delete QR code",
  title: "Delete QR code",
};

interface DeleteQRButtonProps {
  qrId: string;
  text?: typeof ENGLISH_TEXT;
}

export function DeleteQRButton({ qrId, text = ENGLISH_TEXT }: DeleteQRButtonProps) {
  const [deleting, setDeleting] = useState(false);
  const router = useRouter();

  async function handleDelete() {
    if (!confirm(text.confirm)) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/qr/${qrId}`, { method: "DELETE" });
      if (res.ok) {
        router.refresh();
      } else {
        alert(text.error);
      }
    } catch {
      alert(text.error);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <button
      onClick={handleDelete}
      disabled={deleting}
      className="rounded-lg p-2 text-gray-400 max-sm:p-3.5 hover:bg-red-50 hover:text-red-500 disabled:opacity-50 dark:hover:bg-red-900/20"
      title={text.title}
    >
      {deleting ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <Trash2 className="h-4 w-4" />
      )}
    </button>
  );
}
