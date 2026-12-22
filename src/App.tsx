import React, { useEffect } from 'react';

export default function App() {
  useEffect(() => {
    const target = `/deathzone-3d-master.html${window.location.search || ''}`;
    window.location.replace(target);
  }, []);

  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#080909',
        color: '#d4cdc2',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        gap: '12px',
        letterSpacing: '0.18em',
        textTransform: 'uppercase',
      }}
    >
      <div style={{ fontSize: '26px', fontWeight: 900, color: '#9f1d20' }}>DEATHZONE</div>
      <div style={{ fontSize: '12px', color: '#8f897e' }}>Cargando Master Edition…</div>
    </div>
  );
}
