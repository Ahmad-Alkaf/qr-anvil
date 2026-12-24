export type PageLanguage = "ar" | "en";

/**
 * The language of a page for a person who comes from a scan: the first one of
 * the `Accept-Language` header that we have. English when there is none.
 */
export function getPageLanguage(acceptLanguage: string | null): PageLanguage {
  const wanted = (acceptLanguage ?? "")
    .split(",")
    .map((part) => {
      const [tag, ...parameters] = part.trim().toLowerCase().split(/\s*;\s*/);
      const quality = parameters.find((parameter) => parameter.startsWith("q="));
      return { language: tag.split("-")[0], quality: quality ? Number(quality.slice(2)) : 1 };
    })
    .filter(({ language, quality }) => /^(?:ar|en)$/.test(language) && quality > 0)
    // The sort keeps the sequence of equal values.
    .sort((a, b) => b.quality - a.quality);
  return wanted[0]?.language === "ar" ? "ar" : "en";
}
