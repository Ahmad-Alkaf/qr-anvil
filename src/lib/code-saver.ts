export interface CodeValues {
  name: string;
  destinationUrl: string;
}

export type SaveResult =
  /** The values that the server has now, as far as its answer tells. */
  | { isSaved: true; stored: Partial<CodeValues> }
  /** `status` is null when no answer came. `detail` is the English text of the API. */
  | { isSaved: false; status: number | null; detail?: string };

/**
 * Saves the name and the address of one code. It sends only a value that is
 * not the stored one: a page that was open for a long time must not write back
 * an old name with a new address, or an old address with a new name.
 */
export class CodeSaver {
  constructor(
    private readonly id: string,
    /** A value is missing when it is not known. */
    private stored: Partial<CodeValues>,
  ) {}

  async save(values: Partial<CodeValues>): Promise<SaveResult> {
    const changes: Partial<CodeValues> = {};
    for (const field of ["name", "destinationUrl"] as const) {
      const value = values[field];
      if (value !== undefined && value !== this.stored[field]) changes[field] = value;
    }

    let response: Response;
    try {
      response = await fetch(`/api/qr/${this.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(changes),
      });
    } catch {
      this.forget(changes);
      return { isSaved: false, status: null };
    }
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      if (response.status >= 500) this.forget(changes);
      const errors = data?.details?.properties;
      const detail = errors?.destinationUrl?.errors?.[0] ?? errors?.name?.errors?.[0];
      return { isSaved: false, status: response.status, detail: detail || data?.error };
    }

    this.forget(changes);
    const stored: Partial<CodeValues> = {};
    if (typeof data?.destinationUrl === "string") stored.destinationUrl = data.destinationUrl;
    // A code without a name has null.
    if (data?.name === null || typeof data?.name === "string") stored.name = data.name ?? "";
    this.stored = { ...this.stored, ...stored };
    return { isSaved: true, stored };
  }

  /** The server can have stored a value when its answer is lost, so the next
   * save sends the value again. */
  private forget(changes: Partial<CodeValues>) {
    this.stored = { ...this.stored };
    for (const field of Object.keys(changes) as (keyof CodeValues)[]) delete this.stored[field];
  }
}
