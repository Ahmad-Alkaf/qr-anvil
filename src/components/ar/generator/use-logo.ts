import { useRef, useState } from "react";
import type { Logo } from "@/lib/ar/draft";
import { LogoError, prepareLogo, type LogoProblem } from "@/lib/logo-image";

/**
 * Prepares the logo that the user chooses. A large photo needs some seconds,
 * and the user can go on in that time: `onChange` gets only the logo, and a
 * logo that the user removed in that time does not come back.
 */
export function useLogo(onChange: (logo: Logo | null) => void) {
  /** The small copy for the preview. After a sign-in it is not there. */
  const [preview, setPreview] = useState<string | null>(null);
  const [isPreparing, setIsPreparing] = useState(false);
  const [problem, setProblem] = useState<LogoProblem | null>(null);
  const lastChoice = useRef(0);

  /** Stops the work on an earlier choice. */
  const reset = (nextPreview: string | null = null) => {
    lastChoice.current++;
    setPreview(nextPreview);
    setIsPreparing(false);
    setProblem(null);
  };

  const choose = async (file: File) => {
    const choice = ++lastChoice.current;
    setProblem(null);
    setIsPreparing(true);
    try {
      const prepared = await prepareLogo(file);
      if (choice !== lastChoice.current) return;
      setPreview(prepared.preview);
      onChange({ name: file.name, image: prepared.image });
    } catch (error) {
      if (choice !== lastChoice.current) return;
      setProblem(error instanceof LogoError ? error.problem : "unreadable");
    }
    setIsPreparing(false);
  };

  const remove = () => {
    reset();
    onChange(null);
  };

  return { preview, isPreparing, problem, choose, remove, reset };
}
