/** Shown instantly when a page is opening, so a tap never feels ignored. */
export default function Loading() {
  return (
    <main className="wrap stack" aria-busy="true" aria-label="Loading">
      <div className="top-progress" />
      <div className="row">
        <div className="brand"><span className="dot" /> Konfam</div>
      </div>
      <div className="skel" style={{ height: 44 }} />
      <div className="skel" style={{ height: 150 }} />
      <div className="skel" style={{ height: 90 }} />
      <div className="skel" style={{ height: 90 }} />
    </main>
  );
}
