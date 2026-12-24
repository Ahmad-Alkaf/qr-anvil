import { Eye, EyeOff } from "lucide-react";
import { useRef, useState } from "react";
import {
  readWifiPassword,
  type ArQRType,
  type ContentForm,
  type FormContent,
  type FormProblem,
  type WifiSecurity,
} from "@/lib/ar/form";
import { ACCOUNT_SERVICE_TEXT, FORM_PROBLEM_TEXT } from "@/lib/ar/messages";
import { isSharedFile, toReadableAddress } from "@/lib/ar/link";
import {
  FULL_NUMBER_EXAMPLE,
  OTHER_COUNTRY,
  parsePhone,
  PHONE_COUNTRIES,
} from "@/lib/ar/phone";
import { MAX_CONTENT_LENGTH } from "@/lib/qr";
import { isTouchDevice } from "@/lib/touch-device";
import { cn } from "@/lib/utils";
import { Address } from "../address";
import { inputClass, linkClass, secondaryButtonClass } from "../styles";
import { Field, getFieldProps } from "./field";
import { FileHelp } from "./file-help";

const MAIN_FIELD_ID: Record<ArQRType, string> = {
  URL: "ar-link",
  WIFI: "ar-wifi-name",
  WHATSAPP: "ar-phone",
  PLAIN_TEXT: "ar-text",
};

const WIFI_PASSWORD_ID = "ar-wifi-password";

/** The field that the user must correct. */
export function getProblemFieldId(type: ArQRType, content: FormContent): string {
  return type === "WIFI" && content.status === "invalid"
    ? WIFI_PASSWORD_ID
    : MAIN_FIELD_ID[type];
}

const EMPTY_TEXT: Record<ArQRType, string> = {
  URL: "ألصق الرابط أولًا.",
  WIFI: "اكتب اسم الشبكة أولًا.",
  WHATSAPP: "اكتب رقم واتساب أولًا.",
  PLAIN_TEXT: "اكتب النص أولًا.",
};

interface ContentFieldsProps {
  type: ArQRType;
  form: ContentForm;
  content: FormContent;
  /** True after the user left a field, or tried to continue. */
  showProblem: boolean;
  /** Texts for a page where the text of the generator is not correct. */
  problemText?: Partial<Record<FormProblem, string>>;
  /** Shows how to get a link for a file before the user enters something. */
  hasFileHelp?: boolean;
  onChange: (changes: Partial<ContentForm>) => void;
  onLeave: () => void;
}

export function ContentFields(props: ContentFieldsProps) {
  switch (props.type) {
    case "URL":
      return <LinkField {...props} />;
    case "WIFI":
      return <WifiFields {...props} />;
    case "WHATSAPP":
      return <WhatsAppFields {...props} />;
    case "PLAIN_TEXT":
      return <TextField {...props} />;
  }
}

function getProblemText({ type, content, showProblem, problemText }: ContentFieldsProps) {
  if (content.status === "ok") return undefined;
  if (content.status === "empty") return showProblem ? EMPTY_TEXT[type] : undefined;
  // The user can cause this one with a tile, away from the field.
  const isUrgent = content.problem === "own-short-link";
  if (!showProblem && !isUrgent) return undefined;
  return problemText?.[content.problem] ?? FORM_PROBLEM_TEXT[content.problem];
}

function LinkField(props: ContentFieldsProps) {
  const { form, content, hasFileHelp, onChange, onLeave } = props;
  const id = MAIN_FIELD_ID.URL;
  const problem = getProblemText(props);
  const { found, accounts = [] } = content.status === "invalid" ? content : {};
  const block = useRef<HTMLDivElement>(null);
  const accept = (address: string) => {
    onChange({ link: address });
    // The button that the user pressed goes away. On a touch device the focus
    // stays out of the field, because the keyboard would cover the code.
    (isTouchDevice() ? block.current : document.getElementById(id))?.focus();
  };
  const error = problem && (
    <>
      {accounts.length > 0 ? ACCOUNT_SERVICE_TEXT : problem}{" "}
      {accounts.length > 0 && (
        <span className="mt-1.5 flex flex-wrap gap-2">
          {accounts.map(({ service, address }) => (
            <button
              key={service}
              type="button"
              onClick={() => accept(address)}
              className={secondaryButtonClass}
            >
              {service}
            </button>
          ))}
        </span>
      )}
      {found && (
        <button
          type="button"
          onClick={() => accept(found)}
          className={cn(linkClass, "text-start")}
        >
          استخدم <Address address={found} />
        </button>
      )}
    </>
  );
  const address = content.status === "ok" ? toReadableAddress(content.content) : "";
  const isChanged = address !== "" && address !== toReadableAddress(form.link.trim());
  const isFile = content.status === "ok" && isSharedFile(content.content);
  const isFileName = content.status === "invalid" && content.problem === "file-name";
  return (
    <div ref={block} tabIndex={-1} className="outline-none">
      <Field
        id={id}
        label="الرابط"
        error={error}
        hint={
          (isChanged || isFile) && (
            <>
              {isChanged && (
                <>
                  سيفتح الباركود: <Address address={address} className="text-gray-200" />
                </>
              )}
              {isFile && (
                <span className="block">
                  تأكد أن الملف متاح لكل من لديه الرابط، وإلا فلن يفتح عند المسح.
                </span>
              )}
            </>
          )
        }
      >
        <input
          {...getFieldProps(id, error)}
          type="text"
          inputMode="url"
          dir="ltr"
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="done"
          placeholder="https://example.com"
          value={form.link}
          onChange={(event) => onChange({ link: event.target.value })}
          onBlur={onLeave}
          className={inputClass}
        />
      </Field>
      {(hasFileHelp ? content.status === "empty" || isFileName : isFileName && error) && (
        <FileHelp hasEditableTip={hasFileHelp} />
      )}
    </div>
  );
}

const SECURITY_NAMES: Record<WifiSecurity, string> = {
  WPA: "WPA / WPA2 / WPA3",
  WEP: "WEP",
  nopass: "بدون كلمة مرور",
};

const EDGE_SPACE_TEXT = "توجد مسافة في أول الكلمة أو آخرها. احذفها إن لم تكن مقصودة.";
const DIGITS_TEXT =
  "كتبت أرقامًا عربية (١٢٣). نضعها في الباركود هكذا (123)، لأن شبكات الواي فاي لا تقبل غيرها.";
const hasEdgeSpace = (value: string) => value !== "" && value !== value.trim();

function WifiFields(props: ContentFieldsProps) {
  const { form, content, showProblem, onChange, onLeave } = props;
  const [isVisible, setIsVisible] = useState(false);
  const problem = getProblemText(props);
  const nameError = content.status === "empty" ? problem : undefined;
  const passwordError = content.status === "invalid" ? problem : undefined;
  return (
    <div className="space-y-4">
      <Field
        id={MAIN_FIELD_ID.WIFI}
        label="اسم الشبكة"
        error={nameError}
        notice={hasEdgeSpace(form.wifiName) && showProblem && EDGE_SPACE_TEXT}
        hint="اكتبه كما يظهر في الجوال، بالأحرف الكبيرة والصغيرة نفسها."
      >
        <input
          {...getFieldProps(MAIN_FIELD_ID.WIFI, nameError)}
          type="text"
          // Empty "auto" fields go to the left side.
          dir={form.wifiName ? "auto" : undefined}
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          value={form.wifiName}
          onChange={(event) => onChange({ wifiName: event.target.value })}
          onBlur={onLeave}
          className={inputClass}
        />
      </Field>
      <Field id="ar-wifi-security" label="الحماية">
        <select
          id="ar-wifi-security"
          value={form.wifiSecurity}
          onChange={(event) => onChange({ wifiSecurity: event.target.value as WifiSecurity })}
          className={inputClass}
        >
          {Object.entries(SECURITY_NAMES).map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </select>
      </Field>
      {form.wifiSecurity !== "nopass" && (
        <Field
          id={WIFI_PASSWORD_ID}
          label="كلمة المرور"
          error={passwordError}
          notice={
            readWifiPassword(form.wifiPassword).hasNewDigits
              ? DIGITS_TEXT
              : hasEdgeSpace(form.wifiPassword) && showProblem && EDGE_SPACE_TEXT
          }
        >
          <div className="relative" dir="ltr">
            <input
              {...getFieldProps(WIFI_PASSWORD_ID, passwordError)}
              type={isVisible ? "text" : "password"}
              autoCapitalize="none"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              value={form.wifiPassword}
              onChange={(event) => onChange({ wifiPassword: event.target.value })}
              onBlur={onLeave}
              className={cn(inputClass, "pe-12")}
            />
            <button
              type="button"
              onClick={() => setIsVisible(!isVisible)}
              aria-label={isVisible ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
              className="absolute inset-y-0 end-0 flex w-12 items-center justify-center text-gray-400 hover:text-white"
            >
              {isVisible ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
            </button>
          </div>
        </Field>
      )}
      <label className="flex min-h-11 items-center gap-3 text-sm text-gray-200">
        <input
          type="checkbox"
          checked={form.wifiHidden}
          onChange={(event) => onChange({ wifiHidden: event.target.checked })}
          className="h-5 w-5 accent-primary-600"
        />
        الشبكة مخفية (لا يظهر اسمها في قائمة الشبكات)
      </label>
    </div>
  );
}

function WhatsAppFields(props: ContentFieldsProps) {
  const { form, onChange, onLeave } = props;
  const id = MAIN_FIELD_ID.WHATSAPP;
  const error = getProblemText(props);
  const phone = parsePhone(form.phoneCountry, form.phone);
  const isOther = form.phoneCountry === OTHER_COUNTRY;
  return (
    <div className="space-y-4">
      <Field id="ar-phone-country" label="الدولة">
        <select
          id="ar-phone-country"
          value={form.phoneCountry}
          onChange={(event) => onChange({ phoneCountry: event.target.value })}
          className={inputClass}
        >
          {PHONE_COUNTRIES.map(({ code, name }) => (
            <option key={code} value={code}>
              {`${name} (\u200e+${code})`}
            </option>
          ))}
          <option value={OTHER_COUNTRY}>دولة أخرى</option>
        </select>
      </Field>
      <Field
        id={id}
        label="رقم واتساب"
        error={error}
        hint={
          phone.status === "ok" ? (
            <>
              سيفتح الباركود محادثة مع:{" "}
              <bdi dir="ltr" className="text-gray-200">
                +{phone.number}
              </bdi>
              {phone.isUnusualLength && (
                <span className="block text-amber-300">
                  عدد الأرقام غير معتاد لهذه الدولة. تأكد من الرقم.
                </span>
              )}
            </>
          ) : (
            isOther && "اكتب الرقم كاملًا مع رمز الدولة."
          )
        }
      >
        <input
          {...getFieldProps(id, error)}
          type="tel"
          dir="ltr"
          autoComplete="off"
          placeholder={isOther ? FULL_NUMBER_EXAMPLE : undefined}
          value={form.phone}
          onChange={(event) => onChange({ phone: event.target.value })}
          onBlur={onLeave}
          className={inputClass}
        />
      </Field>
      <Field
        id="ar-message"
        label="رسالة جاهزة (اختياري)"
        hint="تظهر مكتوبة للزبون، ويرسلها هو."
      >
        <textarea
          {...getFieldProps("ar-message")}
          rows={2}
          dir={form.message ? "auto" : undefined}
          maxLength={1000}
          value={form.message}
          onChange={(event) => onChange({ message: event.target.value })}
          placeholder="السلام عليكم، أريد أن أطلب..."
          className={inputClass}
        />
      </Field>
    </div>
  );
}

function TextField(props: ContentFieldsProps) {
  const { form, onChange, onLeave } = props;
  const id = MAIN_FIELD_ID.PLAIN_TEXT;
  const error = getProblemText(props);
  return (
    <Field
      id={id}
      label="النص"
      error={error}
      hint="يظهر النص على شاشة من يمسح الباركود. النص القصير أسهل في المسح."
    >
      <textarea
        {...getFieldProps(id, error)}
        rows={4}
        dir={form.text ? "auto" : undefined}
        maxLength={MAX_CONTENT_LENGTH}
        value={form.text}
        onChange={(event) => onChange({ text: event.target.value })}
        onBlur={onLeave}
        className={inputClass}
      />
    </Field>
  );
}
