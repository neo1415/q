import Link from "next/link";

import { buttonClassName } from "@capital-q/ui/button";
import { ErrorState } from "@capital-q/ui/states";

/**
 * The feed could not be read: a fault, said as one (ErrorState, so Q's
 * screen manifest reads an ERROR notice, not an empty feed), with a way
 * to try again. Never "no companies": a failed read says nothing about
 * the market.
 */
export function FeedUnavailable({
  translate: t,
}: {
  readonly translate: (english: string) => string;
}) {
  return (
    <ErrorState
      data-discover-feed-unavailable
      title={t("Your feed couldn't be loaded.")}
      description={t(
        "This is not an empty feed: Capital Q couldn't load your companies just now. Nothing is wrong with your mandate.",
      )}
      action={
        <Link href="/discover" className={buttonClassName("secondary")}>
          {t("Try again")}
        </Link>
      }
    />
  );
}
