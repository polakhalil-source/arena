import { Component } from 'react';
import { say } from '../lib/i18n.js';
import { MessageScreen } from './Status.jsx';

/** Catches a crash while drawing the page. Without it, one bad value leaves the screen blank. */
export class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    console.error('[ui] crashed', error, info.componentStack);
  }

  componentDidUpdate(previous) {
    if (this.state.failed && previous.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <MessageScreen role="alert" title={say('This screen stopped working')} text={say('Reload to carry on. If you are in a game, your place and your points are kept.')}>
        <button type="button" onClick={() => window.location.reload()} className="btn-primary w-full">{say('Reload')}</button>
      </MessageScreen>
    );
  }
}
