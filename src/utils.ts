import type { MolInfo } from './types';
import { AA, DNA_R, RNA_R, WAT, IONS, CHAIN_COL, HYDROPHOBIC, POLAR, POS, NEG } from './constants';

// ═══════════════════════════════════════════
//  3DMOL LOADER
// ═══════════════════════════════════════════
export function load3Dmol(): Promise<any> {
  return new Promise((resolve, reject) => {
    if ((window as any).$3Dmol) { resolve((window as any).$3Dmol); return; }
    const s = document.createElement('script');
    s.src = 'https://3Dmol.org/build/3Dmol-min.js';
    s.onload = () => (window as any).$3Dmol ? resolve((window as any).$3Dmol) : reject(new Error('3Dmol not found'));
    s.onerror = () => reject(new Error('Failed to load 3Dmol.js'));
    document.head.appendChild(s);
  });
}

// ═══════════════════════════════════════════
//  MOLECULE DETECTION
// ═══════════════════════════════════════════
export function detectMol(viewer: any, pdbId: string): MolInfo {
  const atoms: any[] = viewer.selectedAtoms({});
  let hasProtein=false, hasDNA=false, hasRNA=false, hasLigand=false, hasWater=false, hasIons=false;
  const chains = new Set<string>();
  const ligs = new Set<string>();
  const resSet = new Set<string>();
  const sequence: MolInfo['sequence'] = [];
  const seenRes = new Set<string>();

  for (const a of atoms) {
    if (a.chain) chains.add(a.chain);
    const rk = `${a.chain}_${a.resi}`;
    if (!resSet.has(rk)) resSet.add(rk);

    if (AA.has(a.resn)) {
      hasProtein = true;
      if (a.atom === 'CA' && !seenRes.has(rk)) {
        seenRes.add(rk);
        sequence.push({chain:a.chain, resi:a.resi, resn:a.resn, ss:a.ss||'', b:a.b||0});
      }
    }
    else if (DNA_R.has(a.resn)) { hasDNA = true; if (a.atom==='P'&&!seenRes.has(rk)){seenRes.add(rk);sequence.push({chain:a.chain,resi:a.resi,resn:a.resn,ss:'',b:a.b||0});} }
    else if (RNA_R.has(a.resn)) { hasRNA = true; if (a.atom==='P'&&!seenRes.has(rk)){seenRes.add(rk);sequence.push({chain:a.chain,resi:a.resi,resn:a.resn,ss:'',b:a.b||0});} }
    else if (WAT.has(a.resn)) hasWater = true;
    else if (IONS.has(a.resn)) hasIons = true;
    else if (a.hetflag) { hasLigand = true; ligs.add(a.resn); }
  }

  const t: string[] = [];
  if (hasProtein) t.push('Protein');
  if (hasDNA) t.push('DNA');
  if (hasRNA) t.push('RNA');
  if (hasLigand) t.push('Drug');
  let ct = t.join('–') || 'Unknown';
  if (t.length===1 && hasProtein && chains.size > 1) ct = 'Protein–Protein';

  sequence.sort((a,b) => a.chain.localeCompare(b.chain) || a.resi - b.resi);

  return {
    pdbId, hasProtein, hasDNA, hasRNA, hasLigand, hasWater, hasIons,
    chains:[...chains].sort(), ligandNames:[...ligs],
    atomCount:atoms.length, residueCount:resSet.size,
    complexType:ct, sequence,
  };
}

// ═══════════════════════════════════════════
//  LEVENSHTEIN + FUZZY
// ═══════════════════════════════════════════
export function lev(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  const m = a.length, n = b.length;
  const dp: number[][] = Array.from({length:m+1},()=>Array(n+1).fill(0));
  for (let i=0;i<=m;i++) dp[i][0]=i;
  for (let j=0;j<=n;j++) dp[0][j]=j;
  for (let i=1;i<=m;i++) for (let j=1;j<=n;j++)
    dp[i][j]=Math.min(dp[i-1][j]+1,dp[i][j-1]+1,dp[i-1][j-1]+(a[i-1]===b[j-1]?0:1));
  return dp[m][n];
}

export function fuzzyLookup<T>(word: string, dict: Record<string,T>, maxDist=2): {match:string,value:T}|null {
  const w = word.toLowerCase();
  if (dict[w]) return {match:w, value:dict[w]};
  let bestKey: string|null = null;
  let bestDist = maxDist + 1;
  for (const key of Object.keys(dict)) {
    if (key.length < 3 || w.length < 3) continue;
    const d = lev(w, key);
    const threshold = Math.min(maxDist, Math.floor(Math.max(w.length, key.length) * 0.3));
    if (d < bestDist && d <= threshold) {
      bestDist = d;
      bestKey = key;
    }
  }
  return bestKey ? {match:bestKey, value:dict[bestKey]} : null;
}

// ═══════════════════════════════════════════
//  HELP / INFO TEXT
// ═══════════════════════════════════════════
export function helpText(): string { return `📋 Commands (EN + FR):

🎨 COLOR: color [target] [color] | color by chain/element/bfactor/spectrum/hydrophobicity
   FR: colorie les hélices en rouge | les hélices rouges svp

🔬 SHOW: show [target] as cartoon/sticks/spheres/lines/ball and stick
   FR: protéine en bâtons | montre le ligand

👁 HIDE: hide [target] | FR: cache l'eau | pas d'eau

🔍 ZOOM: zoom [target] | zoom in/out

📐 SELECT: highlight [target] | select within 5A of ligand

🧊 SURFACE: surface | transparent surface | remove surface

🏷 LABELS: label [target] | remove labels

🔬 API: show domains | show annotations | what is this | search kinase

🎯 TARGETS: chain A | residue 45 | residues 10-50
   helices/sheets/loops | protein/DNA/RNA/ligand
   hydrophobic/polar/charged/aromatic | all`; }

export function infoText(i: MolInfo): string {
  const l = [`📊 ${i.pdbId} — ${i.complexType}`,
    `Chains: ${i.chains.join(', ')} · ${i.atomCount.toLocaleString()} atoms · ${i.residueCount} residues`];
  if (i.hasProtein) l.push('✓ Protein');
  if (i.hasDNA) l.push('✓ DNA');
  if (i.hasRNA) l.push('✓ RNA');
  if (i.hasLigand) l.push(`✓ Ligand: ${i.ligandNames.join(', ')}`);
  if (i.hasWater) l.push('✓ Water');
  if (i.hasIons) l.push('✓ Ions');
  return l.join('\n');
}

// ═══════════════════════════════════════════
//  MAKE STYLE
// ═══════════════════════════════════════════
export function mkStyle(rep: string, col?: string|null): any {
  const c = col || undefined;
  switch(rep) {
    case 'stick': return c?{stick:{color:c,radius:0.15}}:{stick:{colorscheme:'Jmol',radius:0.15}};
    case 'sphere': return c?{sphere:{color:c,scale:0.25}}:{sphere:{colorscheme:'Jmol',scale:0.25}};
    case 'line': return c?{line:{color:c}}:{line:{colorscheme:'Jmol'}};
    case 'cartoon': return {cartoon:{color:c||'spectrum'}};
    case 'ballstick': return c?{stick:{color:c,radius:0.12},sphere:{color:c,scale:0.25}}:{stick:{colorscheme:'Jmol',radius:0.12},sphere:{colorscheme:'Jmol',scale:0.25}};
    case 'cross': return c?{cross:{color:c,linewidth:2}}:{cross:{colorscheme:'Jmol',linewidth:2}};
    case 'tube': return {cartoon:{style:'tube',color:c||'spectrum'}};
    case 'trace': return {cartoon:{style:'trace',color:c||'spectrum'}};
    case 'dot': return c?{sphere:{color:c,scale:0.08}}:{sphere:{colorscheme:'Jmol',scale:0.08}};
    default: return {cartoon:{color:c||'spectrum'}};
  }
}