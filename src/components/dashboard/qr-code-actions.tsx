"use client";

import { useState } from "react";
import { MAX_DESTINATION_LENGTH } from "@/lib/qr";
import { getRenderErrorMessage } from "@/lib/qr-styling-options";
import { CodeDownloads, type CodeImage } from "./code-downloads";
import {
  CodeForm,
  codeHelpClass,
  codeInputClass,
  codeLabelClass,
  type CodeFormText,
} from "./code-form";

export interface QRCodeActionsProps extends CodeImage {
  id: string;
  isDirect: boolean;
  name: string | null;
  destinationUrl: string | null;
}

const TEXT: Omit<CodeFormText, "namePlaceholder"> = {
  name: "Name",
  nameHelp: "A label for your dashboard. It is not encoded in the QR code.",
  save: "Save changes",
  saved: "Saved",
  describeError: (_status, detail) => detail || "Failed to save changes",
};

/** The files and the edit form of a saved code. The Arabic pages have their
 * own in `components/ar/dashboard/code-editor.tsx`. */
export function QRCodeActions(props: QRCodeActionsProps) {
  const [address, setAddress] = useState(props.destinationUrl ?? "");

  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-[auto_1fr]">
      <CodeDownloads
        code={props}
        describeError={(error, context) =>
          getRenderErrorMessage(error, context) ??
          "Failed to render the QR code. Please try again."
        }
      />
      <CodeForm
        id={props.id}
        name={props.name}
        destinationUrl={props.destinationUrl}
        text={{ ...TEXT, namePlaceholder: `${props.type} QR Code` }}
        getAddress={() => (props.isDirect ? undefined : address.trim())}
        onStored={(stored) =>
          setAddress((current) => (current === address ? stored : current))
        }
      >
        {!props.isDirect && (
          <div>
            <label htmlFor="qr-destination" className={codeLabelClass}>
              Destination URL
            </label>
            <input
              id="qr-destination"
              type="url"
              dir="ltr"
              required
              maxLength={MAX_DESTINATION_LENGTH}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="https://example.com"
              className={codeInputClass}
            />
            <p className={codeHelpClass}>
              Change where scans go without reprinting the QR code. The change applies
              to the next scan.
            </p>
            {props.destinationUrl?.startsWith("https://wa.me/") && (
              <p className={codeHelpClass}>
                To use another WhatsApp number, replace the digits after wa.me/. Start
                with the country code, without + or 00, for example 447700900123.
              </p>
            )}
          </div>
        )}
      </CodeForm>
    </div>
  );
}
