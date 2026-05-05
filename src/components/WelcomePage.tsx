import { useState } from 'react';

export default function WelcomePage({ onLoadPdb }: { onLoadPdb: (id: string) => void }) {
  const [pdb, setPdb] = useState('');
  const samples = [
    { id: '1CRN', name: 'Crambin', desc: 'Small protein', icon: '🌱' },
    { id: '1UBQ', name: 'Ubiquitin', desc: '76 residues', icon: '🔗' },
    { id: '1BNA', name: 'B-DNA', desc: 'DNA duplex', icon: '🧬' },
    { id: '4HHB', name: 'Hemoglobin', desc: 'Tetramer α₂β₂', icon: '🫁' },
    { id: '6LU7', name: 'SARS-CoV2 Mpro', desc: 'Protease + drug', icon: '🦠' },
    { id: '6M0J', name: 'Spike–ACE2', desc: 'Protein–Protein', icon: '🔬' },
    { id: '2HYY', name: 'BACE1', desc: 'Enzyme + inhibitor', icon: '💊' },
    { id: '1EHZ', name: 'tRNA Phe', desc: 'Transfer RNA', icon: '🧪' },
  ];

  return (
    <div style={{
      height: '100vh', width: '100vw',
      background: 'linear-gradient(135deg, #0a0a1a 0%, #0d1033 25%, #0a0a2e 50%, #10061f 75%, #0a0a1a 100%)',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      position: 'relative', overflow: 'hidden', fontFamily: 'system-ui, sans-serif',
    }}>
      <div style={{ position: 'absolute', width: 400, height: 400, borderRadius: '50%', background: 'radial-gradient(circle, #6366f115, transparent 70%)', top: '-5%', right: '-5%' }} />
      <div style={{ position: 'absolute', width: 300, height: 300, borderRadius: '50%', background: 'radial-gradient(circle, #a855f710, transparent 70%)', bottom: '10%', left: '-3%' }} />
      <div style={{ position: 'absolute', width: 200, height: 200, borderRadius: '50%', background: 'radial-gradient(circle, #06b6d410, transparent 70%)', top: '40%', right: '20%' }} />

      <div style={{ textAlign: 'center', zIndex: 10, maxWidth: 700, padding: '0 20px' }}>
        <div style={{ fontSize: 72, marginBottom: 8, filter: 'drop-shadow(0 0 30px #6366f140)' }}>🧬</div>
        <h1 style={{
          fontSize: 52, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.1,
          background: 'linear-gradient(135deg, #fff 0%, #c4b5fd 50%, #818cf8 100%)',
          WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
          margin: '0 0 8px',
        }}>
          MolChat
        </h1>
        <p style={{ fontSize: 18, color: '#a5b4fc', fontWeight: 500, marginBottom: 4 }}>
          Talk to Molecules in Natural Language
        </p>
        <p style={{ fontSize: 13, color: '#6b7280', marginBottom: 32, maxWidth: 500, margin: '0 auto 32px' }}>
          AI-powered 3D molecular viewer • French & English • Fuzzy NLP • InterPro Domains • Live Legend
        </p>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginBottom: 24 }}>
          <input
            value={pdb}
            onChange={e => setPdb(e.target.value.toUpperCase())}
            onKeyDown={e => { if (e.key === 'Enter' && pdb.length >= 4) onLoadPdb(pdb); }}
            placeholder="PDB: 1UBQ · UniProt: P04637 · InterPro: IPR011510"
            maxLength={12}
            style={{
              width: 380, padding: '14px 16px',
              background: 'rgba(255,255,255,0.05)',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: 12, color: '#fff', fontSize: 15,
              fontFamily: 'monospace', textTransform: 'uppercase', outline: 'none',
              transition: 'all 0.2s',
            }}
            onFocus={e => { e.target.style.borderColor = '#6366f1'; e.target.style.boxShadow = '0 0 20px #6366f120'; }}
            onBlur={e => { e.target.style.borderColor = 'rgba(255,255,255,0.1)'; e.target.style.boxShadow = 'none'; }}
          />
          <button
            onClick={() => pdb.length >= 4 && onLoadPdb(pdb)}
            disabled={pdb.length < 4}
            style={{
              padding: '14px 28px',
              background: pdb.length >= 4
                ? 'linear-gradient(135deg, #6366f1, #8b5cf6)'
                : 'rgba(255,255,255,0.05)',
              border: 'none', borderRadius: 12, color: '#fff',
              fontSize: 15, fontWeight: 600,
              cursor: pdb.length >= 4 ? 'pointer' : 'default',
              opacity: pdb.length >= 4 ? 1 : 0.5,
              boxShadow: pdb.length >= 4 ? '0 4px 20px #6366f140' : 'none',
              transition: 'all 0.3s',
            }}
          >
            🚀 Load
          </button>
        </div>

        <p style={{ fontSize: 11, color: '#4b5563', marginBottom: 12, textTransform: 'uppercase', letterSpacing: 1 }}>
          Or try a sample molecule
        </p>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap', maxWidth: 620, margin: '0 auto' }}>
          {samples.map(s => (
            <button
              key={s.id}
              onClick={() => onLoadPdb(s.id)}
              style={{
                padding: '10px 16px',
                background: 'rgba(255,255,255,0.04)',
                border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: 10, color: '#d1d5db', fontSize: 12,
                cursor: 'pointer', transition: 'all 0.2s',
                display: 'flex', alignItems: 'center', gap: 8,
              }}
              onMouseEnter={e => {
                e.currentTarget.style.background = 'rgba(99,102,241,0.15)';
                e.currentTarget.style.borderColor = '#6366f180';
                e.currentTarget.style.transform = 'translateY(-2px)';
              }}
              onMouseLeave={e => {
                e.currentTarget.style.background = 'rgba(255,255,255,0.04)';
                e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)';
                e.currentTarget.style.transform = 'translateY(0)';
              }}
            >
              <span style={{ fontSize: 18 }}>{s.icon}</span>
              <div style={{ textAlign: 'left' }}>
                <div style={{ fontWeight: 700, fontSize: 12, fontFamily: 'monospace', color: '#a5b4fc' }}>{s.id}</div>
                <div style={{ fontSize: 10, color: '#6b7280' }}>{s.name} — {s.desc}</div>
              </div>
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 6, justifyContent: 'center', flexWrap: 'wrap', marginTop: 36 }}>
          {['🗣️ Natural Language', '🇫🇷🇬🇧 Bilingual', '📋 InterPro Domains', '🎨 Smart Coloring', '🏷️ Live Legend', '📸 Screenshots'].map(f => (
            <span key={f} style={{
              padding: '5px 12px',
              background: 'rgba(255,255,255,0.03)',
              borderRadius: 20, fontSize: 10, color: '#6b7280',
              border: '1px solid rgba(255,255,255,0.06)',
            }}>{f}</span>
          ))}
        </div>
      </div>

      <div style={{ position: 'absolute', bottom: 16, color: '#374151', fontSize: 10, textAlign: 'center' }}>
        MolChat v2.0 • Powered by 3Dmol.js + InterPro + UniProt
      </div>
    </div>
  );
}