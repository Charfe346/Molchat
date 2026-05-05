// ============================================================
//  Toolbar — Molecule Loader + Quick Actions
// ============================================================

import { useState } from 'react';
import { MoleculeInfo, SAMPLE_MOLECULES } from '../types';

interface ToolbarProps {
  onLoadPDB: (id: string) => void;
  onUploadFile: (file: File) => void;
  onQuickCommand: (cmd: string) => void;
  molInfo: MoleculeInfo | null;
  isLoading: boolean;
}

export default function Toolbar({ onLoadPDB, onUploadFile, onQuickCommand, molInfo, isLoading }: ToolbarProps) {
  const [pdbInput, setPdbInput] = useState('');
  const [showSamples, setShowSamples] = useState(false);

  const handleLoad = () => {
    const id = pdbInput.trim();
    if (id.length === 4) {
      onLoadPDB(id.toUpperCase());
      setPdbInput('');
    }
  };

  const quickActions = [
    { label: '🎨 By Chain', cmd: 'color by chain' },
    { label: '🌈 Rainbow', cmd: 'color by spectrum' },
    { label: '🔬 Sticks', cmd: 'show sticks' },
    { label: '🎭 Cartoon', cmd: 'show cartoon' },
    { label: '⚽ Spheres', cmd: 'show spheres' },
    { label: '🧊 Surface', cmd: 'show surface' },
    { label: '💧 Hide Water', cmd: 'hide water' },
    { label: '🏷️ Labels', cmd: 'label all' },
    { label: '🚫 No Labels', cmd: 'remove labels' },
    { label: '🔄 Spin', cmd: 'spin' },
    { label: '⏹️ Stop', cmd: 'stop' },
    { label: '📸 Screenshot', cmd: 'screenshot' },
    { label: '🔁 Reset', cmd: 'reset' },
  ];

  const complexActions = [
    { label: '🎯 Binding Site', cmd: 'show binding site', show: molInfo?.hasLigand },
    { label: '💊 Highlight Drug', cmd: 'show ligand as ball and stick', show: molInfo?.hasLigand },
    { label: '🔗 Interface', cmd: 'show contacts', show: (molInfo?.chains.length || 0) >= 2 },
    { label: '🧬 Color by SS', cmd: 'color by secondary structure', show: molInfo?.hasProtein },
    { label: '🌡️ B-factor', cmd: 'color by bfactor', show: true },
    { label: '💦 Hydrophobicity', cmd: 'color by hydrophobicity', show: molInfo?.hasProtein },
    { label: '➕/➖ Charged', cmd: 'color charged residues red', show: molInfo?.hasProtein },
    { label: '🧬 DNA', cmd: 'show DNA as sticks', show: molInfo?.hasDNA },
    { label: '🧬 RNA', cmd: 'show RNA as sticks', show: molInfo?.hasRNA },
    { label: '🔍 Protein only', cmd: 'isolate protein', show: molInfo?.hasProtein && (molInfo?.hasLigand || molInfo?.hasDNA || molInfo?.hasRNA) },
    { label: '💊 Drug only', cmd: 'isolate ligand', show: molInfo?.hasLigand },
  ];

  return (
    <div style={{
      display: 'flex', flexDirection: 'column', gap: 8,
      padding: 12, background: '#12122a', borderRadius: 12,
    }}>

      {/* ── Loader ── */}
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <input
          value={pdbInput}
          onChange={e => setPdbInput(e.target.value.toUpperCase())}
          onKeyDown={e => e.key === 'Enter' && handleLoad()}
          placeholder="PDB ID (e.g. 1UBQ)"
          maxLength={4}
          style={{
            width: 120, padding: '6px 10px',
            background: '#0a0a1e', border: '1px solid #2a2a5e',
            borderRadius: 6, color: '#fff', fontSize: 12,
            fontFamily: 'JetBrains Mono, monospace',
            textTransform: 'uppercase', outline: 'none',
          }}
        />
        <button
          onClick={handleLoad}
          disabled={pdbInput.length !== 4 || isLoading}
          style={{
            padding: '6px 12px', background: pdbInput.length === 4 ? '#4f46e5' : '#2a2a4e',
            border: 'none', borderRadius: 6, color: '#fff', fontSize: 12,
            cursor: pdbInput.length === 4 ? 'pointer' : 'default',
            opacity: isLoading ? 0.5 : 1,
          }}
        >
          {isLoading ? '⏳' : '📥 Load'}
        </button>

        <label style={{
          padding: '6px 12px', background: '#2a2a4e',
          borderRadius: 6, color: '#aaa', fontSize: 12,
          cursor: 'pointer',
        }}>
          📂 File
          <input
            type="file"
            accept=".pdb,.cif,.mol2,.sdf,.xyz"
            style={{ display: 'none' }}
            onChange={e => {
              const f = e.target.files?.[0];
              if (f) onUploadFile(f);
            }}
          />
        </label>

        <div style={{ position: 'relative' }}>
          <button
            onClick={() => setShowSamples(!showSamples)}
            style={{
              padding: '6px 12px', background: '#2a2a4e',
              border: 'none', borderRadius: 6, color: '#aaa',
              fontSize: 12, cursor: 'pointer',
            }}
          >
            🧪 Samples ▾
          </button>

          {showSamples && (
            <div style={{
              position: 'absolute', top: '100%', left: 0, marginTop: 4,
              background: '#1a1a3e', borderRadius: 8, padding: 6,
              border: '1px solid #2a2a5e', zIndex: 1000,
              width: 280, maxHeight: 300, overflowY: 'auto',
              boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
            }}>
              {SAMPLE_MOLECULES.map(mol => (
                <div
                  key={mol.id}
                  onClick={() => { onLoadPDB(mol.id); setShowSamples(false); }}
                  style={{
                    padding: '8px 10px', borderRadius: 6,
                    cursor: 'pointer', display: 'flex', gap: 8,
                    alignItems: 'center', transition: 'background 0.15s',
                  }}
                  onMouseEnter={e => (e.currentTarget.style.background = '#2a2a5e')}
                  onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                >
                  <span style={{
                    padding: '2px 6px', background: '#4f46e522', borderRadius: 4,
                    color: '#4f46e5', fontSize: 11, fontWeight: 600,
                    fontFamily: 'JetBrains Mono',
                  }}>
                    {mol.id}
                  </span>
                  <div>
                    <div style={{ color: '#fff', fontSize: 12, fontWeight: 500 }}>{mol.name}</div>
                    <div style={{ color: '#666', fontSize: 10 }}>{mol.type} · {mol.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Molecule Info Badge ── */}
      {molInfo && (
        <div style={{
          display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center',
        }}>
          <span style={{
            padding: '3px 8px', background: '#4f46e522', borderRadius: 4,
            color: '#4f46e5', fontSize: 11, fontWeight: 600,
          }}>
            {molInfo.pdbId}
          </span>
          <span style={{ color: '#888', fontSize: 11 }}>
            {molInfo.complexType}
          </span>
          <span style={{ color: '#555', fontSize: 10 }}>
            {molInfo.chains.length} chain{molInfo.chains.length > 1 ? 's' : ''} ·{' '}
            {molInfo.atomCount.toLocaleString()} atoms
          </span>
          {molInfo.hasLigand && (
            <span style={{
              padding: '2px 6px', background: '#F7DC6F22', borderRadius: 3,
              color: '#F7DC6F', fontSize: 10,
            }}>
              💊 {molInfo.ligandNames.join(', ')}
            </span>
          )}
        </div>
      )}

      {/* ── Quick Actions ── */}
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
        {quickActions.map(a => (
          <button
            key={a.cmd}
            onClick={() => onQuickCommand(a.cmd)}
            title={a.cmd}
            style={{
              padding: '4px 8px', background: '#1a1a3e',
              border: '1px solid #2a2a5e', borderRadius: 6,
              color: '#ccc', fontSize: 11, cursor: 'pointer',
              transition: 'all 0.15s',
            }}
            onMouseEnter={e => {
              e.currentTarget.style.background = '#2a2a5e';
              e.currentTarget.style.borderColor = '#4f46e5';
            }}
            onMouseLeave={e => {
              e.currentTarget.style.background = '#1a1a3e';
              e.currentTarget.style.borderColor = '#2a2a5e';
            }}
          >
            {a.label}
          </button>
        ))}
      </div>

      {/* ── Complex-Specific Actions ── */}
      {molInfo && (
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          {complexActions
            .filter(a => a.show)
            .map(a => (
              <button
                key={a.cmd}
                onClick={() => onQuickCommand(a.cmd)}
                title={a.cmd}
                style={{
                  padding: '4px 8px', background: '#1a0a2e',
                  border: '1px solid #3a2a6e', borderRadius: 6,
                  color: '#b8a2e8', fontSize: 11, cursor: 'pointer',
                  transition: 'all 0.15s',
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.background = '#2a1a4e';
                  e.currentTarget.style.borderColor = '#6366f1';
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.background = '#1a0a2e';
                  e.currentTarget.style.borderColor = '#3a2a6e';
                }}
              >
                {a.label}
              </button>
            ))}
        </div>
      )}
    </div>
  );
}