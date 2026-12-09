import { useEffect } from "react";

/** Same suffix as the root layout's `metadata.title.template`. */
export const TITLE_SUFFIX = " · YAMTG DB";

/**
 * Sets `document.title` to `title` + the site suffix while mounted, for pages whose title
 * comes from client-fetched data (a collection or deck name) and so can't be static
 * `metadata`. `undefined` (still loading) leaves the segment's title alone.
 */
export function useDocumentTitle(title: string | undefined): void {
  useEffect(() => {
    if (!title) return;
    const previous = document.title;
    document.title = `${title}${TITLE_SUFFIX}`;
    return () => {
      document.title = previous;
    };
  }, [title]);
}
