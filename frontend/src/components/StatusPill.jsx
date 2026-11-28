import { getStatusBadgeStyle } from "../utils/format";

export default function StatusPill({ status, label, className = "" }) {
  const style = getStatusBadgeStyle(status);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-tight font-mono ${style} ${className}`}
    >
      {label || status}
    </span>
  );
}
