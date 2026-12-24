import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save, AlertCircle, CheckCircle2 } from "lucide-react";
import { CodeSaver } from "@/lib/code-saver";

export interface CodeFormText {
  name: string;
  namePlaceholder: string;
  nameHelp: string;
  save: string;
  saved: string;
  /** `status` is null when no answer came. `detail` is the English text of the API. */
  describeError: (status: number | null, detail?: string) => string;
}

interface CodeFormProps {
  id: string;
  name: string | null;
  destinationUrl: string | null;
  text: CodeFormText;
  /**
   * The address in the fields. Undefined for a code without one, and null when
   * the fields show that it is wrong: then the form saves nothing.
   */
  getAddress: () => string | null | undefined;
  /** Gets the stored address after a save. */
  onStored: (address: string) => void;
  /** Turns off the checks of the browser, which have the language of the browser. */
  noValidate?: boolean;
  /** For the name, when the address fields have another look. */
  inputClass?: string;
  /** The fields for the address. */
  children?: ReactNode;
}

export const codeInputClass =
  "w-full rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm max-sm:text-base shadow-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 dark:border-gray-700 dark:bg-gray-800 dark:text-white";
export const codeLabelClass =
  "mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300";
export const codeHelpClass = "mt-1 text-xs text-gray-500 dark:text-gray-400";

/** The name and the address of a saved code. */
export function CodeForm({
  id,
  text,
  getAddress,
  onStored,
  noValidate,
  inputClass = codeInputClass,
  children,
  ...stored
}: CodeFormProps) {
  const router = useRouter();
  const [saver] = useState(
    () =>
      new CodeSaver(id, {
        name: stored.name ?? "",
        destinationUrl: stored.destinationUrl ?? undefined,
      }),
  );
  const [name, setName] = useState(stored.name ?? "");
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage(null);
    const address = getAddress();
    if (address === null) return;

    setIsSaving(true);
    const result = await saver.save({ name: name.trim(), destinationUrl: address });
    setIsSaving(false);
    if (!result.isSaved) {
      setMessage({ ok: false, text: text.describeError(result.status, result.detail) });
      return;
    }
    // Show the stored values, but keep an edit made during the save.
    const { name: storedName, destinationUrl: storedAddress } = result.stored;
    if (storedName !== undefined) {
      setName((current) => (current === name ? storedName : current));
    }
    if (storedAddress !== undefined) onStored(storedAddress);
    setMessage({ ok: true, text: text.saved });
    router.refresh();
  }

  return (
    <form
      onSubmit={handleSave}
      noValidate={noValidate}
      className="space-y-4 rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-gray-900"
    >
      <div>
        <label htmlFor="qr-name" className={codeLabelClass}>
          {text.name}
        </label>
        <input
          id="qr-name"
          type="text"
          maxLength={255}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={text.namePlaceholder}
          className={inputClass}
        />
        <p className={codeHelpClass}>{text.nameHelp}</p>
      </div>

      {children}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={isSaving}
          className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white max-sm:min-h-11 shadow-sm transition-colors hover:bg-primary-dark disabled:opacity-50"
        >
          {isSaving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          {text.save}
        </button>
        {message && (
          <span
            role="status"
            className={`inline-flex items-center gap-1 text-sm ${
              message.ok
                ? "text-green-600 dark:text-green-400"
                : "text-red-600 dark:text-red-400"
            }`}
          >
            {message.ok ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            {message.text}
          </span>
        )}
      </div>
    </form>
  );
}
