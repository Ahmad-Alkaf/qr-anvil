/** The page of an account in one service. */
export interface AccountPage {
  service: string;
  address: string;
}

const SERVICES = [
  {
    service: "انستقرام",
    pattern: /^(?!.{31})[a-z0-9_]+(?:\.[a-z0-9_]+)*$/i,
    start: "https://www.instagram.com/",
  },
  {
    service: "تيك توك",
    pattern: /^(?=.{2,24}$)[a-z0-9_]+(?:\.[a-z0-9_]+)*$/i,
    start: "https://www.tiktok.com/@",
  },
  {
    service: "سناب شات",
    pattern: /^(?=.{3,15}$)[a-z][a-z0-9_]*(?:[.-][a-z0-9_]+)*$/i,
    start: "https://www.snapchat.com/@",
  },
  { service: "X", pattern: /^[a-z0-9_]{1,15}$/i, start: "https://x.com/" },
] as const;

/** The pages that an account name can mean. A service is not in the list when
 * it does not permit the name. */
export function getAccountPages(name: string): AccountPage[] {
  return SERVICES.filter(({ pattern }) => pattern.test(name)).map(({ service, start }) => ({
    service,
    address: `${start}${name}`,
  }));
}
