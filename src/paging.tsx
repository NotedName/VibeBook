import { useEffect, useRef, useState } from "react";

/**
 * Loading a long list a page at a time, like the chat list: only the first page is drawn (and only those entries fetch their photos);
 * more is drawn when you scroll near the end. This keeps a big logbook, feed or notification list light on the device and on the database.
 */
export const PAGE_SIZE = 10;

/** How many of `total` items to draw. `resetKey` starts again from the first page (a new sort, search or list). */
export function usePaged(total: number, page = PAGE_SIZE, resetKey: unknown = "") {
  const [n, setN] = useState(page);
  useEffect(() => { setN(page); }, [resetKey, page]);
  return { count: Math.min(n, total), more: n < total, next: () => setN((v) => v + page), left: Math.max(0, total - n) };
}

/** An invisible marker at the end of a list. When it comes near the screen it asks for the next page; the button is the fallback. */
export function LoadMore({ onMore, left, label = "Show more" }: { onMore: () => void; left: number; label?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const cb = useRef(onMore);
  cb.current = onMore;
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((hits) => { if (hits.some((h) => h.isIntersecting)) cb.current(); }, { rootMargin: "500px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [left]);
  if (left <= 0) return null;
  return (
    <div ref={ref} className="load-more">
      <button type="button" className="btn small" onClick={onMore}>{label} ({left})</button>
    </div>
  );
}
