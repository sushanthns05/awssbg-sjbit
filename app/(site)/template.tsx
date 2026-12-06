/**
 * Page transition between public routes. A CSS entrance (see .page-in in globals.css) rather than a
 * JavaScript one: the page is visible from the first paint (it used to stay at opacity 0 until
 * hydration, which delayed every page's largest paint by seconds and left it blank without JS).
 * The template remounts on each navigation, so the entrance replays when moving between pages.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-in">{children}</div>;
}
