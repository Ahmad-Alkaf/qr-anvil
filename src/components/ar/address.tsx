import { Fragment } from "react";
import { getAddressParts } from "@/lib/ar/link";
import { cn } from "@/lib/utils";

/** An address in an Arabic text. On a narrow screen it breaks between its
 * parts, and only a part that is too long breaks at any letter. */
export function Address({ address, className }: { address: string; className?: string }) {
  return (
    <bdi dir="ltr" className={cn("wrap-anywhere", className)}>
      {getAddressParts(address).map((part, index) => (
        <Fragment key={index}>
          {index > 0 && <wbr />}
          {part}
        </Fragment>
      ))}
    </bdi>
  );
}
