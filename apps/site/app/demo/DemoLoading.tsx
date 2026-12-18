/** A softly blurred preview of the browser, Hyper new tab, and sidebar while the demo starts. */
export default function DemoLoading() {
  return (
    <main className="loading-shell" aria-label="Loading Hyper demo">
      <div className="loading-preview" aria-hidden="true">
        <div className="loading-window">
          <div className="loading-tabs">
            <div className="loading-window-controls"><i /><i /><i /></div>
            <div className="loading-tab loading-tab-active"><img src="/hyper-icon.svg" alt="" /><i /></div>
            <div className="loading-tab"><i /><i /></div>
            <i className="loading-tab-add" />
          </div>
          <div className="loading-toolbar">
            <div className="loading-navigation"><i /><i /><i /></div>
            <div className="loading-address"><i /><span /></div>
          </div>
          <div className="loading-content">
            <section className="loading-newtab">
              <div className="loading-search" />
              <div className="loading-shortcuts">
                <i /><i /><i /><i /><i />
              </div>
              <div className="loading-cards">
                <i /><i /><i />
              </div>
            </section>
            <aside className="loading-sidebar">
              <div className="loading-sidebar-heading"><i /><span /></div>
              <div className="loading-space"><i /><span /><b /></div>
              <div className="loading-sidebar-label" />
              <div className="loading-sidebar-row"><i /><span /></div>
              <div className="loading-sidebar-row"><i /><span /></div>
              <div className="loading-sidebar-row"><i /><span /></div>
              <div className="loading-sidebar-divider" />
              <div className="loading-sidebar-label" />
              <div className="loading-sidebar-row"><i /><span /></div>
              <div className="loading-sidebar-row"><i /><span /></div>
            </aside>
          </div>
        </div>
      </div>
      <div className="loading-caption" role="status">
        <img src="/hyper-icon.svg" alt="" />
        <span>Loading your demo…</span>
      </div>
    </main>
  );
}