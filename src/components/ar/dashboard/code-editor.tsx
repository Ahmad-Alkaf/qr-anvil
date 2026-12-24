"use client";

import { useState } from "react";
import { AR_PREVIEW_TEXT } from "@/components/ar/preview-text";
import { CodeDownloads } from "@/components/dashboard/code-downloads";
import { CodeForm, type CodeFormText } from "@/components/dashboard/code-form";
import type { QRCodeActionsProps } from "@/components/dashboard/qr-code-actions";
import {
  getDestinationAddress,
  getDestinationContent,
  getPresentType,
  readDestination,
  type Destination,
} from "@/lib/ar/destination";
import type { FormProblem } from "@/lib/ar/form";
import { getDefaultCodeName } from "@/lib/ar/format";
import { describeApiError, describeRenderError } from "@/lib/ar/messages";
import type { QRTypeValue } from "@/lib/qr";
import { cn } from "@/lib/utils";
import { ContentFields, getProblemFieldId } from "../generator/content-fields";
import { inputClass, linkClass } from "../styles";
import { useFieldProblem } from "../use-field-problem";

const TEXT: Omit<CodeFormText, "namePlaceholder"> = {
  name: "اسم الباركود",
  nameHelp: "يظهر لك وحدك في قائمتك، ولا يظهر عند المسح.",
  save: "حفظ التغييرات",
  saved: "تم الحفظ",
  describeError: describeApiError,
};

const PROBLEM_TEXT: Partial<Record<FormProblem, string>> = {
  "not-a-link": "هذا ليس رابطًا كاملًا. اكتبه مثل: example.com.",
  "too-long": "هذا الرابط طويل جدًا. استخدم رابطًا أقصر.",
};

/** The files and the edit form of a saved code, in Arabic. */
export function ArabicCodeEditor(props: QRCodeActionsProps) {
  const [storedAddress, setStoredAddress] = useState(props.destinationUrl ?? "");
  const stored = readDestination(storedAddress);
  const [destination, setDestination] = useState(stored);
  const problem = useFieldProblem();
  const { type, form } = destination;
  const content = getDestinationContent(destination);
  const presentType = getPresentType({
    type: props.type as QRTypeValue,
    isDirect: props.isDirect,
    destinationUrl: storedAddress,
  });

  const change = (next: Destination) => {
    setDestination(next);
    problem.hide();
  };
  const getAddress = () => {
    if (props.isDirect) return undefined;
    // The fields can write the same address in another way.
    if (JSON.stringify(destination) === JSON.stringify(stored)) return storedAddress;
    const address = getDestinationAddress(destination);
    if (address === null) {
      problem.show();
      document.getElementById(getProblemFieldId(type, content))?.focus();
    }
    return address;
  };

  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-[auto_1fr]">
      <CodeDownloads
        code={props}
        previewText={AR_PREVIEW_TEXT}
        describeError={describeRenderError}
      />
      <CodeForm
        id={props.id}
        name={props.name}
        destinationUrl={props.destinationUrl}
        text={{ ...TEXT, namePlaceholder: getDefaultCodeName(presentType) }}
        getAddress={getAddress}
        onStored={(address) => {
          setStoredAddress(address);
          // Keep an edit made during the save.
          setDestination((current) =>
            current === destination ? readDestination(address) : current,
          );
        }}
        noValidate
        inputClass={inputClass}
      >
        {!props.isDirect && (
          <div>
            <ContentFields
              key={type}
              type={type}
              form={form}
              content={content}
              showProblem={problem.isShown}
              problemText={PROBLEM_TEXT}
              onChange={(changes) => change({ type, form: { ...form, ...changes } })}
              onLeave={() => {
                if (content.status === "invalid") problem.showAfterPress();
              }}
            />
            {stored.type === "WHATSAPP" && (
              <button
                type="button"
                onClick={() =>
                  change({ type: type === "WHATSAPP" ? "URL" : "WHATSAPP", form })
                }
                className={cn(linkClass, "min-h-11 text-start text-sm")}
              >
                {type === "WHATSAPP"
                  ? "افتح رابطًا آخر بدل محادثة واتساب"
                  : "العودة إلى محادثة واتساب"}
              </button>
            )}
            <p className="mt-2 text-sm leading-6 text-gray-400">
              غيّر ما يفتحه الباركود متى شئت. يبقى الباركود المطبوع كما هو، ويفتح المسح التالي ما
              تحفظه هنا.
            </p>
          </div>
        )}
      </CodeForm>
    </div>
  );
}
