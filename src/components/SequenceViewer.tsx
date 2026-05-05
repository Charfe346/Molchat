import { useMemo } from 'react';
import type { MolInfo, LegendItem } from '../types';
import { AA, AA3to1 } from '../constants';

export default function SequenceViewer({
  mol,
  onClickResidue,
  theme,
  legendItems,
}: {
  mol: MolInfo | null;
  onClickResidue: (resi: number, chain: string) => void;
  theme: 'dark' | 'light';
  legendItems?: LegendItem[];
}) {
  if (!mol || mol.sequence.length === 0) return null;

  const bg = theme === 'dark' ? '#0f0f23' : '#f8f9fa';
  const txt = theme === 'dark' ? '#ccc' : '#333';
  const ssColors: Record<string, string> = {
    h: '#FF6B6B', s: '#4ECDC4', '': '#888', c: '#888', l: '#888', t: '#888'
  };

  const resiDomainColor = useMemo(() => {
    const m = new Map<number, string>();
    if (legendItems) {
      for (const item of legendItems) {
        for (let i = item.from; i <= item.to; i++) {
          m.set(i, item.color);
        }
      }
    }
    return m;
  }, [legendItems]);

  return (
    <div style={{
      background: bg,
      borderRadius: 8,
      padding: '6px 8px',
      maxHeight: 110,
      overflowY: 'auto',
      overflowX: 'auto',
      border: `1px solid ${theme === 'dark' ? '#2a2a5e' : '#ddd'}`,
    }}>
      <div style={{
        fontSize: 10,
        color: theme === 'dark' ? '#666' : '#999',
        marginBottom: 4,
        display: 'flex',
        justifyContent: 'space-between',
      }}>
        <span>🧬 Sequence ({mol.sequence.length} res) — click to select</span>
        {legendItems && legendItems.length > 0 && (
          <span>🎨 Top bar = domain color</span>
        )}
      </div>
      <div style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: 1,
        fontFamily: 'monospace',
        fontSize: 11,
      }}>
        {mol.sequence.map((r, i) => {
          const letter = AA.has(r.resn) ? (AA3to1[r.resn] || 'X') : r.resn.charAt(0);
          const domainColor = resiDomainColor.get(r.resi);
          return (
            <span
              key={i}
              onClick={() => onClickResidue(r.resi, r.chain)}
              title={`${r.resn} ${r.resi} Chain ${r.chain}${domainColor ? ' (domain)' : ''}`}
              style={{
                cursor: 'pointer',
                padding: '1px 2px',
                borderRadius: 2,
                color: domainColor || txt,
                fontWeight: domainColor ? 700 : 400,
                borderBottom: `2px solid ${ssColors[r.ss] || '#888'}`,
                borderTop: domainColor ? `2px solid ${domainColor}` : '2px solid transparent',
                background: 'transparent',
                transition: 'background 0.1s',
              }}
              onMouseEnter={e => {
                e.currentTarget.style.background = domainColor
                  ? `${domainColor}33`
                  : (theme === 'dark' ? '#2a2a5e' : '#e0e0ff');
              }}
              onMouseLeave={e => {
                e.currentTarget.style.background = 'transparent';
              }}
            >
              {letter}
            </span>
          );
        })}
      </div>
    </div>
  );
}