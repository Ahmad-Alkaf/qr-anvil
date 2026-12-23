import { arSA } from "@clerk/localizations/ar-SA";

type ClerkText = typeof arSA;

/**
 * Corrections for the Arabic text of Clerk (`@clerk/localizations`): texts
 * that are still in English, texts with an error, and the words of the rest
 * of the Arabic pages. Only the parts that this site shows are here: sign-in,
 * sign-up, and the account window.
 */
const corrections: ClerkText = {
  locale: "ar-SA",
  backButton: "رجوع",
  badge__default: "الافتراضي",
  badge__requiresAction: "يحتاج إلى إجراء",
  badge__unverified: "غير مؤكد",
  footerActionLink__useAnotherMethod: "اختر طريقة أخرى",
  formFieldError__matchingPasswords: "كلمتا المرور متطابقتان.",
  formFieldError__notMatchingPasswords: "كلمتا المرور غير متطابقتين.",
  formFieldError__verificationLinkExpired: "انتهت صلاحية رابط التحقق. اطلب رابطًا جديدًا.",
  formFieldHintText__optional: "اختياري",
  formFieldInputPlaceholder__confirmDeletionUserAccount: "حذف الحساب",
  formFieldInputPlaceholder__emailAddress: "اكتب بريدك الإلكتروني",
  formFieldInputPlaceholder__emailAddress_username: "البريد الإلكتروني أو اسم المستخدم",
  formFieldInputPlaceholder__firstName: "الاسم الأول",
  formFieldInputPlaceholder__lastName: "اسم العائلة",
  formFieldInputPlaceholder__password: "اكتب كلمة المرور",
  formFieldInputPlaceholder__signUpPassword: "اختر كلمة مرور",
  formFieldInputPlaceholder__username: "اكتب اسم المستخدم",
  formFieldInput__emailAddress_format: "مثال: name@example.com",
  formFieldLabel__emailAddress: "البريد الإلكتروني",
  formFieldLabel__emailAddress_username: "البريد الإلكتروني أو اسم المستخدم",
  formFieldLabel__lastName: "اسم العائلة",
  formFieldLabel__signOutOfOtherSessions: "تسجيل الخروج من جميع الأجهزة الأخرى",
  identityPreviewEditButton__emailAddress: "تعديل البريد الإلكتروني",
  identityPreviewEditButton__identifier: "تعديل بيانات الدخول",
  socialButtonsBlockButton: "المتابعة باستخدام {{provider|titleize}}",
  signIn: {
    accountSwitcher: {
      title: "اختر حسابًا",
      subtitle: "اختر الحساب الذي تريد المتابعة به.",
    },
    alternativeMethods: {
      title: "استخدام طريقة أخرى",
      subtitle: "تواجه مشكلة؟ يمكنك تسجيل الدخول بأي من هذه الطرق.",
      actionText: "لا تملك أيًّا من هذه الطرق؟",
      blockButton__emailCode: "إرسال رمز إلى {{identifier}}",
      blockButton__emailLink: "إرسال رابط إلى {{identifier}}",
      blockButton__password: "تسجيل الدخول بكلمة المرور",
      getHelp: {
        content:
          "إذا واجهت صعوبة في تسجيل الدخول إلى حسابك، فراسلنا بالبريد الإلكتروني وسنساعدك على استعادة الدخول في أقرب وقت.",
        blockButton__emailSupport: "مراسلة الدعم",
      },
    },
    emailCode: {
      title: "افتح بريدك الإلكتروني",
      resendButton: "لم يصلك الرمز؟ أرسله مرة أخرى",
    },
    emailLink: {
      title: "افتح بريدك الإلكتروني",
      formSubtitle: "استخدم رابط التحقق الذي أرسلناه إلى بريدك الإلكتروني",
      resendButton: "لم يصلك الرابط؟ أرسله مرة أخرى",
      loading: { title: "جارٍ تسجيل الدخول..." },
      unusedTab: { title: "يمكنك إغلاق هذه الصفحة" },
      verified: { title: "تم تسجيل الدخول", subtitle: "سننقلك بعد لحظات" },
      verifiedTransferable: {
        title: "تم تأكيد البريد الإلكتروني",
        subtitle: "ارجع إلى الصفحة الأولى للمتابعة",
      },
    },
    forgotPassword: {
      subtitle: "لإعادة تعيين كلمة المرور",
      subtitle_email: "اكتب أولًا الرمز الذي أرسلناه إلى بريدك الإلكتروني",
      resendButton: "لم يصلك الرمز؟ أرسله مرة أخرى",
    },
    password: {
      title: "اكتب كلمة المرور",
      subtitle: "كلمة مرور حسابك في {{applicationName}}",
      actionLink: "استخدام طريقة أخرى",
    },
    passwordCompromised: { title: "كلمة المرور غير آمنة" },
    passwordUntrusted: { title: "كلمة المرور غير آمنة" },
    resetPassword: {
      title: "تعيين كلمة مرور جديدة",
      formButtonPrimary: "حفظ كلمة المرور",
      requiredMessage: "لحماية حسابك، يجب تعيين كلمة مرور جديدة.",
      successMessage: "تم تغيير كلمة المرور. جارٍ تسجيل الدخول، انتظر لحظة.",
    },
    start: {
      title: "تسجيل الدخول إلى {{applicationName}}",
      titleCombined: "المتابعة إلى {{applicationName}}",
      subtitle: "أهلًا بعودتك. سجّل الدخول للمتابعة.",
      subtitleCombined: "أهلًا بعودتك. سجّل الدخول للمتابعة.",
      actionLink: "إنشاء حساب",
    },
  },
  signUp: {
    continue: {
      title: "أكمل بياناتك",
      subtitle: "اكتب البيانات الباقية للمتابعة.",
      actionText: "لديك حساب بالفعل؟",
    },
    emailCode: {
      title: "أكّد بريدك الإلكتروني",
      subtitle: "اكتب الرمز الذي أرسلناه إلى بريدك الإلكتروني",
      formSubtitle: "اكتب الرمز الذي أرسلناه إلى بريدك الإلكتروني",
      resendButton: "لم يصلك الرمز؟ أرسله مرة أخرى",
    },
    emailLink: {
      title: "أكّد بريدك الإلكتروني",
      formSubtitle: "استخدم رابط التحقق الذي أرسلناه إلى بريدك الإلكتروني",
      resendButton: "لم يصلك الرابط؟ أرسله مرة أخرى",
      loading: { title: "جارٍ إنشاء الحساب..." },
      verified: { title: "تم إنشاء الحساب" },
    },
    restrictedAccess: {
      title: "الدخول مقيّد",
      subtitle: "إنشاء الحسابات متوقف الآن. راسل الدعم إن كنت تحتاج إلى حساب.",
      actionText: "لديك حساب بالفعل؟",
      actionLink: "تسجيل الدخول",
      blockButton__emailSupport: "مراسلة الدعم",
    },
    start: {
      title: "إنشاء حساب مجاني",
      titleCombined: "إنشاء حساب مجاني",
      subtitle: "أهلًا بك. اكتب بياناتك للبدء.",
      subtitleCombined: "أهلًا بك. اكتب بياناتك للبدء.",
      actionLink__use_email: "استخدام البريد الإلكتروني",
    },
  },
  reverification: {
    emailCode: {
      title: "نحتاج إلى التحقق منك",
      subtitle: "اكتب الرمز الذي أرسلناه إلى بريدك الإلكتروني للمتابعة",
      formTitle: "رمز التحقق",
      resendButton: "لم يصلك الرمز؟ أرسله مرة أخرى",
    },
    password: {
      title: "نحتاج إلى التحقق منك",
      subtitle: "اكتب كلمة المرور الحالية للمتابعة",
      actionLink: "استخدام طريقة أخرى",
    },
    alternativeMethods: {
      title: "استخدام طريقة أخرى",
      subtitle: "تواجه مشكلة؟ يمكنك التحقق بأي من هذه الطرق.",
      actionText: "لا تملك أيًّا من هذه الطرق؟",
      actionLink: "الحصول على المساعدة",
      blockButton__emailCode: "إرسال رمز إلى {{identifier}}",
      blockButton__password: "المتابعة بكلمة المرور",
    },
  },
  userProfile: {
    navbar: {
      title: "الحساب",
      account: "بياناتي",
      security: "الأمان",
      description: "إدارة بيانات حسابك.",
    },
    deletePage: {
      actionDescription: "اكتب «حذف الحساب» في الحقل للمتابعة.",
      confirm: "حذف الحساب",
    },
    emailAddressPage: {
      title: "إضافة بريد إلكتروني",
      verifyTitle: "تأكيد البريد الإلكتروني",
      formHint: "يجب تأكيد هذا البريد الإلكتروني قبل إضافته إلى حسابك.",
      emailCode: {
        formSubtitle: "اكتب رمز التحقق الذي أرسلناه إلى {{identifier}}",
        resendButton: "لم يصلك الرمز؟ أرسله مرة أخرى",
      },
      emailLink: {
        formHint: "سنرسل رابط تحقق إلى هذا البريد الإلكتروني.",
        formSubtitle: "افتح رابط التحقق الذي أرسلناه إلى {{identifier}}",
        resendButton: "لم يصلك الرابط؟ أرسله مرة أخرى",
      },
    },
    profilePage: {
      fileDropAreaHint: "صورة JPG أو PNG أو GIF أو WebP حتى 10 ميغابايت.",
      successMessage: "حدّثنا بياناتك.",
    },
    start: {
      headerTitle__account: "بيانات الحساب",
      activeDevicesSection: { destructiveAction: "تسجيل الخروج من الجهاز" },
      connectedAccountsSection: { subtitle__disconnected: "هذا الحساب غير متصل الآن." },
      dangerSection: { title: "حذف الحساب" },
      emailAddressesSection: {
        title: "البريد الإلكتروني",
        primaryButton: "إضافة بريد إلكتروني",
        destructiveAction: "حذف البريد الإلكتروني",
        detailsAction__nonPrimary: "جعله البريد الرئيسي",
        detailsAction__primary: "إكمال التأكيد",
        detailsAction__unverified: "تأكيد البريد",
      },
    },
  },
  unstable__errors: {
    action_blocked: "تعذّر إكمال هذا الإجراء. حاول لاحقًا، أو راسل الدعم إن تكرر ذلك.",
    captcha_invalid: "تعذّر إكمال التحقق الأمني. حدّث الصفحة ثم حاول مرة أخرى.",
    captcha_unavailable: "تعذّر إكمال التحقق الأمني. حدّث الصفحة ثم حاول مرة أخرى.",
    external_account_not_found: "لم نجد هذا الحساب. أنشئ حسابًا، أو سجّل الدخول بحساب آخر.",
    form_identifier_exists__email_address:
      "يوجد حساب بهذا البريد الإلكتروني. سجّل الدخول، أو استخدم بريدًا آخر.",
    form_identifier_exists__username: "اسم المستخدم هذا محجوز. اختر اسمًا آخر.",
    form_identifier_not_found: "لا يوجد حساب بهذه البيانات.",
    form_new_password_matches_current: "كلمة المرور الجديدة مطابقة للحالية. اختر كلمة أخرى.",
    form_param_format_invalid__email_address: "اكتب بريدًا إلكترونيًا صحيحًا.",
    form_param_max_length_exceeded__first_name: "الاسم الأول لا يزيد على 256 حرفًا.",
    form_param_max_length_exceeded__last_name: "اسم العائلة لا يزيد على 256 حرفًا.",
    form_password_length_too_short: "كلمة المرور قصيرة. اكتب 8 أحرف على الأقل.",
    form_password_matches_identifier:
      "كلمة المرور مطابقة لبريدك أو لاسم المستخدم. اختر كلمة أخرى لحماية حسابك.",
    form_password_not_strong_enough: "كلمة المرور ضعيفة.",
    form_password_or_identifier_incorrect:
      "البريد الإلكتروني أو كلمة المرور غير صحيحة. حاول مرة أخرى.",
    form_password_pwned: "ظهرت كلمة المرور هذه في تسريب بيانات. اختر كلمة أخرى.",
    form_password_pwned__sign_in:
      "ظهرت كلمة المرور هذه في تسريب بيانات. أعد تعيينها للمتابعة.",
    form_password_size_in_bytes_exceeded: "كلمة المرور طويلة جدًا. اختصرها.",
    form_password_untrusted__sign_in:
      "قد تكون كلمة المرور مكشوفة. لحماية حسابك، سجّل الدخول بطريقة أخرى، ثم أعد تعيينها.",
    form_password_validation_failed: "كلمة المرور غير صحيحة.",
    form_username_invalid_length: "اسم المستخدم من {{min_length}} إلى {{max_length}} حرفًا.",
    oauth_access_denied: "لم تسمح بالوصول إلى حسابك.",
    session_exists: "أنت مسجّل الدخول بالفعل.",
    signup_rate_limit_exceeded: "طلبات كثيرة. انتظر قليلًا ثم حاول مرة أخرى.",
    something_went_wrong: "حدث خطأ. حاول مرة أخرى.",
    ticket_expired_code: "انتهت صلاحية هذا الرابط. اطلب رابطًا جديدًا.",
    ticket_invalid_code: "هذا الرابط غير صالح أو استُخدم من قبل. اطلب رابطًا جديدًا.",
    too_many_requests: "طلبات كثيرة. انتظر قليلًا ثم حاول مرة أخرى.",
    passwordComplexity: {
      maximumLength: "أقل من {{length}} حرفًا",
      minimumLength: "{{length}} أحرف أو أكثر",
      requireLowercase: "حرف إنجليزي صغير",
      requireUppercase: "حرف إنجليزي كبير",
      sentencePrefix: "يجب أن تحتوي كلمة المرور على",
    },
    zxcvbn: {
      couldBeStronger: "كلمة المرور مقبولة، ويمكن أن تكون أقوى. أضف أحرفًا أخرى.",
      goodPassword: "كلمة المرور مناسبة.",
      notEnough: "كلمة المرور ضعيفة.",
    },
  },
};

type TextTree = { [key: string]: string | TextTree | undefined };

function merge(base: TextTree, changes: TextTree): TextTree {
  const result = { ...base };
  for (const [key, change] of Object.entries(changes)) {
    const current = result[key];
    result[key] =
      typeof change === "object" && typeof current === "object"
        ? merge(current, change)
        : change;
  }
  return result;
}

export const arabicClerkText = merge(arSA as TextTree, corrections as TextTree) as ClerkText;
