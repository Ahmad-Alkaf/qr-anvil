export const AR_HOME_PATH = "/ar";
export const AR_GENERATOR_PATH = "/ar#generator";
export const AR_SIGN_IN_PATH = "/ar/sign-in";
export const AR_SIGN_UP_PATH = "/ar/sign-up";
export const AR_CODES_PATH = "/ar/dashboard/qr-codes";

/** The English page for an Arabic one. Each Arabic page has one. */
export function getEnglishPath(pathname: string): string {
  return pathname.replace(/^\/ar(?=\/|$)/, "") || "/";
}
