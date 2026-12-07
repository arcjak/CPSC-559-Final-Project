export interface StatusBadgeProps {
  status: string;
}
export function StatusBadge({ status }: StatusBadgeProps) {
  const tone = ["PASS", "confirmed", "connected", "active"].includes(status)
    ? "positive"
    : ["FAIL", "failed", "reverted", "disconnected"].includes(status)
      ? "negative"
      : ["pending", "connecting", "paused"].includes(status)
        ? "caution"
        : "neutral";
  return (
    <span className={`status ${tone}`}>
      <span aria-hidden="true" className="status-dot" />
      {status}
    </span>
  );
}
