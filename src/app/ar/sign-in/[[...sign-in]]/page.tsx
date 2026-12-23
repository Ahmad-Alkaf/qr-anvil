import { SignIn } from "@clerk/nextjs";
import type { Metadata } from "next";
import { AuthPageLayout } from "@/components/auth/auth-page-layout";
import { AR_AUTH_TEXT } from "@/lib/ar/content";

export const metadata: Metadata = {
  title: "تسجيل الدخول",
  robots: { index: false, follow: false },
};

export default function ArabicSignInPage() {
  return (
    <AuthPageLayout text={AR_AUTH_TEXT}>
      <SignIn />
    </AuthPageLayout>
  );
}
