/**
 * Small inline loading indicator. Sized in pixels so it can sit inside buttons,
 * rows, and callouts without shifting the surrounding layout.
 */
export default function Spinner({ size = 14 }: { size?: number }) {
  return <span className="spinner" style={{ height: size, width: size }} aria-hidden="true" />;
}
