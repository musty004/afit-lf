import { Component, type ReactNode } from 'react';

/** Catches a page that crashes, so the rest of the app keeps working. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidUpdate(prev: { resetKey?: string }) { if (prev.resetKey !== this.props.resetKey && this.state.failed) this.setState({ failed: false }); }
  componentDidCatch(error: unknown) { console.error(error); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-[28px] font-extrabold">This page ran into a problem</h1>
        <p className="mt-2 text-ink-soft">Your drafts are safe on this phone. Reload the page, or go back home.</p>
        <div className="mt-6 flex justify-center gap-2">
          <button type="button" onClick={() => location.reload()} className="rounded-lg bg-brand px-4 py-2.5 font-semibold text-on-solid">Reload</button>
          <a href="/" className="rounded-lg border border-line px-4 py-2.5 font-semibold">Go home</a>
        </div>
      </div>
    );
  }
}
