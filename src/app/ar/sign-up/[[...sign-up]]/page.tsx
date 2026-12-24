import { SignUp } from "@clerk/nextjs";
import type { Metadata } from "next";
import { AuthPageLayout } from "@/components/auth/auth-page-layout";
import { AR_AUTH_TEXT } from "@/lib/ar/content";

export const metadata: Metadata = {
  title: "إنشاء حساب",
  robots: { index: false, follow: false },
};

export default function ArabicSignUpPage() {
  return (
    <AuthPageLayout text={AR_AUTH_TEXT}>
      <SignUp />
    </AuthPageLayout>
  );
}
