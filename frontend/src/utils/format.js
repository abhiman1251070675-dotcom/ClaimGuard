export const SEEDED_CATEGORIES = [
  "Food & Refreshments",
  "Event Logistics & Printing",
  "AV & Equipment Rental",
  "Travel & Transport",
  "Software & Cloud",
];

export function formatINR(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "—";
  }
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value));
}

export function formatScore(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "0.00";
  }
  return Number(value).toFixed(2);
}

export function truncateHash(hash, length = 12) {
  if (!hash) return "—";
  if (hash.length <= length) return hash;
  return `${hash.slice(0, length)}…`;
}

export function formatDateTime(isoString) {
  if (!isoString) return "—";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat("en-IN", {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date);
}

export function getStatusBadgeStyle(status) {
  switch (status) {
    case "AUTO_APPROVE":
    case "AUTO_APPROVED":
    case "APPROVED_BY_HUMAN":
    case "PASSED":
    case "ACTIVE":
    case "OK":
      return "bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]";
    case "ESCALATE_HUMAN":
    case "PENDING_REVIEW":
    case "FALLBACK_ERROR":
      return "bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]";
    case "HARD_REJECT":
    case "REJECTED":
    case "FAILED":
    case "ERROR":
      return "bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]";
    case "REVERSED":
    case "REVERSAL":
    default:
      return "bg-[#F4F4F5] text-[#3F3F46] border-[#D4D4D8]";
  }
}
