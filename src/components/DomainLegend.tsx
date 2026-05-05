export default function DomainLegend({
  items,
  visible,
  onToggle,
  onClear,
  onClickDomain,
  theme,
}: {
  items: {name:string; color:string; from:number; to:number; category:string}[];
  visible: boolean;
  onToggle: () => void;
  onClear: () => void;
  onClickDomain: (from:number, to:number) => void;
  theme: 'dark'|'light';
}) {
  if (items.length === 0) return null;

  const bg = theme === 'dark' ? 'rgba(10,10,30,0.92)' : 'rgba(255,255,255,0.95)';
  const border = theme === 'dark' ? '#2a2a5e' : '#d1d5db';
  const text = theme === 'dark' ? '#e0e0e0' : '#1f2937';
  const muted = theme === 'dark' ? '#888' : '#6b7280';
  const hoverBg = theme === 'dark' ? 'rgba(50,50,100,0.5)' : 'rgba(200,200,255,0.3)';

  return (
    <div style={{
      position: 'absolute',
      top: 10,
      right: 10,
      zIndex: 20,
      background: bg,
      borderRadius: 10,
      border: `1px solid ${border}`,
      padding: visible ? '8px 10px' : '4px 8px',
      maxHeight: visible ? '70%' : 'auto',
      overflowY: visible ? 'auto' : 'hidden',
      minWidth: visible ? 200 : 'auto',
      maxWidth: 320,
      boxShadow: '0 4px 20px rgba(0,0,0,0.3)',
      transition: 'all 0.3s ease',
      backdropFilter: 'blur(8px)',
    }}>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 6,
        marginBottom: visible ? 6 : 0,
        cursor: 'pointer',
      }} onClick={onToggle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <span style={{ fontSize: 12 }}>🏷️</span>
          <span style={{
            fontSize: 11,
            fontWeight: 700,
            color: text,
            letterSpacing: 0.5,
          }}>
            LEGEND
          </span>
          <span style={{
            fontSize: 9,
            color: muted,
            background: theme === 'dark' ? '#2a2a5e' : '#e5e7eb',
            padding: '1px 5px',
            borderRadius: 8,
            fontWeight: 600,
          }}>
            {items.length}
          </span>
        </div>
        <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          {visible && (
            <span
              onClick={(e) => { e.stopPropagation(); onClear(); }}
              style={{
                fontSize: 9,
                color: muted,
                cursor: 'pointer',
                padding: '1px 4px',
                borderRadius: 3,
                border: `1px solid ${border}`,
              }}
              title="Clear legend"
            >✕</span>
          )}
          <span style={{ fontSize: 10, color: muted }}>
            {visible ? '▼' : '▶'}
          </span>
        </div>
      </div>

      {visible && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {items.map((item, i) => (
            <div
              key={i}
              onClick={() => onClickDomain(item.from, item.to)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '4px 6px',
                borderRadius: 6,
                cursor: 'pointer',
                transition: 'background 0.15s',
              }}
              onMouseEnter={e => e.currentTarget.style.background = hoverBg}
              onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
              title={`${item.name} (${item.from}–${item.to}) — click to zoom`}
            >
              <div style={{
                width: 14,
                height: 14,
                borderRadius: 3,
                backgroundColor: item.color,
                border: `1px solid ${theme === 'dark' ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.15)'}`,
                flexShrink: 0,
                boxShadow: `0 0 4px ${item.color}40`,
              }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{
                  fontSize: 10,
                  fontWeight: 600,
                  color: text,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  lineHeight: 1.2,
                }}>
                  {item.name.length > 30 ? item.name.slice(0, 28) + '…' : item.name}
                </div>
                <div style={{
                  fontSize: 8,
                  color: muted,
                  lineHeight: 1.2,
                }}>
                  {item.from}–{item.to} ({item.to - item.from + 1} aa)
                  {item.category !== 'Domain' ? ` · ${item.category}` : ''}
                </div>
              </div>
            </div>
          ))}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '3px 6px',
            opacity: 0.6,
          }}>
            <div style={{
              width: 14,
              height: 14,
              borderRadius: 3,
              backgroundColor: theme === 'dark' ? '#444' : '#ddd',
              border: `1px dashed ${muted}`,
              flexShrink: 0,
            }} />
            <span style={{ fontSize: 9, color: muted, fontStyle: 'italic' }}>
              Unassigned regions
            </span>
          </div>
        </div>
      )}
    </div>
  );
}