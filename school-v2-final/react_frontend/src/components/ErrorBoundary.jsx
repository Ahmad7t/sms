// components/ErrorBoundary.jsx — Improvement #11
// Wraps major modules so one bad component doesn't crash the whole app.

import React from 'react';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error('[VMPS ErrorBoundary]', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return React.createElement('div', {
        style: { padding: 32, textAlign: 'center', background: '#fef2f2', borderRadius: 12, margin: 16, border: '1px solid #fca5a5' }
      },
        React.createElement('div', { style: { fontSize: 36, marginBottom: 12 } }, '⚠️'),
        React.createElement('div', { style: { fontWeight: 800, fontSize: 18, color: '#dc2626', marginBottom: 8 } }, 'Module Error'),
        React.createElement('div', { style: { fontSize: 13, color: '#6b7280', marginBottom: 16, maxWidth: 480, margin: '0 auto 16px' } },
          this.state.error?.message || 'Something went wrong in this module.'
        ),
        React.createElement('button', {
          className: 'btn btn-outline btn-sm',
          onClick: () => this.setState({ hasError: false, error: null })
        }, '↺ Try Again'),
        this.props.moduleName && React.createElement('div', { style: { fontSize: 11, color: '#9ca3af', marginTop: 8 } },
          'Module: ' + this.props.moduleName
        )
      );
    }
    return this.props.children;
  }
}

// HOC for quick wrapping
export function withErrorBoundary(Component, moduleName) {
  return function WrappedWithBoundary(props) {
    return React.createElement(ErrorBoundary, { moduleName },
      React.createElement(Component, props)
    );
  };
}
