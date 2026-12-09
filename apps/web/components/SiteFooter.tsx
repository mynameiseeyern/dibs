/** Privacy, terms, help and the changelog, on the pages people land on (ARV-53). */
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <nav aria-label="Legal">
        <a href="/privacy">Privacy</a>
        <a href="/terms">Terms</a>
        <a href="/support">Help</a>
        <a href="/changelog">What&rsquo;s new</a>
      </nav>
      <p className="paragraph-xs muted">Dibby never holds or moves your money.</p>
    </footer>
  );
}
