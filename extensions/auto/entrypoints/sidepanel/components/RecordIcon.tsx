/** A red dot and "REC" inside viewfinder corners, drawn in lucide's stroke style at 2.4 times its width. */
export function RecordIcon({ height = 16 }: { height?: number }) {
  return (
    <svg
      className="record-icon"
      width={(height * 48) / 20}
      height={height}
      viewBox="0 0 48 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2 6V4a2 2 0 0 1 2-2h2M42 2h2a2 2 0 0 1 2 2v2M46 14v2a2 2 0 0 1-2 2h-2M6 18H4a2 2 0 0 1-2-2v-2" />
      <circle className="record-icon-dot" cx="10.5" cy="10" r="3.5" stroke="none" />
      <path d="M17.5 14V6h2.75a2.25 2.25 0 0 1 0 4.5H17.5m2.5 0 2.5 3.5M30.5 6h-4v8h4m-4-4H30M40.5 7.3a3.6 4 0 1 0 0 5.4" />
    </svg>
  );
}
