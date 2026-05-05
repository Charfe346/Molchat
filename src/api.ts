import type { MolInfo, DomainAnnotation, RCSBSearchResult } from './types';
import { AA, DNA_R, RNA_R, WAT, IONS, DOMAIN_COLORS } from './constants';
import state from './state';

// ═══════════════════════════════════════════
//  PDB → UniProt
// ═══════════════════════════════════════════
export async function pdbToUniprot(pdbId: string): Promise<string|null> {
  try {
    const r = await fetch(`https://data.rcsb.org/rest/v1/core/polymer_entity/${pdbId}/1`);
    if (!r.ok) return null;
    const d = await r.json();
    return d.rcsb_polymer_entity_container_identifiers?.uniprot_ids?.[0] || null;
  } catch { return null; }
}

// ═══════════════════════════════════════════
//  UniProt → PDB list
// ═══════════════════════════════════════════
export async function uniprotToPdbList(acc: string): Promise<string[]> {
  try {
    const r = await fetch(`https://rest.uniprot.org/uniprotkb/${acc}.json`);
    if (!r.ok) return [];
    const d = await r.json();
    return (d.uniProtKBCrossReferences || [])
      .filter((ref: any) => ref.database === 'PDB')
      .map((ref: any) => ref.id);
  } catch { return []; }
}

// ═══════════════════════════════════════════
//  UniProt Meta
// ═══════════════════════════════════════════
export async function fetchUniProtMeta(accession: string): Promise<any> {
  try {
    const r = await fetch(`https://rest.uniprot.org/uniprotkb/${accession}.json`);
    if (!r.ok) return null;
    const d = await r.json();
    return {
      name: d.proteinDescription?.recommendedName?.fullName?.value || 'Unknown',
      gene: d.genes?.[0]?.geneName?.value || '',
      species: d.organism?.scientificName || '',
      function: d.comments?.find((c:any)=>c.commentType==='FUNCTION')?.texts?.[0]?.value || '',
      accession: d.primaryAccession || accession,
      length: d.sequence?.length || 0,
    };
  } catch { return null; }
}

// ═══════════════════════════════════════════
//  UniProt Features
// ═══════════════════════════════════════════
export async function fetchUniProtFeatures(accession: string): Promise<DomainAnnotation[]> {
  try {
    const r = await fetch(`https://rest.uniprot.org/uniprotkb/${accession}.json`);
    if (!r.ok) return [];
    const d = await r.json();
    if (!d.features) return [];
    const keep = new Set(['Domain','Region','Repeat','Motif','Active site','Binding site','Metal binding','Disulfide bond','Transmembrane','Signal peptide','Glycosylation site']);
    const results: DomainAnnotation[] = [];
    let ci = 0;
    for (const f of d.features) {
      if (!keep.has(f.type)) continue;
      const from = parseInt(f.location?.start?.value);
      const to = parseInt(f.location?.end?.value);
      if (isNaN(from)||isNaN(to)) continue;
      results.push({name:f.description||f.type,from,to,source:'UniProt',color:DOMAIN_COLORS[ci%DOMAIN_COLORS.length],category:f.type});
      ci++;
    }
    return results.sort((a,b)=>a.from-b.from);
  } catch { return []; }
}

// ═══════════════════════════════════════════
//  InterPro Domains
// ═══════════════════════════════════════════
export async function fetchInterProDomains(accession: string): Promise<DomainAnnotation[]> {
  const urls = [
    `https://www.ebi.ac.uk/interpro/api/entry/interpro/protein/uniprot/${accession}?page_size=200`,
    `https://www.ebi.ac.uk/interpro/api/entry/all/protein/uniprot/${accession}?page_size=200`,
  ];

  for (const url of urls) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);

      const response = await Promise.race([
        fetch(url, {
          headers: { Accept: 'application/json' },
          signal: controller.signal
        }),
        new Promise<Response>((_, reject) =>
          setTimeout(() => reject(new Error('Hard timeout')), 12000)
        ),
      ]);

      clearTimeout(timeoutId);
      if (!response.ok) continue;

      const json = await response.json();
      const results = parseInterProResults(json.results || []);
      if (results.length > 0) return results;
    } catch {
      continue;
    }
  }
  return [];
}

export function parseInterProResults(results: any[]): DomainAnnotation[] {
  const domains: DomainAnnotation[] = [];
  const seen = new Set<string>();
  let ci = 0;
  for (const res of results) {
    const meta = res.metadata || res;
    const name = `${meta.name || ''} (${meta.accession || ''})`.trim();
    const dtype = meta.type || 'Domain';
    const sources = [
      ...(res.proteins || []).flatMap((p: any) => p.entry_protein_locations || []),
      ...(res.locations || []),
    ];
    for (const loc of sources) {
      for (const fr of (loc.fragments || [])) {
        const from = parseInt(fr.start), to = parseInt(fr.end);
        if (isNaN(from) || isNaN(to)) continue;
        const key = `${from}-${to}-${meta.accession || name}`;
        if (seen.has(key)) continue;
        seen.add(key);
        domains.push({
          name, from, to,
          source: 'InterPro',
          color: DOMAIN_COLORS[ci % DOMAIN_COLORS.length],
          category: dtype,
        });
        ci++;
      }
    }
  }

  const maxSpan = domains.length > 0
    ? Math.max(...domains.map(d => d.to)) - Math.min(...domains.map(d => d.from)) + 1
    : 0;

  const filtered = domains.filter(d => {
    const span = d.to - d.from + 1;
    const pctOfTotal = span / (maxSpan || 1);
    const isGenericType = /family|superfamily|homologous/i.test(d.category);
    if (isGenericType && pctOfTotal > 0.85 && domains.length > 1) {
      return false;
    }
    return true;
  });

  const final = filtered.length > 0 ? filtered : domains;

  final.sort((a, b) => a.from - b.from);
  final.forEach((d, i) => {
    d.color = DOMAIN_COLORS[i % DOMAIN_COLORS.length];
  });

  return final;
}

// ═══════════════════════════════════════════
//  RCSB Search
// ═══════════════════════════════════════════
export async function searchRCSB(query: string): Promise<RCSBSearchResult[]> {
  try {
    const body = {query:{type:'terminal',service:'full_text',parameters:{value:query}},return_type:'entry',request_options:{paginate:{start:0,rows:8}}};
    const r = await fetch('https://search.rcsb.org/rcsbsearch/v2/query',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    if (!r.ok) return [];
    const data = await r.json();
    const ids = (data.result_set||[]).map((r:any)=>r.identifier);
    return ids.map((id:string)=>({pdbId:id,title:id}));
  } catch { return []; }
}

// ═══════════════════════════════════════════
//  APPLY DOMAIN COLORS ON 3D VIEWER
// ═══════════════════════════════════════════
export function applyDomainColors(
  viewer: any,
  domains: DomainAnnotation[],
  info: MolInfo | null,
  setLegendItems?: (items: {name:string; color:string; from:number; to:number; category:string}[]) => void,
): string {
  if (!viewer || domains.length === 0) return 'No domains to display.';

  const allAtoms: any[] = viewer.selectedAtoms({});
  const allResi = new Set<number>();
  let minResi = 99999, maxResi = 0;

  for (const a of allAtoms) {
    if (!AA.has(a.resn)) continue;
    allResi.add(a.resi);
    if (a.resi < minResi) minResi = a.resi;
    if (a.resi > maxResi) maxResi = a.resi;
  }

  if (allResi.size === 0) return 'No protein residues found.';

  // ═══ FILTER: keep only domains that overlap with structure ═══
  const validDomains = domains.filter(d => {
    // Check if ANY residue of this domain exists in the structure
    for (let i = d.from; i <= d.to; i++) {
      if (allResi.has(i)) return true;
    }
    return false;
  });

  if (validDomains.length === 0) {
    // Try offset: maybe PDB numbering differs from UniProt
    const offset = minResi - domains[0]?.from;
    if (Math.abs(offset) > 0 && Math.abs(offset) < 500) {
      const offsetDomains = domains
        .map(d => ({
          ...d,
          from: d.from + offset,
          to: d.to + offset,
        }))
        .filter(d => {
          for (let i = d.from; i <= d.to; i++) {
            if (allResi.has(i)) return true;
          }
          return false;
        });

      if (offsetDomains.length > 0) {
        // Re-assign colors
        offsetDomains.forEach((d, i) => {
          d.color = DOMAIN_COLORS[i % DOMAIN_COLORS.length];
        });
        return applyValidDomains(viewer, offsetDomains, info, allResi, setLegendItems);
      }
    }

    return `⚠️ ${domains.length} domains found but none overlap with structure residues (${minResi}–${maxResi}).\nDomain ranges: ${domains[0]?.from}–${domains[domains.length-1]?.to}\nThis is a numbering mismatch.`;
  }

  // Re-assign clean colors to valid domains only
  validDomains.forEach((d, i) => {
    d.color = DOMAIN_COLORS[i % DOMAIN_COLORS.length];
  });

  return applyValidDomains(viewer, validDomains, info, allResi, setLegendItems);
}

function applyValidDomains(
  viewer: any,
  domains: DomainAnnotation[],
  info: MolInfo | null,
  allResi: Set<number>,
  setLegendItems?: (items: {name:string; color:string; from:number; to:number; category:string}[]) => void,
): string {
  // Grey everything first
  viewer.setStyle({}, { cartoon: { color: '#cccccc', opacity: 0.35 } });

  // Keep ligands visible
  if (info?.hasLigand) {
    for (const n of info.ligandNames) {
      viewer.setStyle({ resn: n }, {
        stick: { colorscheme: 'Jmol', radius: 0.18 },
        sphere: { colorscheme: 'Jmol', scale: 0.25 },
      });
    }
  }
  if (info?.hasDNA || info?.hasRNA) {
    viewer.setStyle(
      { resn: [...DNA_R, ...RNA_R] },
      { cartoon: { color: '#FF851B', opacity: 0.5 } }
    );
  }

  const legendEntries: {name:string; color:string; from:number; to:number; category:string}[] = [];
  let totalColored = 0;

  for (const d of domains) {
    // Build residue list — only include residues that ACTUALLY exist
    const resi: number[] = [];
    for (let i = d.from; i <= d.to; i++) {
      if (allResi.has(i)) resi.push(i);
    }

    if (resi.length === 0) continue;

    viewer.setStyle(
      { resi },
      { cartoon: { color: d.color, opacity: 1.0 } }
    );

    if (resi.length <= 15) {
      viewer.setStyle(
        { resi },
        { cartoon: { color: d.color, opacity: 1.0 }, stick: { color: d.color, radius: 0.12 } }
      );
    }

    totalColored += resi.length;
    legendEntries.push({
      name: d.name,
      color: d.color,
      from: d.from,
      to: d.to,
      category: d.category || 'Domain',
    });
  }

  viewer.render();

  if (setLegendItems) setLegendItems(legendEntries);

  const coverage = allResi.size > 0
    ? ` (${Math.round(100 * totalColored / allResi.size)}%)`
    : '';

  if (legendEntries.length === 0) {
    return `⚠️ Domains found but could not color any.`;
  }

  const lines = [
    `🎨 ${legendEntries.length}/${domains.length} domain(s) colored${coverage}:\n`,
    ...legendEntries.map(d => `  ● [${d.from}–${d.to}] (${d.to - d.from + 1} aa) ${d.name}`),
    '',
    '💡 Click a domain in the legend to zoom.',
  ];

  return lines.join('\n');
}