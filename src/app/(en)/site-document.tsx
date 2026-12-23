import { ClerkProvider } from "@clerk/nextjs";
import { dark } from "@clerk/ui/themes";
import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";
import { JsonLd } from "@/components/seo/json-ld";
import { jsonLdGraph, organizationJsonLd, webSiteJsonLd } from "@/lib/seo";

interface SiteDocumentProps {
  /** The classes with the font variables. Each caller loads the fonts itself. */
  fontClassName: string;
  children: React.ReactNode;
}

/** The HTML document of the English pages, with the header and the footer. */
export function SiteDocument({ fontClassName, children }: SiteDocumentProps) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`dark ${fontClassName} h-full antialiased`}
    >
      <head>
        {/* Site-wide entities. Pages add their own nodes (FAQ, HowTo, breadcrumbs). */}
        <JsonLd data={jsonLdGraph(organizationJsonLd(), webSiteJsonLd())} />
      </head>
      <body className="min-h-full flex flex-col font-sans">
        <ClerkProvider appearance={{ theme: dark }}>
          <Header />
          <main className="flex-1">{children}</main>
          <Footer />
        </ClerkProvider>
      </body>
    </html>
  );
}
