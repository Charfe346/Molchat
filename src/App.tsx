import { useState, useRef, useCallback, useEffect } from 'react';
import type { ChatMsg, MolInfo, LegendItem } from './types';
import {
  AA, DNA_R, RNA_R, WAT, IONS,
  CHAIN_COL, SAMPLES,
} from './constants';
import state from './state';
import { load3Dmol, detectMol } from './utils';
import { COLOR_WORDS } from './nlu';
import { pdbToUniprot, uniprotToPdbList } from './api';
import { exec, clearSurf } from './engine';
import SequenceViewer from './components/SequenceViewer';
import DomainLegend from './components/DomainLegend';
import WelcomePage from './components/WelcomePage';

let msgId = 0;

export default function App() {
  const viewerRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const [mol, setMol] = useState<MolInfo|null>(null);
  const [loading, setLoading] = useState(false);
  const [libReady, setLibReady] = useState(false);
  const [viewerReady, setViewerReady] = useState(false);
  const [input, setInput] = useState('');
  const [showSamples, setShowSamples] = useState(false);
  const [pdbInput, setPdbInput] = useState('');
  const [page, setPage] = useState<'welcome'|'app'>('welcome');
  const [theme, setTheme] = useState<'dark'|'light'>('dark');
  const [legendItems, setLegendItems] = useState<LegendItem[]>([]);
  const [showLegend, setShowLegend] = useState(true);
  const [msgs, setMsgs] = useState<ChatMsg[]>([
    {id:msgId++, role:'bot', text:'🧬 Welcome to MolChat!\n\nLoad a molecule then talk to me.\nType "help" for commands.\n\nExamples:\n  → load 1ubq\n  → les hélices en rouge\n  → show domains\n  → search kinase'}
  ]);

  const addMsg = useCallback((role:ChatMsg['role'],text:string) => { setMsgs(p=>[...p,{id:msgId++,role,text}]); },[]);

  const T = theme==='dark' ? {
    bg:'#0a0a14',panel:'#12122a',card:'#1a1a3e',border:'#2a2a5e',
    text:'#fff',muted:'#888',accent:'#4f46e5',input:'#0a0a1e',
    viewer:'#0f0f1a',btnBg:'#2a2a4e',btnHover:'#3a3a6e'
  } : {
    bg:'#f0f2f5',panel:'#ffffff',card:'#f8f9fa',border:'#d1d5db',
    text:'#1f2937',muted:'#6b7280',accent:'#4f46e5',input:'#ffffff',
    viewer:'#ffffff',btnBg:'#e5e7eb',btnHover:'#d1d5db'
  };

  useEffect(() => { load3Dmol().then(()=>setLibReady(true)).catch(e=>addMsg('err',`3Dmol: ${e.message}`)); },[]);
  useEffect(() => {
    if (!libReady || !containerRef.current || viewerRef.current) return;
    const v = (window as any).$3Dmol.createViewer(containerRef.current, {
      backgroundColor: T.viewer, antialias: true, cartoonQuality: 6
    });
    viewerRef.current = v;
    setViewerReady(true);
  }, [libReady, page]);

  useEffect(() => { if (viewerRef.current){viewerRef.current.setBackgroundColor(T.viewer);viewerRef.current.render();} },[theme]);
  useEffect(() => { chatEndRef.current?.scrollIntoView({behavior:'smooth'}); },[msgs]);

  const loadPDB = useCallback(async (pdbId: string) => {
    if (page === 'welcome') setPage('app');

    let attempts = 0;
    while (!viewerRef.current && attempts < 30) {
      await new Promise(r => setTimeout(r, 100));
      attempts++;
    }
    const v = viewerRef.current;
    if (!v) { addMsg('err', 'Viewer not ready. Please try again.'); return; }

    setLoading(true); addMsg('info', `Loading ${pdbId}...`);
    setLegendItems([]);
    try {
      const res = await fetch(`https://files.rcsb.org/download/${pdbId}.pdb`);
      if (!res.ok) throw new Error(`${pdbId} not found (${res.status})`);
      const data = await res.text();
      v.clear(); v.removeAllLabels(); v.removeAllShapes(); clearSurf(v);
      v.addModel(data, 'pdb'); v.setStyle({}, {cartoon:{color:'spectrum'}});
      const info = detectMol(v, pdbId); setMol(info);
      v.setStyle({resn:[...WAT]}, {});
      if (info.chains.length >= 2 && info.hasProtein)
        info.chains.forEach((ch,i) => v.setStyle({chain:ch, resn:[...AA]}, {cartoon:{color:CHAIN_COL[i%CHAIN_COL.length]}}));
      if (info.hasLigand)
        for (const n of info.ligandNames) v.setStyle({resn:n}, {stick:{colorscheme:'Jmol',radius:0.2}, sphere:{colorscheme:'Jmol',scale:0.3}});
      if (info.hasDNA || info.hasRNA)
        v.setStyle({resn:[...DNA_R,...RNA_R]}, {cartoon:{color:info.hasProtein?'#FF851B':'spectrum'}});
      v.zoomTo(); v.render();
      state.currentUniprot = null; state.cachedFeatures = []; state.cachedDomains = [];
      pdbToUniprot(pdbId).then(acc => {
        if (acc) { state.currentUniprot = acc; addMsg('info', `🔗 UniProt: ${acc} — try "show domains"`); }
      });
      addMsg('bot', `✅ ${pdbId} loaded!\nType: ${info.complexType}\nChains: ${info.chains.join(', ')} · ${info.atomCount.toLocaleString()} atoms${info.hasLigand ? '\nLigand: ' + info.ligandNames.join(', ') : ''}\n\nTry: "show domains", "color by chain"`);
    } catch(e: any) { addMsg('err', e.message); }
    finally { setLoading(false); }
  }, [addMsg, page]);

  const uploadFile = useCallback(async (file:File) => {
    const v=viewerRef.current; if(!v){addMsg('err','Viewer not ready.');return;}
    setLoading(true); addMsg('info',`📂 Reading ${file.name}...`);
    setLegendItems([]);
    try {
      const text=await file.text();
      const name=file.name.toLowerCase();
      let fmt='pdb'; if(name.endsWith('.cif'))fmt='cif'; else if(name.endsWith('.mol2'))fmt='mol2'; else if(name.endsWith('.sdf'))fmt='sdf';
      v.clear();v.removeAllLabels();v.removeAllShapes();clearSurf(v);
      v.addModel(text,fmt); v.setStyle({},{cartoon:{color:'spectrum'}});
      let pdbId=file.name.replace(/\.[^.]+$/,'').toUpperCase().slice(0,8);
      const info=detectMol(v,pdbId); setMol(info);
      v.setStyle({resn:[...WAT]},{});
      if(info.hasLigand) for(const n of info.ligandNames) v.setStyle({resn:n},{stick:{colorscheme:'Jmol',radius:0.2},sphere:{colorscheme:'Jmol',scale:0.3}});
      v.zoomTo(); v.render();
      addMsg('bot',`✅ ${file.name} loaded! ${info.complexType}, ${info.atomCount} atoms`);
    } catch(e:any){addMsg('err',e.message);} finally{setLoading(false);}
  },[addMsg]);

  // ═══ LOAD FROM UNIPROT / INTERPRO ═══
  const loadFromUniprot = useCallback(async (uid: string) => {
    if (page === 'welcome') setPage('app');
    addMsg('info', `🔍 Looking up ${uid}...`);

    await new Promise(r => setTimeout(r, 400));

    const upper = uid.trim().toUpperCase();

    if (upper.startsWith('IPR')) {
      addMsg('info', `📋 InterPro ${upper} — searching associated structures...`);
      try {
        const resp = await fetch(
          `https://www.ebi.ac.uk/interpro/api/entry/interpro/${upper}/protein/uniprot?page_size=5`,
          { headers: { Accept: 'application/json' } }
        );
        if (resp.ok) {
          const data = await resp.json();
          const proteins = data.results || [];
          if (proteins.length > 0) {
            const firstAcc = proteins[0]?.metadata?.accession || proteins[0]?.accession;
            if (firstAcc) {
              addMsg('info', `Found UniProt ${firstAcc} — looking for PDB structure...`);
              const pdbIds = await uniprotToPdbList(firstAcc);
              if (pdbIds.length > 0) {
                state.currentUniprot = firstAcc;
                loadPDB(pdbIds[0]);
                addMsg('info', `🔗 UniProt: ${firstAcc} | PDB: ${pdbIds[0]}\nTry "show domains"`);
                return;
              }
              addMsg('info', `No PDB found. Trying AlphaFold for ${firstAcc}...`);
              await loadAlphaFold(firstAcc);
              return;
            }
          }
        }
        addMsg('err', `No structures found for InterPro ${upper}`);
      } catch {
        addMsg('err', `Failed to query InterPro ${upper}`);
      }
      return;
    }

    try {
      const pdbIds = await uniprotToPdbList(upper);
      if (pdbIds.length > 0) {
        state.currentUniprot = upper;
        addMsg('info', `Loading AlphaFold structure for ${upper}...`);

        const afLoaded = await loadAlphaFold(upper);

        if (!afLoaded) {
          addMsg('info', `Trying PDB fallback for ${upper}...`);
          try {
            const pdbIds2 = await uniprotToPdbList(upper);
            if (pdbIds2.length > 0) {
              addMsg('info', `Found PDB: ${pdbIds2[0]}`);
              await loadPDB(pdbIds2[0]);
            } else {
              addMsg('err', `No structure found for ${upper}`);
            }
          } catch {
            addMsg('err', `Failed to find structure for ${upper}`);
          }
        }

        if (!afLoaded) {
          addMsg('info', `No AlphaFold for ${upper}. Trying PDB...`);
          try {
            const pdbIds3 = await uniprotToPdbList(upper);
            if (pdbIds3.length > 0) {
              addMsg('info', `Found PDB: ${pdbIds3[0]}`);
              await loadPDB(pdbIds3[0]);
            } else {
              addMsg('err', `No structure found for ${upper} (neither AlphaFold nor PDB)`);
            }
          } catch {
            addMsg('err', `Failed to find any structure for ${upper}`);
          }
        }
        addMsg('info', `🔗 UniProt: ${upper} → PDB: ${pdbIds[0]}\nTry "show domains"`);
      } else {
        addMsg('info', `No PDB for ${upper}. Trying AlphaFold...`);
        await loadAlphaFold(upper);
      }
    } catch {
      addMsg('err', `Failed to look up ${upper}`);
    }
  }, [page, addMsg, loadPDB]);

  async function loadAlphaFold(acc: string): Promise<boolean> {
    const v = viewerRef.current;
    if (!v) { addMsg('err', 'Viewer not ready.'); return false; }
    setLoading(true);

    try {
      addMsg('info', `🔄 Querying AlphaFold DB API for ${acc}...`);
      const apiResp = await fetch(`https://alphafold.ebi.ac.uk/api/prediction/${acc}`);

      if (apiResp.ok) {
        const apiData = await apiResp.json();
        const entry = Array.isArray(apiData) ? apiData[0] : apiData;

        if (entry) {
          const urls: {url: string; fmt: string}[] = [];
          if (entry.pdbUrl) urls.push({ url: entry.pdbUrl, fmt: 'pdb' });
          if (entry.cifUrl) urls.push({ url: entry.cifUrl, fmt: 'cif' });
          if (entry.bcifUrl) urls.push({ url: entry.bcifUrl, fmt: 'cif' });

          for (const { url, fmt } of urls) {
            try {
              addMsg('info', `🔄 Downloading ${url.split('/').pop()}...`);
              const resp = await fetch(url);
              if (!resp.ok) continue;
              const data = await resp.text();
              if (data.length < 100) continue;

              v.clear(); v.removeAllLabels(); clearSurf(v);
              v.addModel(data, fmt);
              v.setStyle({}, { cartoon: { colorscheme: { prop: 'b', gradient: 'linear', min: 0, max: 100, colors: ['#FF7D45', '#FFDB13', '#65CBF3', '#0053D6'] } } });
              const info = detectMol(v, `AF-${acc}`);
              setMol(info);
              v.zoomTo(); v.render();
              state.currentUniprot = acc;
              setLegendItems([
                { name: '>90 Very high', color: '#0053D6', from: 0, to: 0, category: 'pLDDT' },
                { name: '70-90 High', color: '#65CBF3', from: 0, to: 0, category: 'pLDDT' },
                { name: '50-70 Low', color: '#FFDB13', from: 0, to: 0, category: 'pLDDT' },
                { name: '<50 Very low', color: '#FF7D45', from: 0, to: 0, category: 'pLDDT' },
              ]);
              addMsg('bot', `✅ AlphaFold structure loaded for ${acc}\n🎨 Colored by pLDDT confidence\n${info.atomCount.toLocaleString()} atoms · ${info.sequence.length} residues\n🔗 UniProt: ${acc}\n\nTry: "show domains" · "color by chain" · "reset"`);
              setLoading(false);
              return true;
            } catch { continue; }
          }
        }
      }

      const directUrls = [
        `https://alphafold.ebi.ac.uk/files/AF-${acc}-F1-model_v4.pdb`,
        `https://alphafold.ebi.ac.uk/files/AF-${acc}-F1-model_v4.cif`,
        `https://alphafold.ebi.ac.uk/files/AF-${acc}-F1-model_v3.pdb`,
        `https://alphafold.ebi.ac.uk/files/AF-${acc}-F1-model_v2.pdb`,
      ];

      for (const url of directUrls) {
        try {
          const fmt = url.endsWith('.cif') ? 'cif' : 'pdb';
          const resp = await fetch(url);
          if (!resp.ok) continue;
          const data = await resp.text();
          if (data.length < 100) continue;

          v.clear(); v.removeAllLabels(); clearSurf(v);
          v.addModel(data, fmt);
          v.setStyle({}, { cartoon: { colorscheme: { prop: 'b', gradient: 'linear', min: 0, max: 100, colors: ['#FF7D45', '#FFDB13', '#65CBF3', '#0053D6'] } } });
          const info = detectMol(v, `AF-${acc}`);
          setMol(info);
          v.zoomTo(); v.render();
          state.currentUniprot = acc;
          setLegendItems([
            { name: '>90 Very high', color: '#0053D6', from: 0, to: 0, category: 'pLDDT' },
            { name: '70-90 High', color: '#65CBF3', from: 0, to: 0, category: 'pLDDT' },
            { name: '50-70 Low', color: '#FFDB13', from: 0, to: 0, category: 'pLDDT' },
            { name: '<50 Very low', color: '#FF7D45', from: 0, to: 0, category: 'pLDDT' },
          ]);
          addMsg('bot', `✅ AlphaFold loaded for ${acc}\n🎨 pLDDT coloring\n${info.atomCount.toLocaleString()} atoms\n\nTry: "show domains"`);
          setLoading(false);
          return true;
        } catch { continue; }
      }

      addMsg('err', `No AlphaFold structure found for ${acc}`);
      setLoading(false);
      return false;
    } catch (e: any) {
      addMsg('err', `AlphaFold error: ${e.message}`);
      setLoading(false);
      return false;
    }
  }

  const run = useCallback((text: string) => {
    const t = text.trim();
    if (!t) return;

    if (/toggle\s*legend/i.test(t)) { setShowLegend(v => !v); return; }
    if (/clear\s*legend|remove\s*legend/i.test(t)) { setLegendItems([]); return; }

    addMsg('user', t);
    const upperT = t.toUpperCase().trim();
    if (/^[A-Z][0-9][A-Z0-9]{3}[0-9]$/.test(upperT) || /^IPR\d{6}$/.test(upperT)) {
      loadFromUniprot(upperT);
      return;
    }
    const r = exec(t, viewerRef.current, mol, setLegendItems);
    if (r.loadPdb) { loadPDB(r.loadPdb); return; }

    if (r.asyncAction) {
      addMsg('info', r.desc);
      r.asyncAction(addMsg, viewerRef.current, setMol, setLoading, setLegendItems);
      return;
    }

    const tl = t.toLowerCase();
    if (/color\s*by\s*chain/i.test(tl) && mol) {
      setLegendItems(mol.chains.map((ch, i) => ({
        name: `Chain ${ch}`, color: CHAIN_COL[i % CHAIN_COL.length],
        from: 0, to: 0, category: 'Chain',
      })));
    } else if (/color\s*by\s*(secondary|ss|structure)/i.test(tl)) {
      setLegendItems([
        { name: 'α-Helices', color: '#FF0000', from: 0, to: 0, category: 'SS' },
        { name: 'β-Sheets', color: '#FFC800', from: 0, to: 0, category: 'SS' },
        { name: 'Loops/Coils', color: '#00FF00', from: 0, to: 0, category: 'SS' },
      ]);
    } else if (/color\s*by\s*hydrophob/i.test(tl)) {
      setLegendItems([
        { name: 'Hydrophobic', color: '#FF0000', from: 0, to: 0, category: 'Property' },
        { name: 'Hydrophilic', color: '#0000FF', from: 0, to: 0, category: 'Property' },
      ]);
    } else if (/color\s*by\s*charge/i.test(tl)) {
      setLegendItems([
        { name: 'Positive (+)', color: '#0074D9', from: 0, to: 0, category: 'Charge' },
        { name: 'Negative (−)', color: '#FF4136', from: 0, to: 0, category: 'Charge' },
      ]);
    } else if (/color\s*by\s*(confidence|plddt)/i.test(tl)) {
      setLegendItems([
        { name: '>90 Very high', color: '#0053D6', from: 0, to: 0, category: 'pLDDT' },
        { name: '70-90 High', color: '#65CBF3', from: 0, to: 0, category: 'pLDDT' },
        { name: '50-70 Low', color: '#FFDB13', from: 0, to: 0, category: 'pLDDT' },
        { name: '<50 Very low', color: '#FF7D45', from: 0, to: 0, category: 'pLDDT' },
      ]);
    } else if (/color\s*by\s*bfactor/i.test(tl)) {
      setLegendItems([
        { name: 'Low B-factor', color: '#0000FF', from: 0, to: 0, category: 'B-factor' },
        { name: 'High B-factor', color: '#FF0000', from: 0, to: 0, category: 'B-factor' },
      ]);
    } else if (/\breset\b|\brainbow\b|\bspectrum\b/i.test(tl)) {
      setLegendItems([]);
    }

    addMsg(r.ok ? 'bot' : 'err', (r.ok ? '✅ ' : '') + r.desc);
  }, [mol, addMsg, loadPDB, loadFromUniprot]);

  const handleClickResidue = useCallback((resi:number, chain:string) => {
    run(`select residue ${resi} chain ${chain}`);
  },[run]);

  const roleColor:Record<string,string> = {
    user:theme==='dark'?'#4ECDC4':'#0d9488',
    bot:theme==='dark'?'#F7DC6F':'#b45309',
    info:theme==='dark'?'#95E1D3':'#059669',
    err:'#FF6B6B'
  };
  const roleIcon:Record<string,string> = {user:'👤',bot:'🧬',info:'ℹ️',err:'❌'};

  const quickBtns = [
    {l:'🎨 By Chain',c:'color by chain'},{l:'🌈 Rainbow',c:'rainbow'},
    {l:'🔬 Sticks',c:'show sticks'},{l:'🎭 Cartoon',c:'show cartoon'},
    {l:'⚽ Spheres',c:'show spheres'},{l:'⚡ All Atoms',c:'show all atoms'},
    {l:'🧊 Surface',c:'surface'},{l:'💧 No Water',c:'hide water'},
    {l:'🏷 Labels',c:'label all'},{l:'🚫 No Labels',c:'remove labels'},
    {l:'🔄 Spin',c:'spin'},{l:'⏹ Stop',c:'stop'},
    {l:'📸 Snap',c:'screenshot'},{l:'🔁 Reset',c:'reset'},
  ];

  const advBtns = [
    {l:'🎯 Binding Site',c:'show binding site',s:mol?.hasLigand},
    {l:'💊 Drug',c:'show ligand as ball and stick',s:mol?.hasLigand},
    {l:'🔗 Interface',c:'show contacts',s:(mol?.chains.length||0)>=2},
    {l:'🧬 By SS',c:'color by secondary structure',s:mol?.hasProtein},
    {l:'🌡 B-factor',c:'color by bfactor',s:!!mol},
    {l:'💦 Hydrophob.',c:'color by hydrophobicity',s:mol?.hasProtein},
    {l:'⚡ Charge',c:'color by charge',s:mol?.hasProtein},
    {l:'🔍 Prot Only',c:'isolate protein',s:mol?.hasProtein&&(mol?.hasLigand||mol?.hasDNA||mol?.hasRNA)},
    {l:'💊 Drug Only',c:'isolate ligand',s:mol?.hasLigand},
    {l:'🔮 Disorder',c:'show disorder',s:mol?.hasProtein},
    {l:'📋 Domains',c:'show domains',s:!!mol},
    {l:'📝 Annotations',c:'show annotations',s:!!mol},
    {l:'❓ Identify',c:'what is this',s:!!mol},
    {l:'🌡 Confidence',c:'color by confidence',s:!!mol},
    ...(legendItems.length > 0 ? [{l:'👁 Legend',c:'toggle legend',s:true}] : []),
  ];

  if (page === 'welcome') {
    return <WelcomePage onLoadPdb={(id) => {
      const upper = id.trim().toUpperCase();
      if (/^[A-Z][0-9][A-Z0-9]{3}[0-9]$/.test(upper) || /^IPR\d{6}$/.test(upper)) {
        loadFromUniprot(upper);
      } else {
        loadPDB(upper);
      }
    }} />;
  }

  return (
    <div style={{display:'flex',height:'100vh',width:'100vw',background:T.bg,padding:8,gap:8,fontFamily:"system-ui,sans-serif",boxSizing:'border-box',color:T.text}}>
      {/* LEFT: VIEWER + SEQUENCE */}
      <div style={{flex:1,display:'flex',flexDirection:'column',gap:8,minWidth:0}}>
        <div style={{flex:1,position:'relative',borderRadius:12,overflow:'hidden',border:`1px solid ${T.border}`,background:T.viewer}}>
          <div ref={containerRef} style={{width:'100%',height:'100%',position:'absolute',top:0,left:0}}/>

          {mol && (
            <div style={{
              position:'absolute',top:10,left:10,
              padding:'4px 10px',
              background:'rgba(0,0,0,0.6)',
              borderRadius:6,color:'#aaa',fontSize:11,
              fontFamily:'monospace',zIndex:10,pointerEvents:'none'
            }}>
              {mol.pdbId} · {mol.complexType} · {mol.atomCount.toLocaleString()} atoms
            </div>
          )}

          <DomainLegend
            items={legendItems}
            visible={showLegend}
            onToggle={() => setShowLegend(v => !v)}
            onClear={() => {
              setLegendItems([]);
              if (viewerRef.current && mol) {
                viewerRef.current.setStyle({}, {cartoon: {color: 'spectrum'}});
                if (mol.hasLigand) {
                  for (const n of mol.ligandNames) {
                    viewerRef.current.setStyle({resn: n}, {
                      stick: {colorscheme: 'Jmol', radius: 0.2},
                      sphere: {colorscheme: 'Jmol', scale: 0.3}
                    });
                  }
                }
                viewerRef.current.render();
              }
            }}
            onClickDomain={(from, to) => {
              if (viewerRef.current) {
                const resi: number[] = [];
                for (let i = from; i <= to; i++) resi.push(i);
                viewerRef.current.zoomTo({resi}, 800);
              }
            }}
            theme={theme}
          />

          {!mol && !loading && (
            <div style={{
              position:'absolute',top:'50%',left:'50%',
              transform:'translate(-50%,-50%)',
              textAlign:'center',zIndex:10,pointerEvents:'none',color:T.muted
            }}>
              <div style={{fontSize:48,marginBottom:10}}>🧬</div>
              <div style={{fontSize:16,fontWeight:600}}>No molecule loaded</div>
              <div style={{fontSize:12,marginTop:6}}>Type "load 1UBQ" or use toolbar</div>
            </div>
          )}

          {loading && (
            <div style={{
              position:'absolute',top:'50%',left:'50%',
              transform:'translate(-50%,-50%)',
              color:'#F7DC6F',fontSize:18,zIndex:20
            }}>
              ⏳ Loading...
            </div>
          )}
        </div>

        <SequenceViewer
          mol={mol}
          onClickResidue={handleClickResidue}
          theme={theme}
          legendItems={legendItems}
        />
      </div>

      {/* RIGHT: TOOLBAR + CHAT */}
      <div style={{width:400,display:'flex',flexDirection:'column',gap:8,minWidth:280}}>
        <div style={{background:T.panel,borderRadius:12,padding:10,border:`1px solid ${T.border}`,display:'flex',flexDirection:'column',gap:6}}>
          <div style={{display:'flex',gap:4,alignItems:'center',flexWrap:'wrap'}}>
            <button onClick={() => setPage('welcome')} style={{ padding: '5px 8px', background: 'transparent', border: `1px solid ${T.border}`, borderRadius: 6, color: T.muted, fontSize: 11, cursor: 'pointer' }} title="Home">🏠</button>
            <input value={pdbInput} onChange={e=>setPdbInput(e.target.value.toUpperCase())} onKeyDown={e=>{if(e.key==='Enter'&&pdbInput.length>=4){const v=pdbInput.trim().toUpperCase();if(/^[0-9]/.test(v))loadPDB(v);else loadFromUniprot(v);setPdbInput('');}}} placeholder="PDB / UniProt / IPR" maxLength={12} style={{width:130,padding:'5px 8px',background:T.input,border:`1px solid ${T.border}`,borderRadius:6,color:T.text,fontSize:11,fontFamily:'monospace',textTransform:'uppercase',outline:'none'}}/>
            <button onClick={()=>{if(pdbInput.length>=4){const v=pdbInput.trim().toUpperCase();if(/^[0-9]/.test(v))loadPDB(v);else loadFromUniprot(v);setPdbInput('');}}} disabled={pdbInput.length<4||loading} style={{padding:'5px 10px',background:pdbInput.length>=4?T.accent:T.btnBg,border:'none',borderRadius:6,color:'#fff',fontSize:11,cursor:'pointer'}}>📥 Load</button>
            <label style={{padding:'5px 10px',background:T.btnBg,border:`1px solid ${T.border}`,borderRadius:6,color:T.muted,fontSize:11,cursor:'pointer',display:'inline-flex',alignItems:'center',gap:4}}>📂 Upload<input type="file" accept=".pdb,.ent,.cif,.mol2,.sdf" style={{display:'none'}} onChange={e=>{const f=e.target.files?.[0];if(f)uploadFile(f);e.target.value='';}}/></label>
            <div style={{position:'relative'}}>
              <button onClick={()=>setShowSamples(!showSamples)} style={{padding:'5px 10px',background:T.btnBg,border:'none',borderRadius:6,color:T.muted,fontSize:11,cursor:'pointer'}}>🧪 Samples ▾</button>
              {showSamples&&<div style={{position:'absolute',top:'110%',right:0,background:T.card,borderRadius:8,border:`1px solid ${T.border}`,zIndex:100,width:240,maxHeight:240,overflowY:'auto',boxShadow:'0 8px 24px rgba(0,0,0,0.3)'}}>
                {SAMPLES.map(s=><div key={s.id} onClick={()=>{loadPDB(s.id);setShowSamples(false);}} style={{padding:'6px 10px',cursor:'pointer',borderBottom:`1px solid ${T.border}`,display:'flex',gap:6,alignItems:'center'}} onMouseEnter={e=>e.currentTarget.style.background=T.btnHover} onMouseLeave={e=>e.currentTarget.style.background='transparent'}>
                  <span style={{padding:'1px 4px',background:`${T.accent}22`,borderRadius:3,color:T.accent,fontSize:10,fontFamily:'monospace',fontWeight:600}}>{s.id}</span>
                  <div><div style={{color:T.text,fontSize:11}}>{s.name}</div><div style={{color:T.muted,fontSize:9}}>{s.desc}</div></div>
                </div>)}
              </div>}
            </div>
            <button onClick={()=>setTheme(t=>t==='dark'?'light':'dark')} style={{padding:'5px 8px',background:T.btnBg,border:'none',borderRadius:6,color:T.muted,fontSize:11,cursor:'pointer',marginLeft:'auto'}}>{theme==='dark'?'☀️':'🌙'}</button>
          </div>
          {mol&&<div style={{display:'flex',gap:4,flexWrap:'wrap',alignItems:'center'}}>
            <span style={{padding:'2px 6px',background:`${T.accent}22`,borderRadius:3,color:T.accent,fontSize:10,fontWeight:600}}>{mol.pdbId}</span>
            <span style={{color:T.muted,fontSize:10}}>{mol.complexType}</span>
            {mol.hasProtein&&<span style={{padding:'2px 5px',background:'#2ECC4022',borderRadius:3,color:'#2ECC40',fontSize:9}}>Protein</span>}
            {mol.hasDNA&&<span style={{padding:'2px 5px',background:'#FF851B22',borderRadius:3,color:'#FF851B',fontSize:9}}>DNA</span>}
            {mol.hasRNA&&<span style={{padding:'2px 5px',background:'#B10DC922',borderRadius:3,color:'#B10DC9',fontSize:9}}>RNA</span>}
            {mol.hasLigand&&<span style={{padding:'2px 5px',background:'#F7DC6F22',borderRadius:3,color:'#F7DC6F',fontSize:9}}>💊 {mol.ligandNames.join(',')}</span>}
          </div>}
          <div style={{display:'flex',gap:3,flexWrap:'wrap'}}>
            {quickBtns.map(b=><button key={b.c} onClick={()=>run(b.c)} title={b.c} style={{padding:'3px 6px',background:T.card,border:`1px solid ${T.border}`,borderRadius:5,color:T.text,fontSize:10,cursor:'pointer'}} onMouseEnter={e=>{e.currentTarget.style.background=T.btnHover;e.currentTarget.style.borderColor=T.accent;}} onMouseLeave={e=>{e.currentTarget.style.background=T.card;e.currentTarget.style.borderColor=T.border;}}>{b.l}</button>)}
          </div>
          {mol&&<div style={{display:'flex',gap:3,flexWrap:'wrap'}}>
            {advBtns.filter(b=>b.s).map(b=><button key={b.c} onClick={()=>run(b.c)} title={b.c} style={{padding:'3px 6px',background:theme==='dark'?'#1a0a2e':'#f0e6ff',border:`1px solid ${theme==='dark'?'#3a2a6e':'#c4b5fd'}`,borderRadius:5,color:theme==='dark'?'#b8a2e8':'#6d28d9',fontSize:10,cursor:'pointer'}} onMouseEnter={e=>e.currentTarget.style.background=theme==='dark'?'#2a1a4e':'#e0d5ff'} onMouseLeave={e=>e.currentTarget.style.background=theme==='dark'?'#1a0a2e':'#f0e6ff'}>{b.l}</button>)}
          </div>}
        </div>

        {/* CHAT */}
        <div style={{flex:1,display:'flex',flexDirection:'column',background:T.panel,borderRadius:12,overflow:'hidden',border:`1px solid ${T.border}`,minHeight:0}}>
          <div style={{padding:'8px 12px',borderBottom:`1px solid ${T.border}`,background:T.card,display:'flex',alignItems:'center',gap:6}}>
            <span style={{fontSize:16}}>💬</span>
            <span style={{fontWeight:600,fontSize:13}}>MolChat</span>
            <span style={{color:T.muted,fontSize:10,marginLeft:'auto'}}>Type "help"</span>
          </div>
          <div style={{flex:1,overflowY:'auto',padding:'10px 12px',display:'flex',flexDirection:'column',gap:6}}>
            {msgs.map(m=><div key={m.id} style={{display:'flex',gap:6,alignItems:'flex-start'}}>
              <span style={{fontSize:12,flexShrink:0,marginTop:2}}>{roleIcon[m.role]}</span>
              <div style={{color:roleColor[m.role],fontSize:12,lineHeight:1.5,whiteSpace:'pre-wrap',wordBreak:'break-word',fontWeight:m.role==='user'?500:400}}>{m.text}</div>
            </div>)}
            <div ref={chatEndRef}/>
          </div>
          <div style={{padding:'8px 12px',borderTop:`1px solid ${T.border}`,display:'flex',gap:6}}>
            <input value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){run(input);setInput('');}}} placeholder='Type anything... (e.g. les hélices en rouge)' style={{flex:1,padding:'8px 12px',background:T.input,border:`1px solid ${T.border}`,borderRadius:8,color:T.text,fontSize:12,outline:'none'}} onFocus={e=>e.target.style.borderColor=T.accent} onBlur={e=>e.target.style.borderColor=T.border}/>
            <button onClick={()=>{run(input);setInput('');}} style={{padding:'8px 14px',background:T.accent,border:'none',borderRadius:8,color:'#fff',fontSize:13,cursor:'pointer'}}>▶</button>
          </div>
        </div>
      </div>
    </div>
  );
}