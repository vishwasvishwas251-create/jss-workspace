import logo from "./jss-emblem.png";

/** Branded loader. The decoration spins independently; the university emblem never does. */
export default function BrandedLoader({ label = "Loading…", compact = false }) {
  return (
    <div
      className={`jss-loader${compact ? " jss-loader--compact" : " jss-loader--full"}`}
      role="status"
      aria-live="polite"
    >
      <span className="jss-loader__art" aria-hidden="true">
        <svg className="jss-loader__orbit" viewBox="0 0 120 120" focusable="false">
          <path d="M40 12h35l16 27" />
          <path d="m91 14 15 25-15 27" />
          <path d="m106 61-15 26H60" />
          <path d="M78 108H46L30 81" />
          <path d="M14 65 29 39h31" />
          <path d="m14 57 15-26h31" />
        </svg>
        <span className="jss-loader__badge">
          <img src={logo} alt="" />
        </span>
      </span>
      {label ? <span className="jss-loader__label">{label}</span> : null}
    </div>
  );
}
