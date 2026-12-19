const LABELS = {
  submitted: 'Claim submitted',
  info_requested: 'More details requested',
  info_provided: 'Details provided by claimant',
  approved: 'Claim approved',
  rejected: 'Claim rejected',
  returned: 'Item handed over',
};

const when = (iso) => (iso ? new Date(iso).toLocaleString() : '');

/** The same step-by-step history is shown to the claimant and to the administrator. */
export default function ClaimTimeline({ events }) {
  if (!events || events.length === 0) return null;
  return (
    <ol className="timeline">
      {events.map((e, index) => (
        <li key={`${e.type}-${index}`} className={`timeline-step ${e.type}`}>
          <span className="timeline-dot" aria-hidden="true" />
          <div>
            <strong>{LABELS[e.type] || e.type}</strong>
            <span className="muted"> · {when(e.at)}</span>
            {e.note && <p className="timeline-note">{e.note}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
