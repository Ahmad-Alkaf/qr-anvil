import {
  downloadCancelsRequests,
  postInBackground,
  waitAtMost,
  type BackgroundPost,
} from "@/lib/background-request";
import { EXPORT_SIZE } from "@/lib/qr-export";
import type { QRGenerateInput } from "@/lib/qr";
import type { Design } from "./draft";
import type { ArQRType } from "./form";

/** The design of a code, as the API reads it. */
export type VisualPayload = Omit<QRGenerateInput, "type" | "content" | "isDirect">;
export type GeneratePayload = QRGenerateInput & { type: ArQRType };

/** The design in the field names of the API. */
export function getVisualPayload(design: Design, logo: { image: string } | null): VisualPayload {
  return {
    foregroundColor: design.foreground,
    backgroundColor: getBackground(design),
    size: EXPORT_SIZE,
    errorCorrection: design.errorCorrection,
    dotType: design.dotType,
    cornerSquareType: design.cornerSquareType,
    cornerDotType: design.cornerDotType,
    logoSize: design.logoSize,
    logoMargin: design.logoMargin,
    logoOverscan: design.logoOverscan,
    logoUrl: logo?.image ?? null,
  };
}

export function getBackground(design: Design): string {
  return design.isTransparent ? "transparent" : design.background;
}

/** Only the fields that changed, so a saved logo is not sent again. All fields
 * when the earlier design is not known. */
export function getChangedFields(
  before: VisualPayload | null,
  after: VisualPayload,
): Partial<VisualPayload> {
  if (!before) return after;
  return Object.fromEntries(
    Object.entries(after).filter(
      ([field, value]) => before[field as keyof VisualPayload] !== value,
    ),
  );
}

/** A failed request. The status is null when no answer came. */
export class ApiError extends Error {
  constructor(public readonly status: number | null) {
    super(`The request failed: ${status ?? "no answer"}`);
    this.name = "ApiError";
  }
}

async function send(
  method: "POST" | "PATCH",
  url: string,
  body: unknown,
  options: RequestInit = {},
): Promise<Record<string, unknown>> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError(null);
  }
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status);
  return data && typeof data === "object" ? (data as Record<string, unknown>) : {};
}

export interface EditableCode {
  id: string;
  /** The short link in the printed code. */
  shortLink: string;
  /** False when an earlier try, whose answer was lost, can have made the code:
   * then the server keeps the design of that try. */
  hasSentDesign: boolean;
}

/** A short link that the server keeps for one type and one content. */
export interface Reservation {
  id: string;
  type: ArQRType;
  content: string;
}

/**
 * Creates an editable code: it reserves a short link, and it activates it.
 *
 * `keepReservation` gets each new reservation. Give it back at the next try:
 * when the answer of an activation is lost, the server then returns the code
 * that it made, and the user does not get the same code two times.
 */
export async function createEditableCode(
  payload: GeneratePayload & { name?: string },
  earlier: Reservation | null,
  keepReservation: (reservation: Reservation) => void,
): Promise<EditableCode> {
  const { type, content } = payload;
  const reserve = async () => {
    const data = await send("POST", "/api/qr/reservations", { type, content });
    if (typeof data.reservationId !== "string") throw new ApiError(500);
    const reservation = { id: data.reservationId, type, content };
    keepReservation(reservation);
    return reservation;
  };
  const activate = async ({ id }: Reservation, hasSentDesign: boolean) => {
    const data = await send("POST", `/api/qr/reservations/${id}/activate`, payload);
    if (typeof data.id !== "string" || typeof data.qrData !== "string") {
      throw new ApiError(500);
    }
    return { id: data.id, shortLink: data.qrData, hasSentDesign };
  };

  if (earlier?.type === type && earlier.content === content) {
    try {
      return await activate(earlier, false);
    } catch (error) {
      // The reservation ended after one hour: make a new one.
      const isGone =
        error instanceof ApiError && (error.status === 404 || error.status === 409);
      if (!isGone) throw error;
    }
  }
  return activate(await reserve(), true);
}

export function saveDesign(
  id: string,
  fields: Partial<VisualPayload>,
  options?: Pick<RequestInit, "keepalive">,
): Promise<unknown> {
  return send("PATCH", `/api/qr/${encodeURIComponent(id)}`, fields, options);
}

/** The server also answers 200 when it knows no user and saves nothing, for
 * example with a session that ended a moment ago. */
function isSavedAnswer(answer: unknown): boolean {
  return (
    typeof answer === "object" && answer !== null && "saved" in answer && answer.saved === true
  );
}

/** The longest time that a download waits for a request that it would cancel. */
const MAX_WAIT_BEFORE_DOWNLOAD_MS = 4000;

/**
 * Records the normal codes that the user downloads: it counts each code (only
 * its type, never the content), and it saves a copy for a signed-in user. Call
 * it before the download starts: see `lib/background-request.ts`. A failure
 * does not stop the download.
 *
 * Another format of the same code is not a new code. A copy that was not saved
 * is sent again with the next download.
 */
export function createCodeRecorder() {
  let countedCode: string | null = null;
  let copy: { code: string; isSaved: Promise<boolean> } | null = null;

  return async function record(payload: GeneratePayload, isSignedIn: boolean) {
    const code = JSON.stringify(payload);
    const requests: BackgroundPost[] = [];
    if (countedCode !== code) {
      countedCode = code;
      requests.push(postInBackground("/api/qr/track", JSON.stringify({ type: payload.type })));
    }
    if (isSignedIn && copy?.code !== code) {
      const request = postInBackground("/api/qr/generate", code);
      const newCopy = { code, isSaved: request.answer.then(isSavedAnswer) };
      copy = newCopy;
      void newCopy.isSaved.then((isSaved) => {
        if (!isSaved && copy === newCopy) copy = null;
      });
      requests.push(request);
    }
    const isSaved = isSignedIn ? copy?.isSaved : undefined;

    const atRisk = requests.filter(({ keepalive }) => !keepalive);
    if (atRisk.length > 0 && downloadCancelsRequests()) {
      await waitAtMost(
        Promise.all(atRisk.map(({ done }) => done)),
        MAX_WAIT_BEFORE_DOWNLOAD_MS,
      );
    }
    // A promise in an object: the download does not wait for the server.
    return { isSaved };
  };
}

/** Counts a new editable code, the same as a normal one. */
export function countEditableCode(type: ArQRType) {
  postInBackground("/api/qr/track", JSON.stringify({ type }));
}
