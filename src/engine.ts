import type { MolInfo, ParsedEntities } from './types';
import {
  AA, DNA_R, RNA_R, WAT, IONS,
  HYDROPHOBIC, POLAR, POS, NEG,
  CHAIN_COL, COLORS, AA3to1,
} from './constants';
import state from './state';
import { helpText, infoText, mkStyle, fuzzyLookup } from './utils';
import {
  NOISE, ACTION_WORDS, COLOR_WORDS,
  PROPERTY_WORDS, getTargetWords, parseInput,
} from './nlu';
import {
  pdbToUniprot, fetchUniProtFeatures,
  fetchInterProDomains, applyDomainColors, searchRCSB,
} from './api';

// ═══════════════════════════════════════════
//  DATA TABLES FOR ANALYSIS
// ═══════════════════════════════════════════
const AA_FULL: Record<string,string> = {
  ALA:'Alanine',ARG:'Arginine',ASN:'Asparagine',ASP:'Aspartic acid',
  CYS:'Cysteine',GLN:'Glutamine',GLU:'Glutamic acid',GLY:'Glycine',
  HIS:'Histidine',ILE:'Isoleucine',LEU:'Leucine',LYS:'Lysine',
  MET:'Methionine',PHE:'Phenylalanine',PRO:'Proline',SER:'Serine',
  THR:'Threonine',TRP:'Tryptophan',TYR:'Tyrosine',VAL:'Valine',
};
const MW_TABLE: Record<string,number> = {
  ALA:89.09,ARG:174.20,ASN:132.12,ASP:133.10,CYS:121.16,
  GLN:146.15,GLU:147.13,GLY:75.03,HIS:155.16,ILE:131.17,
  LEU:131.17,LYS:146.19,MET:149.21,PHE:165.19,PRO:115.13,
  SER:105.09,THR:119.12,TRP:204.23,TYR:181.19,VAL:117.15,
};
const HYDRO_KD: Record<string,number> = {
  ILE:4.5,VAL:4.2,LEU:3.8,PHE:2.8,CYS:2.5,MET:1.9,ALA:1.8,
  GLY:-0.4,THR:-0.7,SER:-0.8,TRP:-0.9,TYR:-1.3,PRO:-1.6,
  HIS:-3.2,GLU:-3.5,GLN:-3.5,ASP:-3.5,ASN:-3.5,LYS:-3.9,ARG:-4.5,
};
const CHARGE_MAP: Record<string,string> = {
  ARG:'+ positive',LYS:'+ positive',HIS:'+ (partial)',
  ASP:'− negative',GLU:'− negative',
};

// ═══════════════════════════════════════════
//  UNDO / REDO SYSTEM
// ═══════════════════════════════════════════
interface ViewerSnapshot { view: any }
const _undoStack: ViewerSnapshot[] = [];
const _redoStack: ViewerSnapshot[] = [];

function pushUndo(viewer: any) {
  try {
    _undoStack.push({ view: viewer.getView() });
    if (_undoStack.length > 30) _undoStack.shift();
    _redoStack.length = 0;
  } catch {}
}
function doUndo(viewer: any): {ok:boolean;desc:string} {
  if (!_undoStack.length) return {ok:false,desc:'Nothing to undo.'};
  _redoStack.push({ view: viewer.getView() });
  const s = _undoStack.pop()!;
  viewer.setView(s.view); viewer.render();
  return {ok:true,desc:'↩️ View restored.'};
}
function doRedo(viewer: any): {ok:boolean;desc:string} {
  if (!_redoStack.length) return {ok:false,desc:'Nothing to redo.'};
  _undoStack.push({ view: viewer.getView() });
  const s = _redoStack.pop()!;
  viewer.setView(s.view); viewer.render();
  return {ok:true,desc:'↪️ View restored.'};
}

// ═══════════════════════════════════════════
//  SURFACE MANAGEMENT
// ═══════════════════════════════════════════
export function clearSurf(v: any) {
    // Method 1: try removeAllSurfaces (most reliable)
    try { v.removeAllSurfaces(); } catch {}
    // Method 2: try stored references
    for (const s of state.surfaces) {
      try { v.removeSurface(s); } catch {}
    }
    state.surfaces = [];
  }

// ═══════════════════════════════════════════
//  ANALYSIS: COMPOSITION
// ═══════════════════════════════════════════
function analyzeComposition(viewer: any, info: MolInfo|null): {ok:boolean;desc:string} {
  if (!viewer || !info) return {ok:false,desc:'No molecule loaded.'};
  const atoms: any[] = viewer.selectedAtoms({atom:'CA'});
  const counts: Record<string,number> = {};
  for (const a of atoms) {
    if (!AA.has(a.resn)) continue;
    counts[a.resn] = (counts[a.resn]||0) + 1;
  }
  const total = Object.values(counts).reduce((a,b)=>a+b,0);
  if (!total) return {ok:false,desc:'No protein residues found.'};
  const sorted = Object.entries(counts).sort((a,b)=>b[1]-a[1]);
  const lines = [`📊 Amino Acid Composition (${total} residues):\n`];
  for (const [aa, c] of sorted) {
    const pct = (100*c/total).toFixed(1);
    const bar = '█'.repeat(Math.round(parseFloat(pct)*0.5));
    const one = AA3to1[aa]||'?';
    lines.push(`  ${aa}(${one}) ${String(c).padStart(4)} ${pct.padStart(5)}%  ${bar}`);
  }
  // Property summary
  const hydro = sorted.filter(([aa])=>HYDROPHOBIC.has(aa)).reduce((s,[,c])=>s+c,0);
  const polar_ = sorted.filter(([aa])=>POLAR.has(aa)).reduce((s,[,c])=>s+c,0);
  const pos_ = sorted.filter(([aa])=>POS.has(aa)).reduce((s,[,c])=>s+c,0);
  const neg_ = sorted.filter(([aa])=>NEG.has(aa)).reduce((s,[,c])=>s+c,0);
  lines.push('');
  lines.push(`  Hydrophobic: ${hydro} (${(100*hydro/total).toFixed(1)}%)`);
  lines.push(`  Polar:       ${polar_} (${(100*polar_/total).toFixed(1)}%)`);
  lines.push(`  Positive:    ${pos_} (${(100*pos_/total).toFixed(1)}%)`);
  lines.push(`  Negative:    ${neg_} (${(100*neg_/total).toFixed(1)}%)`);
  return {ok:true, desc:lines.join('\n')};
}

// ═══════════════════════════════════════════
//  ANALYSIS: MOLECULAR WEIGHT
// ═══════════════════════════════════════════
function analyzeMW(viewer: any, info: MolInfo|null): {ok:boolean;desc:string} {
  if (!viewer || !info) return {ok:false,desc:'No molecule loaded.'};
  const atoms: any[] = viewer.selectedAtoms({atom:'CA'});
  const residues = atoms.filter((a:any)=>AA.has(a.resn));
  if (!residues.length) return {ok:false,desc:'No protein residues.'};
  const n = residues.length;
  let mw = 0;
  for (const a of residues) mw += MW_TABLE[a.resn] || 110;
  mw -= (n-1) * 18.015; // water loss per peptide bond
  const lines = [
    `📊 Molecular Weight:`,
    `  Residues: ${n}`,
    `  MW: ${mw.toLocaleString(undefined,{maximumFractionDigits:0})} Da (${(mw/1000).toFixed(2)} kDa)`,
    `  Average residue: ${(mw/n).toFixed(1)} Da`,
  ];
  // Extinction coefficient estimate (Pace method)
  const nW = residues.filter((a:any)=>a.resn==='TRP').length;
  const nY = residues.filter((a:any)=>a.resn==='TYR').length;
  const nC = residues.filter((a:any)=>a.resn==='CYS').length;
  const ext = nW*5500 + nY*1490 + Math.floor(nC/2)*125;
  if (ext > 0) {
    lines.push(`  ε₂₈₀ (est.): ${ext.toLocaleString()} M⁻¹cm⁻¹`);
    lines.push(`  A₂₈₀ (1mg/ml): ${(ext/(mw)).toFixed(3)}`);
  }
  return {ok:true, desc:lines.join('\n')};
}

// ═══════════════════════════════════════════
//  ANALYSIS: FASTA SEQUENCE
// ═══════════════════════════════════════════
function generateFASTA(viewer: any, info: MolInfo|null): {ok:boolean;desc:string} {
  if (!info || !info.sequence.length) return {ok:false,desc:'No sequence data.'};
  const byChain = new Map<string,{resi:number;resn:string}[]>();
  for (const r of info.sequence) {
    if (!AA.has(r.resn)) continue;
    if (!byChain.has(r.chain)) byChain.set(r.chain,[]);
    byChain.get(r.chain)!.push(r);
  }
  const lines: string[] = [];
  for (const [ch, residues] of byChain) {
    residues.sort((a,b)=>a.resi-b.resi);
    const seq = residues.map(r=>AA3to1[r.resn]||'X').join('');
    lines.push(`>${info.pdbId}_chain${ch} | ${seq.length} aa`);
    // Format 60 per line
    for (let i=0; i<seq.length; i+=60) {
      const block = seq.slice(i,i+60);
      const spaced = block.replace(/(.{10})/g,'$1 ').trim();
      lines.push(`  ${String(residues[i]?.resi||'').padStart(5)} ${spaced}`);
    }
    lines.push('');
  }
  return {ok:true, desc:`🧬 FASTA Sequence:\n\n${lines.join('\n')}`};
}

// ═══════════════════════════════════════════
//  ANALYSIS: DISULFIDE BONDS
// ═══════════════════════════════════════════
function detectDisulfides(viewer: any): {ok:boolean;desc:string} {
  if (!viewer) return {ok:false,desc:'No viewer.'};
  const cysSG: any[] = viewer.selectedAtoms({resn:'CYS',atom:'SG'});
  if (cysSG.length < 2) return {ok:true,desc:'📊 No cysteine SG atoms found (0 disulfide bonds).'};
  const bonds: {c1:string;r1:number;c2:string;r2:number;dist:number}[] = [];
  for (let i=0; i<cysSG.length; i++) {
    for (let j=i+1; j<cysSG.length; j++) {
      const a=cysSG[i], b=cysSG[j];
      const dx=a.x-b.x, dy=a.y-b.y, dz=a.z-b.z;
      const d = Math.sqrt(dx*dx+dy*dy+dz*dz);
      if (d < 2.5) {
        bonds.push({c1:a.chain,r1:a.resi,c2:b.chain,r2:b.resi,dist:d});
      }
    }
  }
  // Highlight disulfide bonds
  if (bonds.length > 0) {
    for (const b of bonds) {
      viewer.addStyle({resn:'CYS',resi:[b.r1,b.r2]},{stick:{color:'#FFD700',radius:0.15}});
      // Draw a cylinder between SG atoms
      const a1 = cysSG.find((a:any)=>a.resi===b.r1);
      const a2 = cysSG.find((a:any)=>a.resi===b.r2);
      if (a1 && a2) {
        viewer.addCylinder({
          start:{x:a1.x,y:a1.y,z:a1.z},
          end:{x:a2.x,y:a2.y,z:a2.z},
          radius:0.08, color:'#FFD700', fromCap:true, toCap:true,
        });
      }
    }
    viewer.render();
  }
  const lines = [`📊 Disulfide Bonds: ${bonds.length}\n`];
  for (const b of bonds) {
    lines.push(`  🔗 ${b.c1}:CYS${b.r1} ↔ ${b.c2}:CYS${b.r2}  d=${b.dist.toFixed(2)}Å`);
  }
  if (bonds.length === 0) lines.push('  No disulfide bonds detected (SG-SG > 2.5Å)');
  lines.push(`\n  (${cysSG.length} cysteine SG atoms scanned)`);
  return {ok:true, desc:lines.join('\n')};
}

// ═══════════════════════════════════════════
//  ANALYSIS: DISTANCE
// ═══════════════════════════════════════════
function measureDistance(viewer: any, resi1: number, resi2: number, chain?: string): {ok:boolean;desc:string} {
  if (!viewer) return {ok:false,desc:'No viewer.'};
  const sel1 = chain ? {resi:resi1,chain,atom:'CA'} : {resi:resi1,atom:'CA'};
  const sel2 = chain ? {resi:resi2,chain,atom:'CA'} : {resi:resi2,atom:'CA'};
  const a1 = viewer.selectedAtoms(sel1);
  const a2 = viewer.selectedAtoms(sel2);
  if (!a1.length) return {ok:false,desc:`Residue ${resi1} not found.`};
  if (!a2.length) return {ok:false,desc:`Residue ${resi2} not found.`};
  const p=a1[0], q=a2[0];
  const dx=p.x-q.x, dy=p.y-q.y, dz=p.z-q.z;
  const dist = Math.sqrt(dx*dx+dy*dy+dz*dz);
  // Highlight both residues
  viewer.addStyle({resi:[resi1,resi2]},{stick:{color:'#FF6B6B',radius:0.15}});
  // Draw dashed line
  viewer.addCylinder({
    start:{x:p.x,y:p.y,z:p.z}, end:{x:q.x,y:q.y,z:q.z},
    radius:0.05, color:'#FF6B6B', dashed:true, fromCap:true, toCap:true,
  });
  // Label at midpoint
  viewer.addLabel(`${dist.toFixed(1)}Å`,{
    position:{x:(p.x+q.x)/2,y:(p.y+q.y)/2,z:(p.z+q.z)/2},
    backgroundColor:'#000000dd',fontColor:'#FF6B6B',fontSize:14,padding:3,
  });
  viewer.zoomTo({resi:[resi1,resi2]},800);
  viewer.render();
  const r1name = a1[0].resn, r2name = a2[0].resn;
  // Check if within same domain
  const d1 = state.cachedDomains.find(d=>d.from<=resi1&&resi1<=d.to);
  const d2 = state.cachedDomains.find(d=>d.from<=resi2&&resi2<=d.to);
  const lines = [
    `📏 Distance: ${r1name}${resi1} ↔ ${r2name}${resi2}`,
    `   Cα–Cα: ${dist.toFixed(2)} Å`,
  ];
  if (d1) lines.push(`   ${r1name}${resi1} in: ${d1.name} (${d1.from}–${d1.to})`);
  if (d2) lines.push(`   ${r2name}${resi2} in: ${d2.name} (${d2.from}–${d2.to})`);
  if (d1 && d2 && d1 !== d2) lines.push(`   ⚡ Inter-domain distance`);
  if (d1 && d1 === d2) lines.push(`   📦 Intra-domain distance (${d1.name})`);
  if (dist < 8) lines.push(`   💡 Close contact (<8Å)`);
  return {ok:true, desc:lines.join('\n')};
}

// ═══════════════════════════════════════════
//  ANALYSIS: CONTACTS
// ═══════════════════════════════════════════
function analyzeContacts(viewer: any, info: MolInfo|null, cutoff=5): {ok:boolean;desc:string} {
  if (!viewer || !info) return {ok:false,desc:'No molecule.'};
  if (!info.hasLigand || !info.ligandNames.length) {
    return {ok:false,desc:'No ligand found for contact analysis.'};
  }
  const ligName = info.ligandNames[0];
  const ligAtoms: any[] = viewer.selectedAtoms({resn:ligName});
  if (!ligAtoms.length) return {ok:false,desc:`Ligand ${ligName} not found.`};
  // Find protein CA atoms near ligand
  const allCA: any[] = viewer.selectedAtoms({atom:'CA'});
  const contacts: {chain:string;resi:number;resn:string;dist:number}[] = [];
  const seen = new Set<number>();
  for (const ca of allCA) {
    if (!AA.has(ca.resn) || seen.has(ca.resi)) continue;
    let minD = Infinity;
    for (const la of ligAtoms) {
      const dx=ca.x-la.x, dy=ca.y-la.y, dz=ca.z-la.z;
      const d = Math.sqrt(dx*dx+dy*dy+dz*dz);
      if (d < minD) minD = d;
    }
    if (minD <= cutoff) {
      seen.add(ca.resi);
      contacts.push({chain:ca.chain,resi:ca.resi,resn:ca.resn,dist:minD});
    }
  }
  contacts.sort((a,b)=>a.dist-b.dist);
  // Highlight contacts
  if (contacts.length > 0) {
    const resis = contacts.map(c=>c.resi);
    viewer.addStyle({resi:resis},{stick:{colorscheme:'Jmol',radius:0.12}});
    viewer.addStyle({resn:ligName},{stick:{colorscheme:'Jmol',radius:0.2},sphere:{colorscheme:'Jmol',scale:0.3}});
    viewer.zoomTo({resn:ligName},800);
    viewer.render();
  }
  const lines = [`📊 Contacts with ${ligName} (<${cutoff}Å): ${contacts.length}\n`];
  for (const c of contacts) {
    const full = AA_FULL[c.resn] || c.resn;
    const one = AA3to1[c.resn] || '?';
    const dom = state.cachedDomains.find(d=>d.from<=c.resi&&c.resi<=d.to);
    const domStr = dom ? ` [${dom.name}]` : '';
    lines.push(`  • ${c.chain}:${c.resn}${c.resi}(${one}) ${full.padEnd(14)} ${c.dist.toFixed(1)}Å${domStr}`);
  }
  return {ok:true, desc:lines.join('\n')};
}

// ═══════════════════════════════════════════
//  SHOW RESIDUE IN DOMAIN CONTEXT
// ═══════════════════════════════════════════
function showResidueInDomainContext(
    viewer: any, resi: number, info: MolInfo|null, chain?: string, color?: string, targetDomain?: any,
  ): {ok:boolean;desc:string} {
  if (!viewer || !info) return {ok:false,desc:'No molecule loaded.'};

  const sel = chain ? {resi,chain} : {resi};
  const atoms: any[] = viewer.selectedAtoms(sel);
  const protAtoms = atoms.filter((a:any)=>AA.has(a.resn));
  if (!protAtoms.length) {
    const maxR = info.sequence.length > 0 ? Math.max(...info.sequence.map(s=>s.resi)) : 0;
    const minR = info.sequence.length > 0 ? Math.min(...info.sequence.map(s=>s.resi)) : 0;
    return {ok:false,desc:`❌ Residue ${resi} not found.\nValid range: ${minR}–${maxR}`};
  }

  const ca = protAtoms.find((a:any)=>a.atom==='CA') || protAtoms[0];
  const resn = ca.resn, ch = ca.chain||'?', ss = ca.ss||'', bf = ca.b||0;
  const one = AA3to1[resn]||'?';
  const ssLbl: Record<string,string> = {h:'α-Helix',s:'β-Sheet',l:'Loop',c:'Coil',t:'Turn','':'Coil'};
  const hydro = HYDRO_KD[resn] ?? 0;
  const charge = CHARGE_MAP[resn] || 'neutral';

  // Find containing domain(s)
  const containing = state.cachedDomains.filter(d=>d.from<=resi&&resi<=d.to);
// If a specific target domain was requested, check membership
let inRequestedDomain = true;
if (targetDomain) {
  inRequestedDomain = resi >= targetDomain.from && resi <= targetDomain.to;
}
  // Visual: highlight residue
  const hlCol = color || '#FFD700';
  viewer.setStyle(sel,{
    cartoon:{color:hlCol,opacity:1},
    stick:{color:hlCol,radius:0.18},
    sphere:{color:hlCol,scale:0.35},
  });
  // Environment ±2
  const envResi: number[] = [];
  for (let i=Math.max(1,resi-2); i<=resi+2; i++) if (i!==resi) envResi.push(i);
  if (envResi.length) {
    const envSel = chain ? {resi:envResi,chain} : {resi:envResi};
    viewer.addStyle(envSel,{stick:{colorscheme:'Jmol',radius:0.08,opacity:0.5}});
  }
  // Label
  viewer.addLabel(`${resn}${resi} (${one})`,{
    position:{x:ca.x,y:ca.y,z:ca.z},
    backgroundColor:'#000000dd',fontColor:hlCol,fontSize:14,padding:4,borderRadius:4,
  });
  viewer.zoomTo(sel,800); viewer.render();

  // Build description
  const L: string[] = [];
  L.push(`═══════════════════════════════════════`);
  L.push(`🔬 RESIDUE ${resi}: ${resn} (${one}) — ${AA_FULL[resn]||resn}`);
  L.push(`───────────────────────────────────────`);
  L.push(`📍 Chain       : ${ch}`);
  L.push(`🌀 Sec. struct : ${ssLbl[ss]||ss||'Unknown'}`);
  L.push(`📊 B-factor    : ${bf.toFixed(1)}`);
  L.push(`💧 Hydrophob.  : ${hydro>0?'+':''}${hydro.toFixed(1)} (KD)`);
  L.push(`⚡ Charge pH7  : ${charge}`);

  if (targetDomain) {
    L.push(`───────────────────────────────────────`);
    if (inRequestedDomain) {
      const len = targetDomain.to - targetDomain.from + 1;
      const pos = resi - targetDomain.from + 1;
      const pct = Math.round(100 * pos / len);
      const bW = 25, mk = Math.round(bW * pos / len);
      const bar = '░'.repeat(Math.max(0, mk - 1)) + '█' + '░'.repeat(Math.max(0, bW - mk));
      L.push(`📦 IN REQUESTED DOMAIN:`);
      L.push(`┌─ 🏷️  ${targetDomain.name}`);
      L.push(`│  Category : ${targetDomain.category || ''}`);
      L.push(`│  Range    : ${targetDomain.from}–${targetDomain.to} (${len} aa)`);
      L.push(`│  Position : ${pos}/${len} (${pct}%)`);
      L.push(`│  [${bar}]`);
      L.push(`└─`);
    } else {
      L.push(`⚠️ Residue ${resi} is NOT in ${targetDomain.name}`);
      L.push(`   Domain range: ${targetDomain.from}–${targetDomain.to}`);
      if (containing.length > 0) {
        L.push(`   But it IS in: ${containing.map(d => d.name).join(', ')}`);
      }
    }
  } else if (containing.length > 0) {
    L.push(`───────────────────────────────────────`);
    L.push(`📦 DOMAIN${containing.length > 1 ? 'S' : ''} CONTAINING THIS RESIDUE:`);
    for (const d of containing) {
      const len = d.to - d.from + 1;
      const pos = resi - d.from + 1;
      const pct = Math.round(100 * pos / len);
      const bW = 25, mk = Math.round(bW * pos / len);
      const bar = '░'.repeat(Math.max(0, mk - 1)) + '█' + '░'.repeat(Math.max(0, bW - mk));
      L.push(`┌─ 🏷️  ${d.name}`);
      L.push(`│  Category : ${d.category}`);
      L.push(`│  Range    : ${d.from}–${d.to} (${len} aa)`);
      L.push(`│  Position : ${pos}/${len} (${pct}%)`);
      L.push(`│  [${bar}]`);
      L.push(`└─`);
    }
  } else {
    L.push(`───────────────────────────────────────`);
    L.push(`📦 Not in any annotated domain`);
    if (state.cachedDomains.length > 0) {
      let nearest: any = null, minD = Infinity, dir = '';
      for (const d of state.cachedDomains) {
        let dist: number, direction: string;
        if (resi < d.from) { dist = d.from - resi; direction = `→ ${dist} res before`; }
        else if (resi > d.to) { dist = resi - d.to; direction = `← ${dist} res after`; }
        else { dist = 0; direction = 'inside'; }
        if (dist < minD) { minD = dist; nearest = d; dir = direction; }
      }
      if (nearest && minD > 0) L.push(`💡 Nearest: ${nearest.name} (${nearest.from}–${nearest.to}) ${dir}`);
    }
  }

  // Neighborhood ±3
  const allCA: any[] = viewer.selectedAtoms({atom:'CA'});
  const neigh = allCA
    .filter((a:any)=>AA.has(a.resn)&&a.resi>=resi-3&&a.resi<=resi+3&&(!chain||a.chain===chain))
    .sort((a:any,b:any)=>a.resi-b.resi);
  const seenR = new Set<number>();
  const uniq = neigh.filter((a:any)=>{if(seenR.has(a.resi))return false;seenR.add(a.resi);return true;});
  if (uniq.length) {
    L.push(`───────────────────────────────────────`);
    L.push(`🔍 Neighborhood (±3):`);
    let seqL='', mkL='';
    for (const a of uniq) {
      const o=AA3to1[a.resn]||'?', tag=a.resi===resi?' ◄◄◄':'', arrow=a.resi===resi?'►':' ';
      L.push(`${arrow} ${a.resn} ${String(a.resi).padStart(5)} SS=${a.ss||'-'} B=${(a.b||0).toFixed(1)}${tag}`);
      seqL+=o; mkL+=a.resi===resi?'▲':' ';
    }
    L.push(`  Seq: ${seqL}`);
    L.push(`       ${mkL}`);
  }
  L.push(`═══════════════════════════════════════`);

  const domLabel = containing.length>0 ? containing[0].name : 'outside domains';
  if (state._setLegendFn) {
    // Don't replace legend, just note
  }
  return {ok:true, desc:L.join('\n')};
}
    
// ═══════════════════════════════════════════
//  ENHANCED HELP
// ═══════════════════════════════════════════
function enhancedHelp(): string {
  return `📋 MolChat Commands (EN + FR):

🎨 COLOR
  color [target] [color]         colorie les hélices en rouge
  color by chain/element/bfactor/spectrum/hydrophobicity/charge/ss
  color domain 1 red             color all domains

🔬 SHOW / HIDE
  show cartoon/sticks/spheres/lines/ball-and-stick/surface
  show only [target]             hide [target]

🔍 ZOOM / SELECT
  zoom [target]                  zoom in / zoom out
  highlight [target]             select residue 45

🏷️ LABELS
  label [target]                 remove labels

📦 DOMAINS
  show domains                   show annotations
  show domain 2                  color domain 1 red
  isolate domain 3               hide domain 2
  show residue 125               where is residue 300
  color domain 1 red and domain 2 blue

📊 ANALYSIS (NEW)
  composition                    amino acid composition
  molecular weight               masse moléculaire
  sequence / fasta               show FASTA sequence
  disulfide bonds                ponts disulfure
  distance 14, 29                distance entre résidus
  contacts                       ligand contacts (<5Å)

🧬 API
  search kinase                  load 1UBQ
  show domains                   show annotations

🔄 UTILITY
  undo / redo                    reset
  spin / stop                    screenshot
  toggle legend                  clear legend

🎯 TARGETS
  chain A · residue 45 · residues 10-50
  helices/sheets/loops · protein/DNA/RNA/ligand
  hydrophobic/polar/charged/aromatic · all

🌍 BILINGUAL: English ✅ | French ✅ | Mix ✅ | Typos ✅`;
}

// ═══════════════════════════════════════════
//  COLOR BY PROPERTY
// ═══════════════════════════════════════════
function executeColorByProperty(viewer:any, prop:string, sel:any, label:string, info:MolInfo|null): {ok:boolean;desc:string} {
  viewer.setStyle({}, {cartoon:{}});
  switch (prop) {
    case 'chain':
      viewer.setStyle({}, {cartoon:{color:'#ccc'}});
      (info?.chains||[]).forEach((ch,i) => viewer.setStyle({chain:ch}, {cartoon:{color:CHAIN_COL[i%CHAIN_COL.length]}}));
      viewer.render(); return {ok:true,desc:'Colored by chain'};
    case 'element':
      viewer.setStyle({}, {stick:{colorscheme:'Jmol',radius:0.15}});
      viewer.render(); return {ok:true,desc:'Colored by element (CPK)'};
    case 'ss': {
      const atoms: any[] = viewer.selectedAtoms({});
      const hR:number[]=[],sR:number[]=[],lR:number[]=[]; const seen=new Set<number>();
      for (const a of atoms) { if(seen.has(a.resi))continue;seen.add(a.resi);if(a.ss==='h')hR.push(a.resi);else if(a.ss==='s')sR.push(a.resi);else lR.push(a.resi); }
      viewer.setStyle({},{cartoon:{color:'#00CC00'}});
      if(hR.length)viewer.setStyle({resi:hR},{cartoon:{color:'#FF0000'}});
      if(sR.length)viewer.setStyle({resi:sR},{cartoon:{color:'#FFC800'}});
      viewer.render();
      return {ok:true,desc:`Colored by SS (🔴 helix ${hR.length} · 🟡 sheet ${sR.length} · 🟢 loop ${lR.length})`};
    }
    case 'bfactor': {
        const atoms: any[] = viewer.selectedAtoms({});
        let minB = Infinity, maxB = -Infinity;
        for (const a of atoms) {
          if (a.atom === 'CA') {
            if ((a.b || 0) < minB) minB = a.b || 0;
            if ((a.b || 0) > maxB) maxB = a.b || 0;
          }
        }
        if (minB === Infinity) return {ok: false, desc: 'No B-factor data'};
        const range = maxB - minB || 1;
        viewer.setStyle({}, {cartoon: {
          colorfunc: function(atom: any) {
            const b = atom.b || 0;
            const t = Math.max(0, Math.min(1, (b - minB) / range));
            let r: number, g: number, bl: number;
            if (t < 0.5) {
              const s = t * 2;
              r = Math.round(s * 255);
              g = Math.round(s * 255);
              bl = 255;
            } else {
              const s = (t - 0.5) * 2;
              r = 255;
              g = Math.round((1 - s) * 255);
              bl = Math.round((1 - s) * 255);
            }
            return (r << 16) | (g << 8) | bl;
          }
        }});
        viewer.render();
        return {ok: true, desc: `B-factor (${minB.toFixed(0)}–${maxB.toFixed(0)}, 🔵→🔴)`};
      }
    case 'spectrum':
      viewer.setStyle({},{cartoon:{color:'spectrum'}}); viewer.render(); return {ok:true,desc:'Rainbow spectrum'};
    case 'hydrophobicity': {
      const sc:Record<string,string>={ILE:'#ff0000',VAL:'#ee1100',LEU:'#dd2200',PHE:'#cc3300',MET:'#aa5500',ALA:'#996600',GLY:'#666666',THR:'#557788',SER:'#4488aa',TRP:'#3399bb',TYR:'#2299cc',PRO:'#1188dd',HIS:'#0077ee',ASP:'#0066ff',GLU:'#0055ff',ASN:'#0044ff',GLN:'#0033ff',LYS:'#0022ff',ARG:'#0011ff',CYS:'#bb4400'};
      viewer.setStyle({},{cartoon:{color:'#888888'}});
      for(const[r,c]of Object.entries(sc))viewer.setStyle({resn:r},{cartoon:{color:c}});
      viewer.render(); return {ok:true,desc:'Colored by hydrophobicity (red→blue)'};
    }
    case 'restype':
      viewer.setStyle({},{cartoon:{color:'#888888'}});
      viewer.setStyle({resn:[...HYDROPHOBIC]},{cartoon:{color:'#FF6B6B'}});
      viewer.setStyle({resn:[...POLAR]},{cartoon:{color:'#4ECDC4'}});
      viewer.setStyle({resn:[...POS]},{cartoon:{color:'#0074D9'}});
      viewer.setStyle({resn:[...NEG]},{cartoon:{color:'#FF4136'}});
      viewer.render(); return {ok:true,desc:'Colored by residue type'};
    case 'charge': {
        const posSet = new Set([...POS]);
        const negSet = new Set([...NEG]);
        let posC = 0, negC = 0;
        const atoms: any[] = viewer.selectedAtoms({});
        const seen = new Set<number>();
        for (const a of atoms) {
          if (!AA.has(a.resn) || seen.has(a.resi)) continue;
          seen.add(a.resi);
          if (posSet.has(a.resn)) posC++;
          else if (negSet.has(a.resn)) negC++;
        }
        viewer.setStyle({}, {cartoon: {
          colorfunc: function(atom: any) {
            if (posSet.has(atom.resn)) return 0x0074D9;
            if (negSet.has(atom.resn)) return 0xFF4136;
            return 0xeeeeee;
          }
        }});
        viewer.render();
        return {ok: true, desc: `Charge (🔵+ ${posC} · 🔴− ${negC})`};
      }
    case 'confidence':
      viewer.setStyle({},{cartoon:{colorscheme:{prop:'b',gradient:'linear',min:0,max:100,colors:['#FF7D45','#FFDB13','#65CBF3','#0053D6']}}});
      viewer.render(); return {ok:true,desc:'Colored by confidence/pLDDT'};
    default: return {ok:false,desc:`Unknown property "${prop}".`};
  }
}

// ═══════════════════════════════════════════
//  HANDLE DOMAIN COMMAND
// ═══════════════════════════════════════════
function handleDomainCommand(text: string, viewer: any): {ok:boolean;desc:string}|null {
  let d:any=null, idx=-1;
  const numM=text.match(/(?:domain|domaine)\s*(\d+)/i);
  if(numM){idx=parseInt(numM[1])-1;if(idx>=0&&idx<state.cachedDomains.length)d=state.cachedDomains[idx];}
  if(!d){
    let cleaned=text;
    for(const w of ['show','only','montre','affiche','seulement','uniquement','seul','isole','isolate','isoler','color','colorie','colorer','paint','hide','cache','cacher','masque','masquer','zoom','focus','centre','centrer','domain','domaine','the','le','la','les','du','de','en','in','red','blue','green','yellow','orange','purple','cyan','white','black','pink','magenta','rouge','bleu','vert','jaune','blanc','noir','rose','violet','all','tous','each','chaque','every'])
      cleaned=cleaned.replace(new RegExp(`\\b${w}\\b`,'gi'),' ');
    for(const cw of Object.keys(COLOR_WORDS))cleaned=cleaned.replace(new RegExp(`\\b${cw}\\b`,'gi'),' ');
    cleaned=cleaned.replace(/\s+/g,' ').trim().toLowerCase();
    if(cleaned.length>=2){
      let bestScore=0,bestIdx=-1;
      for(let i=0;i<state.cachedDomains.length;i++){
        const dn=state.cachedDomains[i].name.toLowerCase();
        const acc=(state.cachedDomains[i] as any).accession?.toLowerCase?.()||'';
        if(dn===cleaned||acc===cleaned){bestScore=100;bestIdx=i;break;}
        if(dn.includes(cleaned)){const s=80+cleaned.length;if(s>bestScore){bestScore=s;bestIdx=i;}}
        for(const w of cleaned.split(/\s+/).filter(w=>w.length>=3)){
          if(dn.includes(w)){const s=50+w.length*3;if(s>bestScore){bestScore=s;bestIdx=i;}}
          if(acc.includes(w)){const s=50+w.length*3;if(s>bestScore){bestScore=s;bestIdx=i;}}
        }
        for(const dw of dn.split(/[\s,()]+/).filter(w=>w.length>=3))
          if(cleaned.includes(dw)){const s=40+dw.length*2;if(s>bestScore){bestScore=s;bestIdx=i;}}
      }
      if(bestIdx>=0&&bestScore>=40){d=state.cachedDomains[bestIdx];idx=bestIdx;}
    }
  }
  if(!d){
    if(/\b(domain|domaine)\b/i.test(text)&&numM)
      return {ok:false,desc:`Domain ${numM[1]} not found. ${state.cachedDomains.length} available.\n\n${state.cachedDomains.map((dd,i)=>`  ${i+1}. ${dd.name} (${dd.from}–${dd.to})`).join('\n')}`};
    return null;
  }
  const resi:number[]=[];for(let i=d.from;i<=d.to;i++)resi.push(i);
  const hasOnly=/\b(only|seulement|uniquement|seul|isole|isolate|isoler)\b/i.test(text);
  const hasHide=/\b(hide|cache|cacher|masque)\b/i.test(text);
  const hasZoom=/\b(zoom|focus|centre)\b/i.test(text);
  const hasShow=/\b(show|montre|affiche|voir|display)\b/i.test(text);
  let targetColor:string|null=null;
  const hasColorAct=/\b(color|colorie|colorer|paint|peindre)\b/i.test(text);
  if(hasColorAct){for(const[cw,cv]of Object.entries(COLOR_WORDS))if(new RegExp(`\\b${cw}\\b`,'i').test(text)){targetColor=cv;break;}if(!targetColor)for(const[cw,cv]of Object.entries(COLORS))if(new RegExp(`\\b${cw}\\b`,'i').test(text)){targetColor=cv;break;}}
  if(hasOnly){viewer.setStyle({},{});viewer.setStyle({resi},{cartoon:{color:d.color,opacity:1},stick:{color:d.color,radius:0.12}});viewer.zoomTo({resi},800);viewer.render();if(state._setLegendFn)state._setLegendFn([{name:d.name,color:d.color,from:d.from,to:d.to,category:'Domain'}]);return{ok:true,desc:`👁️ Only: ${d.name}\n${d.from}–${d.to} (${d.to-d.from+1} aa)`};}
  if(hasHide){viewer.setStyle({resi},{cartoon:{color:'#ccc',opacity:0.15}});viewer.render();return{ok:true,desc:`🙈 Hidden: ${d.name}`};}
  if(hasZoom){viewer.zoomTo({resi},800);viewer.render();return{ok:true,desc:`🔍 Zoom: ${d.name} (${d.from}–${d.to})`};}
  if(hasColorAct&&targetColor){viewer.setStyle({resi},{cartoon:{color:targetColor,opacity:1}});viewer.render();if(state._setLegendFn)state._setLegendFn(state.cachedDomains.map((dd,i)=>({name:dd.name,color:i===idx?targetColor!:dd.color,from:dd.from,to:dd.to,category:'Domain'})));return{ok:true,desc:`🎨 ${d.name} → ${targetColor}`};}
  if(hasShow||/\b(domain|domaine)\b/i.test(text)){viewer.setStyle({},{cartoon:{color:'spectrum',opacity:0.3}});viewer.setStyle({resi},{cartoon:{color:'#FFD700',opacity:1},stick:{color:'#FFD700',radius:0.12}});viewer.zoomTo({resi},800);viewer.render();return{ok:true,desc:`✨ ${d.name}\n${d.from}–${d.to} (${d.to-d.from+1} aa)`};}
  return null;
}

// ═══════════════════════════════════════════
//  RESOLVE AND EXECUTE
// ═══════════════════════════════════════════


function resolveAndExecute(
  entities: ParsedEntities, viewer: any|null, info: MolInfo|null
): {ok:boolean;desc:string;loadPdb?:string;asyncAction?:any} {
  const E=entities, raw=E.rawText.trim(), text=raw.toLowerCase();
// ═══ EXPLICIT COLOR-BY COMMANDS (before NLU can misparse) ═══
if (viewer) {
    if (/color\s*(?:by\s*)?(?:charge|charg[ée])/i.test(text)) {
      const atoms: any[] = viewer.selectedAtoms({});
      const posSet = new Set([...POS]);
      const negSet = new Set([...NEG]);
      const posResi: number[] = [], negResi: number[] = [], neutralResi: number[] = [];
      const seen = new Set<number>();
      for (const a of atoms) {
        if (!AA.has(a.resn) || seen.has(a.resi)) continue;
        seen.add(a.resi);
        if (posSet.has(a.resn)) posResi.push(a.resi);
        else if (negSet.has(a.resn)) negResi.push(a.resi);
        else neutralResi.push(a.resi);
      }
      pushUndo(viewer);
      viewer.setStyle({}, {cartoon: {color: '#eeeeee'}});
      if (posResi.length) viewer.setStyle({resi: posResi}, {cartoon: {color: '#0074D9'}});
      if (negResi.length) viewer.setStyle({resi: negResi}, {cartoon: {color: '#FF4136'}});
      viewer.render();
      return {ok: true, desc: `⚡ Charge (🔵+ ${posResi.length} ARG,LYS,HIS · 🔴− ${negResi.length} ASP,GLU)`};
    }

    if (/color\s*(?:by\s*)?(?:bfactor|b[- ]?factor|temperature|plddt|flexib)/i.test(text)) {
      const atoms: any[] = viewer.selectedAtoms({});
      let minB = Infinity, maxB = -Infinity;
      for (const a of atoms) {
        if (a.atom === 'CA') {
          const b = a.b || 0;
          if (b < minB) minB = b;
          if (b > maxB) maxB = b;
        }
      }
      if (minB === Infinity) return {ok: false, desc: 'No B-factor data.'};
      const range = maxB - minB || 1;
      pushUndo(viewer);
      // Color each residue individually
      const seen = new Set<number>();
      viewer.setStyle({}, {cartoon: {color: '#888888'}});
      for (const a of atoms) {
        if (a.atom !== 'CA' || seen.has(a.resi)) continue;
        seen.add(a.resi);
        const t = Math.max(0, Math.min(1, ((a.b || 0) - minB) / range));
        let r: number, g: number, b: number;
        if (t < 0.5) {
          r = Math.round(t * 2 * 255);
          g = Math.round(t * 2 * 255);
          b = 255;
        } else {
          r = 255;
          g = Math.round((1 - (t - 0.5) * 2) * 255);
          b = Math.round((1 - (t - 0.5) * 2) * 255);
        }
        const hex = '#' + [r, g, b].map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('');
        viewer.setStyle({resi: a.resi}, {cartoon: {color: hex}});
      }
      viewer.render();
      return {ok: true, desc: `🌡 B-factor (${minB.toFixed(0)}–${maxB.toFixed(0)}, 🔵 low → 🔴 high)`};
    }

    if (/color\s*(?:by\s*)?(?:hydrophob|lipophil|apolaire)/i.test(text)) {
      const sc: Record<string, string> = {
        ILE: '#ff0000', VAL: '#ee1100', LEU: '#dd2200', PHE: '#cc3300',
        MET: '#aa5500', ALA: '#996600', GLY: '#666666', THR: '#557788',
        SER: '#4488aa', TRP: '#3399bb', TYR: '#2299cc', PRO: '#1188dd',
        HIS: '#0077ee', ASP: '#0066ff', GLU: '#0055ff', ASN: '#0044ff',
        GLN: '#0033ff', LYS: '#0022ff', ARG: '#0011ff', CYS: '#bb4400',
      };
      pushUndo(viewer);
      viewer.setStyle({}, {cartoon: {color: '#888888'}});
      for (const [resn, col] of Object.entries(sc)) {
        viewer.setStyle({resn}, {cartoon: {color: col}});
      }
      viewer.render();
      return {ok: true, desc: '💧 Hydrophobicity (🔴 hydrophobic → 🔵 hydrophilic)'};
    }

    if (/color\s*(?:by\s*)?(?:secondary|ss\b|structure\s*secondaire)/i.test(text)) {
      const atoms: any[] = viewer.selectedAtoms({});
      const hR: number[] = [], sR: number[] = [], lR: number[] = [];
      const seen = new Set<number>();
      for (const a of atoms) {
        if (seen.has(a.resi)) continue;
        seen.add(a.resi);
        if (a.ss === 'h') hR.push(a.resi);
        else if (a.ss === 's') sR.push(a.resi);
        else lR.push(a.resi);
      }
      pushUndo(viewer);
      viewer.setStyle({}, {cartoon: {color: '#00CC00'}});
      if (hR.length) viewer.setStyle({resi: hR}, {cartoon: {color: '#FF0000'}});
      if (sR.length) viewer.setStyle({resi: sR}, {cartoon: {color: '#FFC800'}});
      viewer.render();
      return {ok: true, desc: `🧬 SS (🔴 helix ${hR.length} · 🟡 sheet ${sR.length} · 🟢 loop ${lR.length})`};
    }
  }
  // ═══ END EXPLICIT COLOR-BY ═══
// ═══ RÉSIDU DANS DOMAINE — PRIORITÉ MAXIMALE ═══
if (state.cachedDomains.length > 0 && viewer && info) {
    // "montre le résidu 45 du domaine 2" / "show residue 125 in domain PAZ"
    const resiInDomM = text.match(
      /(?:montre|show|affiche|voir|display|where|ou|locate|situe|trouve|find)?\s*(?:le\s+|la\s+|les?\s+)?(?:residu|residue|resi|position|acide\s*amine|aa)\s+(\d+)\s+(?:du|dans|in|of|de|dans\s+le|from)\s+(?:domain|domaine)\s*(\S+)/i
    );
    if (resiInDomM) {
      const resiNum = parseInt(resiInDomM[1]);
      const domRef = resiInDomM[2];
      let domain: any = null;
      const domIdx = parseInt(domRef) - 1;
      if (!isNaN(domIdx) && domIdx >= 0 && domIdx < state.cachedDomains.length) {
        domain = state.cachedDomains[domIdx];
      } else {
        domain = state.cachedDomains.find(d => d.name.toLowerCase().includes(domRef.toLowerCase()));
      }
      pushUndo(viewer);
      return showResidueInDomainContext(viewer, resiNum, info, E.chains[0], E.colors[0], domain);
    }

    // "résidu 45 domaine 2" (sans préposition)
    const resiDomShort = text.match(
      /(?:residu|residue|resi)\s+(\d+)\s+(?:domain|domaine)\s*(\S+)/i
    );
    if (resiDomShort) {
      const resiNum = parseInt(resiDomShort[1]);
      const domRef = resiDomShort[2];
      let domain: any = null;
      const domIdx = parseInt(domRef) - 1;
      if (!isNaN(domIdx) && domIdx >= 0 && domIdx < state.cachedDomains.length) {
        domain = state.cachedDomains[domIdx];
      } else {
        domain = state.cachedDomains.find(d => d.name.toLowerCase().includes(domRef.toLowerCase()));
      }
      pushUndo(viewer);
      return showResidueInDomainContext(viewer, resiNum, info, E.chains[0], E.colors[0], domain);
    }

    // "montre résidu 125" / "show residue 45" (sans domaine spécifié)
    const resiOnlyM = text.match(
      /(?:montre|show|affiche|voir|display|where\s*is|ou\s*est|locate|localise|situe|trouve|find)\s*(?:le\s+|la\s+|les?\s+)?(?:residu|residue|resi|position|acide\s*amine|aa)\s+(\d+)/i
    );
    if (resiOnlyM && !text.match(/(?:domain|domaine)\s*\d+/i)) {
      pushUndo(viewer);
      return showResidueInDomainContext(viewer, parseInt(resiOnlyM[1]), info, E.chains[0], E.colors[0]);
    }

    // "where is 300" / "où est le 45"
    const whereM = text.match(/(?:where\s*is|ou\s*est)\s*(?:le\s+|la\s+)?(\d+)/i);
    if (whereM) {
      pushUndo(viewer);
      return showResidueInDomainContext(viewer, parseInt(whereM[1]), info, E.chains[0]);
    }
  }
  // ═══ FIN RÉSIDU DANS DOMAINE ═══
  // ═══ UNDO / REDO ═══
  if(/\b(undo|annuler|defaire)\b/i.test(text)){
    if(!viewer)return{ok:false,desc:'No viewer.'};return doUndo(viewer);
  }
  if(/\b(redo|refaire)\b/i.test(text)){
    if(!viewer)return{ok:false,desc:'No viewer.'};return doRedo(viewer);
  }

  // ═══ ANALYSIS COMMANDS ═══
  if(/\b(composition|amino.acid|acides?\s*amines?)\b/i.test(text)&&!/color/i.test(text))
    return analyzeComposition(viewer,info);
  if(/\b(molecular\s*weight|masse\s*moleculaire|poids\s*moleculaire|mw\b)/i.test(text))
    return analyzeMW(viewer,info);
  if(/\b(fasta|sequence\s*fasta|show\s*sequence|affiche\s*sequence)\b/i.test(text))
    return generateFASTA(viewer,info);
  if(/\b(disulfide|disulfure|pont\s*s|ss\s*bond|cystine)/i.test(text)&&!/color/i.test(text))
    return detectDisulfides(viewer);
  if(/\b(contacts?|interaction)\b/i.test(text)&&/\b(ligand|drug|molecule)\b/i.test(text))
    return analyzeContacts(viewer,info);

  // Distance: "distance 14, 29" or "distance entre 14 et 29"
  const distM=text.match(/distance\s+(\d+)\s*[,\s]+(\d+)/i)||text.match(/distance\s+(?:entre|between)\s+(\d+)\s+(?:et|and)\s+(\d+)/i);
  if(distM){
    if(!viewer)return{ok:false,desc:'No viewer.'};
    pushUndo(viewer);
    return measureDistance(viewer,parseInt(distM[1]),parseInt(distM[2]),E.chains[0]);
  }

  // ═══ SHOW RESIDUE IN DOMAIN CONTEXT ═══
  if(state.cachedDomains.length>0&&viewer){
    // "show residue 125" / "montre résidu 45" / "where is residue 300"
    const resiM=text.match(/(?:show|montre|affiche|voir|display|where\s*is|ou\s*est|locate|localise|situe|trouve|find)\s*(?:le\s*|la\s*|les?\s*)?(?:residu|residue|resi|position|acide\s*amine|aa)\s*(\d+)/i);
    if(resiM){
      pushUndo(viewer);
      return showResidueInDomainContext(viewer,parseInt(resiM[1]),info,E.chains[0],E.colors[0]);
    }
    // "residue 125 in domain X" / "résidu 45 du domaine PAZ"
    const resiDomM=text.match(/(?:residu|residue|resi)\s*(\d+)\s*(?:in|du|dans|of|de)\s*(?:domain|domaine)\s*(\S+)/i);
    if(resiDomM){
      pushUndo(viewer);
      return showResidueInDomainContext(viewer,parseInt(resiDomM[1]),info,E.chains[0],E.colors[0]);
    }
    // Single number with domains loaded + show/highlight intent
    if(E.numbers.length===1&&!E.colors.length&&!E.representations.length&&!E.properties.length&&E.targets.length===0
      &&(E.actions.length===0||E.actions.includes('show')||E.actions.includes('select'))){
      const rn=E.numbers[0];
      if(info&&rn>=1&&rn<=Math.max(...info.sequence.map(s=>s.resi),9999)){
        // Only if the raw text looks like a residue query (just number or "show X")
        if(/^\s*\d+\s*$/.test(raw)||/(?:show|montre|affiche|voir)\s+\d+/i.test(raw)){
          pushUndo(viewer);
          return showResidueInDomainContext(viewer,rn,info,E.chains[0]);
        }
      }
    }
    // "show residue 125" via parsed target
    if(E.targets.some(t=>t.label.startsWith('residue '))&&E.targets.length===1&&!E.representations.length&&!E.properties.length
      &&(E.actions.length===0||E.actions.includes('show')||E.actions.includes('select')||E.actions.includes('zoom'))){
      const rT=E.targets.find(t=>t.label.startsWith('residue '));
      if(rT&&rT.sel?.resi){
        const rn=typeof rT.sel.resi==='number'?rT.sel.resi:Array.isArray(rT.sel.resi)?rT.sel.resi[0]:null;
        if(rn){pushUndo(viewer);return showResidueInDomainContext(viewer,rn,info,E.chains[0],E.colors[0]);}
      }
    }
  }

  // ═══ DOMAIN COMMANDS (HIGHEST PRIORITY) ═══
  if(state.cachedDomains.length>0&&viewer&&/domain|domaine/i.test(text)){
    const onlyM=text.match(/(?:only|seulement|uniquement|seul|isole|isolate|isoler)\s*(?:domain|domaine)\s*(\d+)/i)||text.match(/(?:domain|domaine)\s*(\d+)\s*(?:only|seulement|uniquement|seul)/i)||text.match(/(?:show|montre|affiche)\s+only\s+(?:domain|domaine)\s*(\d+)/i);
    const colorM=text.match(/(?:color|colorie|colorer|paint|peindre)\s+(?:domain|domaine)\s*(\d+)\s+(\w+)/i);
    const colorAllM=/(?:color|colorie)\s+(?:each|chaque|all|tous|every|chacun)\s+(?:domain|domaine)/i.test(text)||/(?:color|colorie)\s+(?:domain|domaine)s?\s+(?:each|chaque|all|tous)/i.test(text);
    const hideM=text.match(/(?:hide|cache|cacher|masque|masquer)\s+(?:domain|domaine)\s*(\d+)/i);
    const zoomM=text.match(/(?:zoom|focus|centre|centrer)\s+(?:on\s+|sur\s+)?(?:domain|domaine)\s*(\d+)/i);
    const numM=text.match(/(?:domain|domaine)\s*(\d+)/i);
    const hasOnly=/\b(?:only|seulement|uniquement|seul|isole|isolate|isoler)\b/i.test(text);
    const isShowAll=/\b(?:show|montre|affiche)\s+(?:domains|domaines)\b/i.test(text);

    if(onlyM||(numM&&hasOnly&&!isShowAll)){
      const idx=parseInt((onlyM||numM)![1])-1;
      if(idx>=0&&idx<state.cachedDomains.length){const d=state.cachedDomains[idx];const resi:number[]=[];for(let i=d.from;i<=d.to;i++)resi.push(i);pushUndo(viewer);viewer.setStyle({},{});viewer.setStyle({resi},{cartoon:{color:d.color,opacity:1},stick:{color:d.color,radius:0.12}});viewer.zoomTo({resi},800);viewer.render();if(state._setLegendFn)state._setLegendFn([{name:d.name,color:d.color,from:d.from,to:d.to,category:'Domain'}]);return{ok:true,desc:`👁️ Only: ${d.name}\n${d.from}–${d.to} (${d.to-d.from+1} aa)`};}
      return{ok:false,desc:`Domain ${(onlyM||numM)![1]} not found. ${state.cachedDomains.length} available.`};
    }
    if(colorM&&!colorAllM){
      const idx=parseInt(colorM[1])-1;const col=COLOR_WORDS[colorM[2].toLowerCase()]||COLORS[colorM[2].toLowerCase()]||colorM[2];
      if(idx>=0&&idx<state.cachedDomains.length){const d=state.cachedDomains[idx];const resi:number[]=[];for(let i=d.from;i<=d.to;i++)resi.push(i);pushUndo(viewer);viewer.setStyle({resi},{cartoon:{color:col,opacity:1}});viewer.render();if(state._setLegendFn)state._setLegendFn(state.cachedDomains.map((dd,i)=>({name:dd.name,color:i===idx?col:dd.color,from:dd.from,to:dd.to,category:'Domain'})));return{ok:true,desc:`🎨 Domain ${idx+1} (${d.name}) → ${col}`};}
    }
    if(colorAllM){
      const COLS=['#FF6B6B','#4ECDC4','#45B7D1','#96CEB4','#FFEAA7','#DDA0DD','#98D8C8','#F7DC6F','#BB8FCE','#85C1E9'];
      pushUndo(viewer);viewer.setStyle({},{cartoon:{color:'#ccc',opacity:0.35}});const leg:any[]=[];
      state.cachedDomains.forEach((d,i)=>{const c=COLS[i%COLS.length];const resi:number[]=[];for(let j=d.from;j<=d.to;j++)resi.push(j);viewer.setStyle({resi},{cartoon:{color:c,opacity:1}});leg.push({name:d.name,color:c,from:d.from,to:d.to,category:'Domain'});});
      viewer.render();if(state._setLegendFn)state._setLegendFn(leg);return{ok:true,desc:`🎨 ${state.cachedDomains.length} domains auto-colored`};
    }
    if(hideM){const idx=parseInt(hideM[1])-1;if(idx>=0&&idx<state.cachedDomains.length){const d=state.cachedDomains[idx];const resi:number[]=[];for(let i=d.from;i<=d.to;i++)resi.push(i);pushUndo(viewer);viewer.setStyle({resi},{cartoon:{color:'#ccc',opacity:0.15}});viewer.render();return{ok:true,desc:`🙈 Hidden: ${d.name}`};}}
    if(zoomM){const idx=parseInt(zoomM[1])-1;if(idx>=0&&idx<state.cachedDomains.length){const d=state.cachedDomains[idx];const resi:number[]=[];for(let i=d.from;i<=d.to;i++)resi.push(i);viewer.zoomTo({resi},800);viewer.render();return{ok:true,desc:`🔍 Zoom: ${d.name} (${d.from}–${d.to})`};}}
    const multi=[...text.matchAll(/(?:domain|domaine)\s*(\d+)\s+(\w+)/gi)];
    if(multi.length>=2){pushUndo(viewer);viewer.setStyle({},{cartoon:{color:'#ccc',opacity:0.35}});const leg:any[]=[];for(const m of multi){const idx=parseInt(m[1])-1;const col=COLOR_WORDS[m[2].toLowerCase()]||COLORS[m[2].toLowerCase()]||m[2];if(idx>=0&&idx<state.cachedDomains.length){const d=state.cachedDomains[idx];const resi:number[]=[];for(let i=d.from;i<=d.to;i++)resi.push(i);viewer.setStyle({resi},{cartoon:{color:col,opacity:1}});leg.push({name:d.name,color:col,from:d.from,to:d.to,category:'Domain'});}}viewer.render();if(state._setLegendFn)state._setLegendFn(leg);return{ok:true,desc:`🎨 ${multi.length} domains colored:\n${leg.map(l=>`  ● ${l.name} → ${l.color}`).join('\n')}`};}
    if(numM&&!isShowAll&&!hasOnly&&!colorM&&!hideM&&!zoomM){const idx=parseInt(numM[1])-1;if(idx>=0&&idx<state.cachedDomains.length){const d=state.cachedDomains[idx];const resi:number[]=[];for(let i=d.from;i<=d.to;i++)resi.push(i);viewer.setStyle({},{cartoon:{color:'spectrum',opacity:0.3}});viewer.setStyle({resi},{cartoon:{color:'#FFD700',opacity:1},stick:{color:'#FFD700',radius:0.12}});viewer.zoomTo({resi},800);viewer.render();return{ok:true,desc:`✨ Domain ${idx+1}: ${d.name}\n${d.from}–${d.to} (${d.to-d.from+1} aa)`};}}
  }

  // ═══ STANDARD ACTIONS ═══
  if(E.actions.includes('help'))return{ok:true,desc:enhancedHelp()};
  if(E.actions.includes('reset')){
    if(!viewer)return{ok:false,desc:'No viewer.'};pushUndo(viewer);
    viewer.setStyle({},{cartoon:{color:'spectrum'}});viewer.removeAllLabels();viewer.removeAllShapes();clearSurf(viewer);viewer.zoomTo();viewer.render();
    return{ok:true,desc:'Reset to default.'};
  }
  if(E.actions.includes('screenshot')){
    if(!viewer)return{ok:false,desc:'No viewer.'};const uri=viewer.pngURI();const a=document.createElement('a');a.download='molchat.png';a.href=uri;a.click();return{ok:true,desc:'Screenshot saved!'};
  }
  if(E.actions.includes('load')&&E.pdbId)return{ok:true,desc:`Loading ${E.pdbId}...`,loadPdb:E.pdbId};
  if(E.actions.includes('search')){
    const query=E.unknownWords.join(' ')||E.rawText.replace(/^(?:search|find|cherche|trouve)\s*/i,'').trim();
    return{ok:true,desc:`🔍 Searching "${query}"...`,asyncAction:async(addMsg:Function)=>{
      const results=await searchRCSB(query);if(!results.length){addMsg('err',`No results for "${query}".`);return;}
      addMsg('bot',`Found ${results.length} results:\n${results.map(r=>`  📦 ${r.pdbId} — ${r.title.slice(0,60)}`).join('\n')}\n\nType "load XXXX" to load one.`);
    }};
  }
  if(E.actions.includes('info')){if(!info)return{ok:false,desc:'No molecule loaded.'};return{ok:true,desc:infoText(info)};}
  if(E.actions.includes('stop')){if(viewer)viewer.spin(false);return{ok:true,desc:'Stopped.'};}
  if(E.actions.includes('spin')){if(!viewer)return{ok:false,desc:'No viewer.'};const ax=/\bx\b/i.test(text)?'x':/\bz\b/i.test(text)?'z':'y';viewer.spin(ax);return{ok:true,desc:`Spinning ${ax}`};}

  // ═══ DOMAINS FETCH ═══
  if(E.actions.includes('domains')){
    const rawLow = E.rawText.toLowerCase();
    const wantInterPro = /interpro/i.test(rawLow);
    const wantUniprot = /uniprot/i.test(rawLow);
    // Default: UniProt (faster, more reliable)
    const source = wantInterPro ? 'interpro' : wantUniprot ? 'uniprot' : 'auto';

    return{ok:true,desc:`🔍 Fetching domains (${source})...`,asyncAction:async(addMsg:Function,vr?:any,sm?:any,sl?:any,setL?:(i:any[])=>void)=>{
      let acc=state.currentUniprot;
      if(!acc&&info){acc=await pdbToUniprot(info.pdbId);if(acc)state.currentUniprot=acc;}
      if(!acc){addMsg('err','No UniProt accession found.');return;}

      addMsg('info',`📡 Fetching domains for ${acc}...`);
      let domains: any[] = [];

      if (source === 'uniprot' || source === 'auto') {
        try {
          const uf = await fetchUniProtFeatures(acc);
          if (uf.length) {
            domains = uf;
            addMsg('info', `✅ Found ${uf.length} UniProt features`);
          }
        } catch {}
      }

      if (source === 'interpro' || (source === 'auto' && domains.length === 0)) {
        try {
          addMsg('info', `⏳ Trying InterPro (8s timeout)...`);
          const ip = await Promise.race([
            fetchInterProDomains(acc),
            new Promise<any[]>(r => setTimeout(() => r([]), 8000))
          ]);
          if (ip.length) {
            if (source === 'interpro') {
              domains = ip; // Force InterPro
            } else if (ip.length > domains.length) {
              domains = ip; // Auto: use InterPro if more results
            }
            addMsg('info', `✅ Found ${ip.length} InterPro domains`);
          } else {
            addMsg('info', `⚠️ InterPro timeout/empty`);
          }
        } catch {
          addMsg('info', `⚠️ InterPro failed`);
        }
      }

      state.cachedDomains = domains;
      if (!domains.length) {
        addMsg('bot', `No domains found for ${acc}.\n💡 Try:\n  "show domains interpro"\n  "show domains uniprot"`);
        return;
      }

      if (viewer) {
        const desc = applyDomainColors(viewer, domains, info, setL);
        const sourceLabel = domains[0]?.source || 'mixed';
        addMsg('bot', desc + `\n\n📦 Source: ${sourceLabel}\n💡 Switch: "show domains interpro" or "show domains uniprot"`);
      } else {
        addMsg('bot', `📦 ${domains.length} domains:\n${domains.map(d => `  ● ${d.name} (${d.from}–${d.to})`).join('\n')}`);
      }
    }};
  }
  // ═══ REDIRECT: "annotations interpro" → domains interpro ═══
  if (E.actions.includes('annotations') && /interpro/i.test(E.rawText)) {
    E.actions = E.actions.map(a => a === 'annotations' ? 'domains' : a);
    // Fall through to domains handler below
  }
  if(E.actions.includes('annotations')){
    return{ok:true,desc:'🔍 Fetching annotations...',asyncAction:async(addMsg:Function,vr?:any,sm?:any,sl?:any,setL?:(i:any[])=>void)=>{
      let acc=state.currentUniprot;if(!acc&&info){acc=await pdbToUniprot(info.pdbId);if(acc)state.currentUniprot=acc;}
      if(!acc){addMsg('err','No UniProt accession found.');return;}
      const features=await fetchUniProtFeatures(acc);state.cachedFeatures=features;
      if(!features.length){addMsg('bot','No annotations found.');return;}
      const groups=new Map<string,any[]>();for(const f of features){if(!groups.has(f.category))groups.set(f.category,[]);groups.get(f.category)!.push(f);}
      const lines=[`📋 UniProt annotations for ${acc} (${features.length}):\n`];for(const[cat,items]of groups){lines.push(`  📁 ${cat} (${items.length})`);for(const it of items.slice(0,5))lines.push(`    • ${it.name} (${it.from}–${it.to})`);if(items.length>5)lines.push(`    ... +${items.length-5} more`);}
      if(viewer&&features.length){const desc=applyDomainColors(viewer,features,info,setL);addMsg('bot',lines.join('\n')+'\n\n'+desc);}else addMsg('bot',lines.join('\n'));
    }};
  }

  // ═══ DOMAIN NAME SEARCH ═══
  if(state.cachedDomains.length>0&&viewer){
    const domainNameMatch=state.cachedDomains.find(d=>{
      const dn=d.name.toLowerCase();
      return text.split(/\s+/).some(w=>w.length>=3&&dn.includes(w)&&!NOISE.has(w)&&!ACTION_WORDS[w]&&!COLOR_WORDS[w]);
    });
    if(domainNameMatch&&(E.actions.includes('show')||E.actions.includes('color')||E.actions.includes('zoom')||E.actions.includes('isolate'))){
      const d=domainNameMatch;const resi:number[]=[];for(let i=d.from;i<=d.to;i++)resi.push(i);
      const col=E.colors.length>0?(COLOR_WORDS[E.colors[0]]||E.colors[0]):d.color;
      pushUndo(viewer);
      if(E.actions.includes('isolate')||E.hasOnly){viewer.setStyle({},{});viewer.setStyle({resi},{cartoon:{color:col,opacity:1},stick:{color:col,radius:0.12}});viewer.zoomTo({resi},800);}
      else if(E.actions.includes('color'))viewer.setStyle({resi},{cartoon:{color:col,opacity:1}});
      else{viewer.setStyle({},{cartoon:{color:'spectrum',opacity:0.3}});viewer.setStyle({resi},{cartoon:{color:'#FFD700',opacity:1},stick:{color:'#FFD700',radius:0.12}});viewer.zoomTo({resi},800);}
      viewer.render();return{ok:true,desc:`${E.actions.includes('color')?'🎨':'✨'} ${d.name} (${d.from}–${d.to}) → ${col}`};
    }
  }

  // ═══ DISORDER ═══
  if(/disorder|desordre|idr|intrinsic/i.test(text)){
    if(!viewer)return{ok:false,desc:'No viewer.'};
    const atoms:any[]=viewer.selectedAtoms({});const low:number[]=[],seen=new Set<number>();
    for(const a of atoms){if(!AA.has(a.resn)||seen.has(a.resi))continue;seen.add(a.resi);if(a.b<50)low.push(a.resi);}
    viewer.setStyle({},{cartoon:{color:'#4361ee',opacity:0.9}});if(low.length)viewer.setStyle({resi:low},{cartoon:{color:'#FF8C42',opacity:1}});viewer.render();
    const pct=seen.size>0?Math.round(100*low.length/seen.size):0;
    const regions:{start:number;end:number}[]=[];const sorted=low.sort((a,b)=>a-b);let rS=sorted[0];
    for(let i=1;i<=sorted.length;i++){if(i===sorted.length||sorted[i]-sorted[i-1]>1){if(rS!==undefined){const len=(sorted[i-1]||rS)-rS+1;if(len>=5)regions.push({start:rS,end:sorted[i-1]});}rS=sorted[i];}}
    return{ok:true,desc:`🔮 Disorder\n${pct}% disordered (${low.length}/${seen.size})\n${regions.length} IDR region(s):\n${regions.map(r=>`  • ${r.start}–${r.end} (${r.end-r.start+1} aa)`).join('\n')||'  None ≥ 5 residues'}`};
  }

  if(!viewer)return{ok:false,desc:'Load a molecule first!'};

  // ═══ TARGET RESOLUTION ═══
  const bestTarget=E.targets.length>0?E.targets.sort((a,b)=>b.priority-a.priority)[0]:null;
  const sel=bestTarget?.sel||state.lastSel||{};const label=bestTarget?.label||'everything';

  if(bestTarget?.label==='binding site'||bestTarget?.label==='active site'){
    if(!info?.hasLigand&&!state.cachedFeatures.length)return{ok:false,desc:'No ligand or annotations found.'};
    if(info?.hasLigand){const lig={hetflag:true,not:{resn:[...WAT,...IONS]}};pushUndo(viewer);viewer.setStyle({},{cartoon:{color:'spectrum',opacity:0.3}});viewer.setStyle(lig,{stick:{colorscheme:'Jmol',radius:0.2},sphere:{colorscheme:'Jmol',scale:0.3}});viewer.setStyle({within:{distance:5,sel:lig},not:lig},{stick:{colorscheme:'Jmol',radius:0.12},cartoon:{color:'#95E1D3',opacity:1}});viewer.zoomTo(lig,800);viewer.render();return{ok:true,desc:`Showing ${bestTarget.label} (5Å around ligand)`};}
  }

  // ═══ ACTION DISPATCH ═══
  const primaryAction=E.actions[0]||null;

  if(E.properties.length>0&&(E.hasBy||primaryAction==='color'||(!primaryAction&&!E.colors.length))){
    pushUndo(viewer);return executeColorByProperty(viewer,E.properties[0],sel,label,info);
  }
  if(E.colors.length>0&&primaryAction!=='show'){
    pushUndo(viewer);const color=E.colors[0];viewer.setStyle(sel,{cartoon:{color},stick:{color}});viewer.render();state.lastSel=sel;state.lastColor=color;return{ok:true,desc:`Colored ${label} → ${color}`};
  }
  if(E.representations.length>0){
    pushUndo(viewer);const rep=E.representations[0];
    if(rep==='allAtoms'){viewer.setStyle(sel,{stick:{colorscheme:'Jmol',radius:0.12},sphere:{colorscheme:'Jmol',scale:0.15}});viewer.render();return{ok:true,desc:`All atoms on ${label}`};}
    viewer.setStyle(sel,mkStyle(rep,E.colors[0]||null));viewer.render();state.lastSel=sel;return{ok:true,desc:`${label} as ${rep}${E.colors[0]?' in '+E.colors[0]:''}`};
  }
  if(primaryAction==='color'){pushUndo(viewer);viewer.setStyle(sel,{cartoon:{color:'spectrum'}});viewer.render();return{ok:true,desc:`Colored ${label} (spectrum)`};}
  if(primaryAction==='show'){
    pushUndo(viewer);
    if(E.hasOnly){viewer.setStyle({},{});viewer.setStyle(sel,{cartoon:{color:'spectrum'}});viewer.zoomTo(sel,800);viewer.render();state.lastSel=sel;return{ok:true,desc:`Isolated ${label}`};}
    viewer.setStyle(sel,{cartoon:{color:'spectrum'}});viewer.render();state.lastSel=sel;return{ok:true,desc:`Showing ${label}`};
  }
  if(primaryAction==='hide'){
    if(E.targets.some(t=>t.label.includes('label'))){viewer.removeAllLabels();viewer.render();return{ok:true,desc:'Labels removed'};}
    // "hide surface" / "supprime surface"
    if(E.representations.includes('surface') || /surface/i.test(text)){
      clearSurf(viewer); viewer.render();
      return {ok:true, desc:'Surface removed'};
    }
    pushUndo(viewer);viewer.setStyle(sel,{});viewer.render();return{ok:true,desc:`Hidden ${label}`};
  }
  if(primaryAction==='zoom'){
    if(E.zoomDir==='in'){viewer.zoom(1.5,500);return{ok:true,desc:'Zoomed in'};}
    if(E.zoomDir==='out'){viewer.zoom(0.67,500);return{ok:true,desc:'Zoomed out'};}
    viewer.zoomTo(sel,800);viewer.render();state.lastSel=sel;return{ok:true,desc:`Zoomed to ${label}`};
  }
  if(primaryAction==='select'){
    pushUndo(viewer);viewer.setStyle({},{cartoon:{color:'spectrum',opacity:0.4}});viewer.setStyle(sel,{cartoon:{color:'#FFD700',opacity:1},stick:{color:'#FFD700',radius:0.15}});viewer.zoomTo(sel,800);viewer.render();state.lastSel=sel;return{ok:true,desc:`Highlighted ${label}`};
  }
  if(primaryAction==='isolate'){
    pushUndo(viewer);viewer.setStyle({},{});viewer.setStyle(sel,{cartoon:{color:'spectrum'}});viewer.zoomTo(sel,800);viewer.render();state.lastSel=sel;return{ok:true,desc:`Isolated ${label}`};
  }
  if(primaryAction==='label'){
    if(E.hasNegation){viewer.removeAllLabels();viewer.render();return{ok:true,desc:'Labels removed'};}
    viewer.removeAllLabels();const atoms=viewer.selectedAtoms(sel);const done=new Set<string>();
    for(const a of atoms){const k=`${a.chain}_${a.resi}`;if(done.has(k))continue;if(a.atom!=='CA'&&a.atom!=='P')continue;done.add(k);viewer.addLabel(`${a.resn}${a.resi}`,{position:{x:a.x,y:a.y,z:a.z},backgroundColor:'#000000cc',fontColor:'#fff',fontSize:10,padding:2});}
    viewer.render();return{ok:true,desc:`Labeled ${label}`};
  }
  if (/\b(supprime|enleve|retire|remove|delete|clear)\b.*\bsurface\b/i.test(text) ||
      /\bsurface\b.*\b(supprime|enleve|retire|remove|delete|clear)\b/i.test(text) ||
      /\b(pas|no|sans|without)\b.*\bsurface\b/i.test(text)) {
    clearSurf(viewer); viewer.render();
    return {ok:true, desc:'Surface removed'};
  }
  if(primaryAction==='surface'){
    if(E.hasNegation){clearSurf(viewer);viewer.render();return{ok:true,desc:'Surface removed'};}
    const op=/transparent/i.test(text)?0.5:0.8;const col=E.colors[0]||null;const st:any={opacity:op,colorscheme:'whiteCarbon'};if(col)st.color=col;
    try{
        const $3=(window as any).$3Dmol;
        const sfPromise=viewer.addSurface($3.SurfaceType.MS,st,sel,sel);
        if(sfPromise&&sfPromise.then){
          sfPromise.then((sf:any)=>{state.surfaces.push(sf);});
        } else {
          state.surfaces.push(sfPromise);
        }
      }catch{}
    viewer.render();return{ok:true,desc:`Surface on ${label} (opacity ${op})`};
  }

  // No action but has target
  if(bestTarget&&!primaryAction){
    pushUndo(viewer);viewer.setStyle({},{cartoon:{color:'spectrum',opacity:0.4}});viewer.setStyle(sel,{cartoon:{color:'#FFD700',opacity:1},stick:{color:'#FFD700',radius:0.15}});viewer.zoomTo(sel,800);viewer.render();state.lastSel=sel;return{ok:true,desc:`Highlighted ${label}`};
  }
  // Just a color word
  if(E.colors.length>0&&!primaryAction&&!bestTarget){
    pushUndo(viewer);const color=E.colors[0];viewer.setStyle(state.lastSel||{},{cartoon:{color},stick:{color}});viewer.render();state.lastColor=color;return{ok:true,desc:`Colored → ${color}`};
  }

  // Suggestions
  const suggestions:string[]=[];
  if(E.unknownWords.length){for(const uw of E.unknownWords.slice(0,3)){
    const cs=fuzzyLookup(uw,COLOR_WORDS,3);if(cs)suggestions.push(`"${uw}" → "${cs.match}"?`);
    const ts=fuzzyLookup(uw,Object.fromEntries(Object.entries(getTargetWords()).map(([k,v])=>[k,v.label])),3);if(ts)suggestions.push(`"${uw}" → "${ts.match}"?`);
  }}
  return{ok:false,desc:`I didn't understand "${raw}".\n${suggestions.length?'Did you mean:\n'+suggestions.map(s=>'  → '+s).join('\n')+'\n':''}\nType "help" for commands.`};
}
// ═══════════════════════════════════════════
//  MULTI-INTENT SPLITTING
// ═══════════════════════════════════════════
function splitMultiIntent(text: string): string[] {
  // Split on ; or "then"/"puis"/"ensuite"/"and then"/"et puis"
  // But NOT "ball and stick" or "show and hide"
  const safePhrases = ['ball and stick','boule et baton','and domain','et domaine'];
  let safe = text;
  const placeholders: Record<string,string> = {};
  for (const sp of safePhrases) {
    if (safe.toLowerCase().includes(sp)) {
      const ph = `__PH${Object.keys(placeholders).length}__`;
      placeholders[ph] = sp;
      safe = safe.replace(new RegExp(sp.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi'), ph);
    }
  }
  const parts = safe.split(/\s*;\s*|\s+(?:then|puis|ensuite|et puis|and then)\s+/i);
  // Restore placeholders
  return parts.map(p => {
    let r = p.trim();
    for (const [ph, orig] of Object.entries(placeholders)) r = r.replace(ph, orig);
    return r;
  }).filter(p => p.length > 0);
}

// ═══════════════════════════════════════════
//  MAIN EXEC (with multi-intent)
// ═══════════════════════════════════════════
export function exec(
  input: string, viewer: any|null, info: MolInfo|null,
  setLegend?: (items: any[]) => void
): {ok:boolean;desc:string;loadPdb?:string;asyncAction?:any} {
  if (setLegend) state._setLegendFn = setLegend;
  const raw = input.trim();
  if (!raw) return {ok:false,desc:'Type something!'};

  const tLow = raw.toLowerCase();

  // ═══ MULTI-INTENT ═══
  const parts = splitMultiIntent(raw);
  if (parts.length > 1) {
    const results: string[] = [];
    let lastResult: any = {ok:true,desc:''};
    for (const part of parts) {
      const r = execSingle(part, viewer, info, setLegend);
      if (r.loadPdb) return r; // loading interrupts
      if (r.asyncAction) return r; // async interrupts
      results.push(r.desc);
      lastResult = r;
    }
    return {ok:lastResult.ok, desc:results.join('\n\n')};
  }

  return execSingle(raw, viewer, info, setLegend);
}

function execSingle(
  raw: string, viewer: any|null, info: MolInfo|null,
  setLegend?: (items: any[]) => void
): {ok:boolean;desc:string;loadPdb?:string;asyncAction?:any} {
  if (setLegend) state._setLegendFn = setLegend;
  const tLow = raw.toLowerCase();

  // ═══ INTERCEPT DOMAIN COMMANDS ═══
  if (state.cachedDomains.length > 0 && viewer) {
    const hasDomainRef = /\b(domain|domaine)\s*\d+/i.test(tLow) ||
      state.cachedDomains.some(d => {
        const words = d.name.toLowerCase().split(/[\s,()]+/).filter(w => w.length >= 3);
        return words.some(w => tLow.includes(w) && !NOISE.has(w) && !ACTION_WORDS[w] && !COLOR_WORDS[w]);
      });
    if (hasDomainRef) {
      const result = handleDomainCommand(tLow, viewer);
      if (result) return result;
    }
  }

  // "color each domain"
  if (state.cachedDomains.length > 0 && viewer && /\b(color|colorie)\b.*\b(each|chaque|all|tous|every)\b.*\b(domain|domaine)/i.test(tLow)) {
    const COLS=['#FF6B6B','#4ECDC4','#45B7D1','#96CEB4','#FFEAA7','#DDA0DD','#98D8C8','#F7DC6F','#BB8FCE','#85C1E9'];
    pushUndo(viewer);viewer.setStyle({},{cartoon:{color:'#ccc',opacity:0.35}});const leg:any[]=[];
    state.cachedDomains.forEach((d,i)=>{const c=COLS[i%COLS.length];const resi:number[]=[];for(let j=d.from;j<=d.to;j++)resi.push(j);viewer.setStyle({resi},{cartoon:{color:c,opacity:1}});leg.push({name:d.name,color:c,from:d.from,to:d.to,category:'Domain'});});
    viewer.render();if(state._setLegendFn)state._setLegendFn(leg);return{ok:true,desc:`🎨 ${state.cachedDomains.length} domains auto-colored`};
  }

  // "color domain 1 red and domain 2 blue"
  if (state.cachedDomains.length > 0 && viewer) {
    const multi=[...tLow.matchAll(/(?:domain|domaine)\s*(\d+)\s+(\w+)/gi)];
    if(multi.length>=2){
      pushUndo(viewer);viewer.setStyle({},{cartoon:{color:'#ccc',opacity:0.35}});const leg:any[]=[];
      for(const m of multi){const idx=parseInt(m[1])-1;const col=COLOR_WORDS[m[2].toLowerCase()]||COLORS[m[2].toLowerCase()]||m[2];if(idx>=0&&idx<state.cachedDomains.length){const d=state.cachedDomains[idx];const resi:number[]=[];for(let i=d.from;i<=d.to;i++)resi.push(i);viewer.setStyle({resi},{cartoon:{color:col,opacity:1}});leg.push({name:d.name,color:col,from:d.from,to:d.to,category:'Domain'});}}
      viewer.render();if(state._setLegendFn)state._setLegendFn(leg);return{ok:true,desc:`🎨 ${multi.length} domains colored`};
    }
  }

  const entities = parseInput(raw, info);
  return resolveAndExecute(entities, viewer, info);
}