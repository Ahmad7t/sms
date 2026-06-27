// components/PageLoader.jsx — Full-page loading animation
import React from 'react';

export function PageLoader({ message }) {
  return React.createElement('div', {
    style: {
      position: 'fixed', inset: 0,
      background: 'rgba(255,255,255,0.92)',
      backdropFilter: 'blur(4px)',
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      zIndex: 9999,
    }
  },
    React.createElement('div', { style: { textAlign: 'center' } },
      React.createElement('div', { style: { position: 'relative', width: 64, height: 64, margin: '0 auto 16px' } },
        React.createElement('div', {
          style: {
            width: 64, height: 64,
            border: '4px solid #e5e7eb',
            borderTopColor: '#1a56db',
            borderRadius: '50%',
            animation: 'spin .75s linear infinite',
          }
        }),
        React.createElement('div', {
          style: {
            position: 'absolute', inset: 8,
            border: '4px solid transparent',
            borderTopColor: '#60a5fa',
            borderRadius: '50%',
            animation: 'spin .5s linear infinite reverse',
          }
        })
      ),
      React.createElement('div', { style: { fontWeight: 700, fontSize: 15, color: '#1a56db' } },
        message || 'Loading…'
      ),
      React.createElement('div', { style: { fontSize: 12, color: '#9ca3af', marginTop: 4 } },
        'VMPS School ERP'
      )
    )
  );
}

// Inline module-level skeleton loader (less intrusive than full overlay)
export function ModuleLoader({ rows = 5 }) {
  const shimmer = {
    background: 'linear-gradient(90deg,#f0f0f0 25%,#e0e0e0 50%,#f0f0f0 75%)',
    backgroundSize: '200% 100%',
    animation: 'shimmer 1.4s infinite',
    borderRadius: 6,
  };
  return React.createElement('div', { style: { padding: 20 } },
    // Header skeleton
    React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', marginBottom: 20 } },
      React.createElement('div', { style: { ...shimmer, height: 28, width: 200 } }),
      React.createElement('div', { style: { ...shimmer, height: 32, width: 120 } }),
    ),
    // Filter bar skeleton
    React.createElement('div', { style: { display: 'flex', gap: 10, marginBottom: 16 } },
      React.createElement('div', { style: { ...shimmer, height: 36, width: 140 } }),
      React.createElement('div', { style: { ...shimmer, height: 36, flex: 1 } }),
    ),
    // Row skeletons
    React.createElement('div', { className: 'card', style: { padding: 0, overflow: 'hidden' } },
      [...Array(rows)].map((_, i) =>
        React.createElement('div', {
          key: i,
          style: {
            display: 'flex', gap: 16, padding: '12px 16px',
            borderBottom: i < rows - 1 ? '1px solid #f3f4f6' : 'none',
            alignItems: 'center',
          }
        },
          React.createElement('div', { style: { ...shimmer, width: 36, height: 36, borderRadius: '50%', flexShrink: 0 } }),
          React.createElement('div', { style: { flex: 1, display: 'flex', gap: 12 } },
            React.createElement('div', { style: { ...shimmer, height: 16, width: '15%' } }),
            React.createElement('div', { style: { ...shimmer, height: 16, width: '25%' } }),
            React.createElement('div', { style: { ...shimmer, height: 16, width: '20%' } }),
            React.createElement('div', { style: { ...shimmer, height: 16, width: '15%' } }),
          )
        )
      )
    )
  );
}
