import { Component, createRef, type ReactNode } from 'react'

export class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  private readonly heading = createRef<HTMLHeadingElement>()

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidMount() {
    if (this.state.failed) this.heading.current?.focus()
  }

  componentDidUpdate(_previousProps: Readonly<{ children: ReactNode }>, previous: Readonly<{ failed: boolean }>) {
    if (!previous.failed && this.state.failed) this.heading.current?.focus()
  }

  render() {
    if (!this.state.failed) return this.props.children

    return (
      <main className="shell-main">
        <section className="narrow-page panel settings-panel" aria-labelledby="app-error-title">
          <h1 id="app-error-title" ref={this.heading} tabIndex={-1}>NAKA couldn’t open this screen</h1>
          <p>Reload to try again. Reloading keeps the records saved in this browser.</p>
          <div className="tracker-actions">
            <button type="button" className="button primary" onClick={() => window.location.reload()}>Reload NAKA</button>
          </div>
        </section>
      </main>
    )
  }
}

