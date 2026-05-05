import type { MolInfo, TargetDef, ParsedEntities } from './types';
import { AA, DNA_R, RNA_R, WAT, IONS, HYDROPHOBIC, POLAR, POS, NEG, AROMATIC } from './constants';
import { fuzzyLookup } from './utils';

// ═══════════════════════════════════════════
//  NOISE WORDS
// ═══════════════════════════════════════════
export const NOISE = new Set([
  'the','a','an','of','to','in','on','at','for','is','are','was','were',
  'be','been','being','do','does','did','will','would','could','should',
  'can','may','might','shall','it','its','this','that','these','those',
  'i','me','my','we','our','you','your','he','she','they','them',
  'what','which','who','whom','how','where','when','why',
  'and','or','but','not','no','nor','so','very','just','also',
  'with','from','into','onto','upon','about','like','as','than',
  'please','thanks','thank','ok','okay','now','then','here','there',
  'want','need','wish','let','make','put','get','give','take',
  'le','la','les','un','une','des','du','de','d','l',
  'je','tu','il','elle','nous','vous','ils','elles','on',
  'me','te','se','lui','leur','moi','toi','soi',
  'mon','ton','son','ma','ta','sa','mes','tes','ses','notre','votre',
  'ce','cette','ces','cet',
  'qui','que','quoi','quel','quelle','quels','quelles',
  'et','ou','mais','donc','car','ni','si','comme','pour',
  'ne','pas','plus','jamais','rien','aucun',
  'est','sont','être','avoir','fait','faire','fais',
  'dans','sur','sous','avec','sans','par','entre','vers',
  'très','aussi','bien','trop','peu','assez',
  'ici','là','tout','toute','tous','toutes',
  'veux','veut','voudrais','peux','peut','pourrais',
  'svp','stp','s\'il','te','plaît','plait','merci',
  'alors','donc','maintenant','ensuite',
  'soient','soit','sois','étaient','était',
  'devienne','deviennent','devient',
  'rendre','rends','rend',
  'mettre','mets','met','mise',
]);

// ═══════════════════════════════════════════
//  ACTION INTENT WORDS
// ═══════════════════════════════════════════
export const ACTION_WORDS: Record<string, string> = {
  color:'color', colour:'color', paint:'color', tint:'color',
  colorie:'color', colorer:'color', colorier:'color', colorez:'color',
  colore:'color', peins:'color', peindre:'color', teint:'color',
  teindre:'color', teinte:'color',
  show:'show', display:'show', view:'show', render:'show', represent:'show',
  montre:'show', montrer:'show', affiche:'show', afficher:'show',
  visualise:'show', visualiser:'show', voir:'show', représente:'show',
  hide:'hide', remove:'hide', delete:'hide', mask:'hide', clear:'hide',
  cache:'hide', cacher:'hide', masque:'hide', masquer:'hide',
  enlève:'hide', enlever:'hide', retire:'hide', retirer:'hide',
  supprime:'hide', supprimer:'hide',
  zoom:'zoom', focus:'zoom', center:'zoom', centre:'zoom',
  agrandis:'zoom', agrandir:'zoom', rapproche:'zoom', concentre:'zoom',
  select:'select', pick:'select', highlight:'select', choose:'select',
  sélectionne:'select', selectionne:'select', sélectionner:'select',
  choisis:'select', choisir:'select', surligne:'select', surligner:'select',
  isolate:'isolate', isole:'isolate', isoler:'isolate',
  label:'label', étiquette:'label', etiquette:'label', annote:'label',
  annoter:'label', nomme:'label', nommer:'label',
  surface:'surface',
  spin:'spin', tourne:'spin', tourner:'spin', pivote:'spin', pivoter:'spin',
  animate:'spin', animer:'spin', rotation:'spin',
  stop:'stop', arrête:'stop', arrêter:'stop', freeze:'stop', halt:'stop',
  pause:'stop',
  reset:'reset', réinitialise:'reset', reinitialise:'reset',
  recommence:'reset', recommencer:'reset', restart:'reset', reload:'reset',
  screenshot:'screenshot', capture:'screenshot', snap:'screenshot',
  photo:'screenshot', image:'screenshot',
  load:'load', fetch:'load', open:'load', get:'load',
  charge:'load', charger:'load', ouvre:'load', ouvrir:'load',
  importe:'load', importer:'load', télécharge:'load',
  search:'search', find:'search', cherche:'search', chercher:'search',
  trouve:'search', trouver:'search', recherche:'search',
  info:'info', describe:'info', details:'info', about:'info',
  identify:'info', décris:'info', décrire:'info',
  domains:'domains', domaines:'domains', domain:'domains', domaine:'domains',
  annotations:'annotations', annotation:'annotations',
  features:'annotations', feature:'annotations',
  disorder:'disorder', desordre:'disorder', idr:'disorder',
  disordered:'disorder', desordonne:'disorder',
  error:'error', erreur:'error', precision:'error',
  coordinate:'error', resolution:'error',
  interface:'interface', contact:'interface', interaction:'interface',
  help:'help', aide:'help', commands:'help', commandes:'help',
};

// ═══════════════════════════════════════════
//  COLOR WORDS
// ═══════════════════════════════════════════
export const COLOR_WORDS: Record<string, string> = {
  red:'red', blue:'blue', green:'green', yellow:'yellow', orange:'orange',
  purple:'purple', magenta:'magenta', cyan:'cyan', white:'white',
  black:'black', gray:'gray', grey:'gray', pink:'pink', salmon:'salmon',
  lime:'lime', teal:'teal', gold:'gold', brown:'brown', coral:'coral',
  violet:'violet', navy:'navy', maroon:'maroon', skyblue:'skyblue',
  olive:'olive', silver:'silver', crimson:'crimson', indigo:'indigo',
  turquoise:'turquoise', beige:'wheat', lavender:'lavender', plum:'plum',
  khaki:'khaki', chocolate:'chocolate', tomato:'tomato',
  rouge:'red', bleu:'blue', vert:'green', jaune:'yellow',
  blanc:'white', noir:'black', gris:'gray', rose:'pink',
  saumon:'salmon', doré:'gold', brun:'brown', marron:'brown',
  corail:'coral', lilas:'violet', ivoire:'ivory', crème:'wheat',
  argent:'silver', pourpre:'purple', orangé:'orange',
  rad:'red', ble:'blue', blu:'blue', grn:'green', gren:'green',
  yelow:'yellow', yello:'yellow', orang:'orange', purpl:'purple',
  roug:'red', blau:'blue', gree:'green', rd:'red', pnk:'pink',
  ruge:'red', bleue:'blue', verte:'green',
};

// ═══════════════════════════════════════════
//  REPRESENTATION WORDS
// ═══════════════════════════════════════════
export const REP_WORDS: Record<string, string> = {
  cartoon:'cartoon', ribbon:'cartoon', ribbons:'cartoon', ruban:'cartoon',
  rubans:'cartoon', dessin:'cartoon',
  stick:'stick', sticks:'stick', baton:'stick', batons:'stick',
  bâton:'stick', bâtons:'stick',
  sphere:'sphere', spheres:'sphere', sphère:'sphere', sphères:'sphere',
  spacefill:'sphere', cpk:'sphere',
  line:'line', lines:'line', wire:'line', wireframe:'line',
  fil:'line', fils:'line', trait:'line', traits:'line',
  ballstick:'ballstick', 'ball-and-stick':'ballstick',
  cross:'cross', crosses:'cross', croix:'cross',
  tube:'tube', tubes:'tube',
  trace:'trace',
  dot:'dot', dots:'dot', point:'dot', points:'dot',
};

// ═══════════════════════════════════════════
//  PROPERTY WORDS
// ═══════════════════════════════════════════
export const PROPERTY_WORDS: Record<string, string> = {
  chain:'chain', chaîne:'chain', chaine:'chain', chaînes:'chain', chaines:'chain',
  element:'element', élément:'element', atome:'element', atom:'element', cpk:'element', jmol:'element',
  secondary:'ss', structure:'ss', secondaire:'ss',
  bfactor:'bfactor', 'b-factor':'bfactor', température:'bfactor', temperature:'bfactor',
  spectrum:'spectrum', rainbow:'spectrum', 'arc-en-ciel':'spectrum', séquence:'spectrum', sequence:'spectrum',
  hydrophobicity:'hydrophobicity', hydrophobicité:'hydrophobicity', hydrophobie:'hydrophobicity',
  type:'restype', 'residue-type':'restype',
  charge:'charge',
  confidence:'confidence', plddt:'confidence', qualité:'confidence', fiabilité:'confidence',
};

// ═══════════════════════════════════════════
//  TARGET WORDS
// ═══════════════════════════════════════════
export function getTargetWords(): Record<string, TargetDef> {
  return {
    helix: {sel:{ss:'h'},label:'helices',priority:10},
    helices: {sel:{ss:'h'},label:'helices',priority:10},
    helixes: {sel:{ss:'h'},label:'helices',priority:10},
    hélice: {sel:{ss:'h'},label:'helices',priority:10},
    hélices: {sel:{ss:'h'},label:'helices',priority:10},
    helice: {sel:{ss:'h'},label:'helices',priority:10},
    helices2: {sel:{ss:'h'},label:'helices',priority:10},
    alpha: {sel:{ss:'h'},label:'helices',priority:8},
    sheet: {sel:{ss:'s'},label:'sheets',priority:10},
    sheets: {sel:{ss:'s'},label:'sheets',priority:10},
    strand: {sel:{ss:'s'},label:'sheets',priority:10},
    strands: {sel:{ss:'s'},label:'sheets',priority:10},
    feuillet: {sel:{ss:'s'},label:'sheets',priority:10},
    feuillets: {sel:{ss:'s'},label:'sheets',priority:10},
    brin: {sel:{ss:'s'},label:'sheets',priority:10},
    brins: {sel:{ss:'s'},label:'sheets',priority:10},
    beta: {sel:{ss:'s'},label:'sheets',priority:8},
    bêta: {sel:{ss:'s'},label:'sheets',priority:8},
    loop: {sel:{ss:['','c','l','t']},label:'loops',priority:10},
    loops: {sel:{ss:['','c','l','t']},label:'loops',priority:10},
    boucle: {sel:{ss:['','c','l','t']},label:'loops',priority:10},
    boucles: {sel:{ss:['','c','l','t']},label:'loops',priority:10},
    coil: {sel:{ss:['','c','l','t']},label:'loops',priority:10},
    coils: {sel:{ss:['','c','l','t']},label:'loops',priority:10},
    turn: {sel:{ss:['','c','l','t']},label:'loops',priority:9},
    turns: {sel:{ss:['','c','l','t']},label:'loops',priority:9},
    coude: {sel:{ss:['','c','l','t']},label:'loops',priority:9},
    coudes: {sel:{ss:['','c','l','t']},label:'loops',priority:9},
    protein: {sel:{resn:[...AA]},label:'protein',priority:10},
    protéine: {sel:{resn:[...AA]},label:'protein',priority:10},
    proteine: {sel:{resn:[...AA]},label:'protein',priority:10},
    polypeptide: {sel:{resn:[...AA]},label:'protein',priority:9},
    dna: {sel:{resn:[...DNA_R]},label:'DNA',priority:10},
    adn: {sel:{resn:[...DNA_R]},label:'DNA',priority:10},
    rna: {sel:{resn:[...RNA_R]},label:'RNA',priority:10},
    arn: {sel:{resn:[...RNA_R]},label:'RNA',priority:10},
    nucleic: {sel:{resn:[...DNA_R,...RNA_R]},label:'nucleic acid',priority:9},
    nucléique: {sel:{resn:[...DNA_R,...RNA_R]},label:'nucleic acid',priority:9},
    ligand: {sel:{hetflag:true,not:{resn:[...WAT,...IONS]}},label:'ligand',priority:10},
    ligands: {sel:{hetflag:true,not:{resn:[...WAT,...IONS]}},label:'ligand',priority:10},
    drug: {sel:{hetflag:true,not:{resn:[...WAT,...IONS]}},label:'ligand',priority:10},
    médicament: {sel:{hetflag:true,not:{resn:[...WAT,...IONS]}},label:'ligand',priority:10},
    inhibitor: {sel:{hetflag:true,not:{resn:[...WAT,...IONS]}},label:'ligand',priority:10},
    inhibiteur: {sel:{hetflag:true,not:{resn:[...WAT,...IONS]}},label:'ligand',priority:10},
    substrate: {sel:{hetflag:true,not:{resn:[...WAT,...IONS]}},label:'ligand',priority:9},
    substrat: {sel:{hetflag:true,not:{resn:[...WAT,...IONS]}},label:'ligand',priority:9},
    cofactor: {sel:{hetflag:true,not:{resn:[...WAT,...IONS]}},label:'ligand',priority:9},
    cofacteur: {sel:{hetflag:true,not:{resn:[...WAT,...IONS]}},label:'ligand',priority:9},
    molécule: {sel:{hetflag:true,not:{resn:[...WAT,...IONS]}},label:'ligand',priority:7},
    molecule: {sel:{hetflag:true,not:{resn:[...WAT,...IONS]}},label:'ligand',priority:7},
    water: {sel:{resn:[...WAT]},label:'water',priority:10},
    waters: {sel:{resn:[...WAT]},label:'water',priority:10},
    eau: {sel:{resn:[...WAT]},label:'water',priority:10},
    eaux: {sel:{resn:[...WAT]},label:'water',priority:10},
    solvent: {sel:{resn:[...WAT]},label:'water',priority:9},
    solvant: {sel:{resn:[...WAT]},label:'water',priority:9},
    ion: {sel:{resn:[...IONS]},label:'ions',priority:10},
    ions: {sel:{resn:[...IONS]},label:'ions',priority:10},
    metal: {sel:{resn:[...IONS]},label:'ions',priority:9},
    metals: {sel:{resn:[...IONS]},label:'ions',priority:9},
    métal: {sel:{resn:[...IONS]},label:'ions',priority:9},
    métaux: {sel:{resn:[...IONS]},label:'ions',priority:9},
    hetero: {sel:{hetflag:true},label:'heteroatoms',priority:8},
    hetatm: {sel:{hetflag:true},label:'heteroatoms',priority:8},
    backbone: {sel:{atom:['CA','C','N','O']},label:'backbone',priority:10},
    squelette: {sel:{atom:['CA','C','N','O']},label:'backbone',priority:10},
    sidechain: {sel:{not:{atom:['CA','C','N','O']}},label:'sidechains',priority:10},
    sidechains: {sel:{not:{atom:['CA','C','N','O']}},label:'sidechains',priority:10},
    latérale: {sel:{not:{atom:['CA','C','N','O']}},label:'sidechains',priority:9},
    latérales: {sel:{not:{atom:['CA','C','N','O']}},label:'sidechains',priority:9},
    calpha: {sel:{atom:'CA'},label:'Cα',priority:10},
    hydrophobic: {sel:{resn:[...HYDROPHOBIC]},label:'hydrophobic',priority:10},
    hydrophobes: {sel:{resn:[...HYDROPHOBIC]},label:'hydrophobic',priority:10},
    hydrophobe: {sel:{resn:[...HYDROPHOBIC]},label:'hydrophobic',priority:10},
    nonpolar: {sel:{resn:[...HYDROPHOBIC]},label:'hydrophobic',priority:9},
    apolaire: {sel:{resn:[...HYDROPHOBIC]},label:'hydrophobic',priority:9},
    apolaires: {sel:{resn:[...HYDROPHOBIC]},label:'hydrophobic',priority:9},
    polar: {sel:{resn:[...POLAR]},label:'polar',priority:10},
    polaire: {sel:{resn:[...POLAR]},label:'polar',priority:10},
    polaires: {sel:{resn:[...POLAR]},label:'polar',priority:10},
    charged: {sel:{resn:[...POS,...NEG]},label:'charged',priority:10},
    chargé: {sel:{resn:[...POS,...NEG]},label:'charged',priority:10},
    chargés: {sel:{resn:[...POS,...NEG]},label:'charged',priority:10},
    chargées: {sel:{resn:[...POS,...NEG]},label:'charged',priority:10},
    positive: {sel:{resn:[...POS]},label:'positive',priority:10},
    positif: {sel:{resn:[...POS]},label:'positive',priority:10},
    positifs: {sel:{resn:[...POS]},label:'positive',priority:10},
    basique: {sel:{resn:[...POS]},label:'positive',priority:9},
    basiques: {sel:{resn:[...POS]},label:'positive',priority:9},
    negative: {sel:{resn:[...NEG]},label:'negative',priority:10},
    négatif: {sel:{resn:[...NEG]},label:'negative',priority:10},
    négatifs: {sel:{resn:[...NEG]},label:'negative',priority:10},
    acide: {sel:{resn:[...NEG]},label:'negative',priority:8},
    acides: {sel:{resn:[...NEG]},label:'negative',priority:8},
    aromatic: {sel:{resn:[...AROMATIC]},label:'aromatic',priority:10},
    aromatique: {sel:{resn:[...AROMATIC]},label:'aromatic',priority:10},
    aromatiques: {sel:{resn:[...AROMATIC]},label:'aromatic',priority:10},
    carbon: {sel:{elem:'C'},label:'carbon',priority:9},
    carbone: {sel:{elem:'C'},label:'carbon',priority:9},
    nitrogen: {sel:{elem:'N'},label:'nitrogen',priority:9},
    azote: {sel:{elem:'N'},label:'nitrogen',priority:9},
    oxygen: {sel:{elem:'O'},label:'oxygen',priority:9},
    oxygène: {sel:{elem:'O'},label:'oxygen',priority:9},
    sulfur: {sel:{elem:'S'},label:'sulfur',priority:9},
    soufre: {sel:{elem:'S'},label:'sulfur',priority:9},
    hydrogen: {sel:{elem:'H'},label:'hydrogen',priority:9},
    hydrogène: {sel:{elem:'H'},label:'hydrogen',priority:9},
    phosphorus: {sel:{atom:'P'},label:'phosphorus',priority:9},
    phosphore: {sel:{atom:'P'},label:'phosphorus',priority:9},
    adenine: {sel:{resn:['A','DA']},label:'adenine',priority:10},
    adénine: {sel:{resn:['A','DA']},label:'adenine',priority:10},
    thymine: {sel:{resn:'DT'},label:'thymine',priority:10},
    guanine: {sel:{resn:['G','DG']},label:'guanine',priority:10},
    cytosine: {sel:{resn:['C','DC']},label:'cytosine',priority:10},
    uracil: {sel:{resn:'U'},label:'uracil',priority:10},
    uracile: {sel:{resn:'U'},label:'uracil',priority:10},
    cysteine: {sel:{resn:'CYS'},label:'cysteines',priority:10},
    cystéine: {sel:{resn:'CYS'},label:'cysteines',priority:10},
    cystéines: {sel:{resn:'CYS'},label:'cysteines',priority:10},
    glycine: {sel:{resn:'GLY'},label:'glycines',priority:10},
    glycines: {sel:{resn:'GLY'},label:'glycines',priority:10},
    proline: {sel:{resn:'PRO'},label:'prolines',priority:10},
    prolines: {sel:{resn:'PRO'},label:'prolines',priority:10},
    tryptophane: {sel:{resn:'TRP'},label:'tryptophans',priority:10},
    tryptophan: {sel:{resn:'TRP'},label:'tryptophans',priority:10},
    everything: {sel:{},label:'everything',priority:5},
    tout: {sel:{},label:'everything',priority:5},
    tous: {sel:{},label:'everything',priority:5},
    toute: {sel:{},label:'everything',priority:5},
    entier: {sel:{},label:'everything',priority:5},
    entière: {sel:{},label:'everything',priority:5},
    whole: {sel:{},label:'everything',priority:5},
    all: {sel:{},label:'everything',priority:5},
    complete: {sel:{},label:'everything',priority:5},
  };
}

// ═══════════════════════════════════════════
//  NLU PARSER
// ═══════════════════════════════════════════
export function parseInput(raw: string, info: MolInfo|null): ParsedEntities {
  const result: ParsedEntities = {
    actions:[], colors:[], targets:[], representations:[],
    properties:[], numbers:[], chains:[], residueNames:[],
    pdbId:null, hasNegation:false, hasOnly:false, hasAll:false,
    hasBy:false, zoomDir:null, rawText:raw, unknownWords:[],
  };

  let text = raw.toLowerCase()
    .replace(/l'/g,' l_').replace(/d'/g,' d_').replace(/n'/g,' n_')
    .replace(/['']/g,' ').replace(/[,;.:!?()[\]{}]/g,' ')
    .replace(/-/g,' ').replace(/\s+/g,' ').trim();

  const pdbMatch = text.match(/\b([0-9][A-Za-z0-9]{3})\b/);
  if (pdbMatch) result.pdbId = pdbMatch[1].toUpperCase();

  const chainMatch = text.match(/(?:chain[eî]?|chain)\s+([A-Za-z])/gi);
  if (chainMatch) {
    for (const cm of chainMatch) {
      const c = cm.match(/([A-Za-z])$/);
      if (c) result.chains.push(c[1].toUpperCase());
    }
  }

  const numMatches = [...text.matchAll(/\b(\d+)\b/g)];
  for (const nm of numMatches) {
    const n = parseInt(nm[1]);
    if (n > 0 && n < 100000) result.numbers.push(n);
  }

  const rangeMatch = text.match(/(\d+)\s*(?:[-–àa]|au|to|jusqu)\s*(\d+)/);
  const hasFirst = /(?:premier|first|1er|début|beginning|start)/i.test(text);
  const hasLast = /(?:dernier|last|fin|end|final)/i.test(text);

  result.hasNegation = /\b(?:no|not|don't|sans|pas|aucun|never|jamais|remove|enlev|supprim|retir)\b/i.test(text);
  result.hasOnly = /\b(?:only|seulement|uniquement|seul|juste|rien\s*que)\b/i.test(text);
  result.hasAll = /\b(?:all|every|chaque|tout|tous|toute|entier|whole|complete)\b/i.test(text);
  result.hasBy = /\b(?:by|par|selon|suivant|according)\b/i.test(text);

  if (/\b(?:in|avant|plus\s*près|closer)\b/i.test(text) && !/\b(?:on|sur)\b/i.test(text)) result.zoomDir = 'in';
  if (/\b(?:out|arrière|recul|éloign|farther|away)\b/i.test(text)) result.zoomDir = 'out';

  const multiWordTargets: Record<string, TargetDef> = {
    'binding site': {sel:'__binding_site__' as any,label:'binding site',priority:15},
    'site actif': {sel:'__active_site__' as any,label:'active site',priority:15},
    'site de liaison': {sel:'__binding_site__' as any,label:'binding site',priority:15},
    'active site': {sel:'__active_site__' as any,label:'active site',priority:15},
    'ball and stick': {sel:'__rep__' as any,label:'ball and stick',priority:0},
    'boule et baton': {sel:'__rep__' as any,label:'ball and stick',priority:0},
    'side chain': {sel:{not:{atom:['CA','C','N','O']}},label:'sidechains',priority:10},
    'chaîne latérale': {sel:{not:{atom:['CA','C','N','O']}},label:'sidechains',priority:10},
    'main chain': {sel:{atom:['CA','C','N','O']},label:'backbone',priority:10},
    'all atoms': {sel:'__all_atoms__' as any,label:'all atoms',priority:12},
    'tous les atomes': {sel:'__all_atoms__' as any,label:'all atoms',priority:12},
    'pont disulfure': {sel:{resn:'CYS'},label:'disulfide bonds',priority:12},
    'disulfide bond': {sel:{resn:'CYS'},label:'disulfide bonds',priority:12},
    'arc en ciel': {sel:'__rainbow__' as any,label:'rainbow',priority:0},
  };

  for (const [expr, def] of Object.entries(multiWordTargets)) {
    if (text.includes(expr)) {
      if (expr === 'ball and stick' || expr === 'boule et baton') {
        result.representations.push('ballstick');
      } else if ((def.sel as any) === '__all_atoms__') {
        result.representations.push('allAtoms');
      } else if ((def.sel as any) === '__rainbow__') {
        result.properties.push('spectrum');
      } else {
        result.targets.push(def);
      }
      text = text.replace(expr, ' ');
    }
  }

  const tokens = text.split(/\s+/).filter(t => t.length > 0);
  const targetWords = getTargetWords();

  for (const token of tokens) {
    const clean = token.replace(/^l_|^d_|^n_/, '');
    if (!clean || clean.length < 2) continue;
    if (/^\d+$/.test(clean)) continue;
    if (NOISE.has(clean)) continue;

    if (AA.has(clean.toUpperCase()) && clean.length === 3) {
      result.residueNames.push(clean.toUpperCase());
      continue;
    }

    const actionMatch = fuzzyLookup(clean, ACTION_WORDS, 2);
    if (actionMatch) { result.actions.push(actionMatch.value); continue; }

    const colorMatch = fuzzyLookup(clean, COLOR_WORDS, 2);
    if (colorMatch) { result.colors.push(colorMatch.value); continue; }

    const targetMatch = fuzzyLookup(clean, Object.fromEntries(
      Object.entries(targetWords).map(([k,v]) => [k, v])
    ), 2);
    if (targetMatch) { result.targets.push(targetMatch.value as TargetDef); continue; }

    const repMatch = fuzzyLookup(clean, REP_WORDS, 2);
    if (repMatch) { result.representations.push(repMatch.value); continue; }

    const propMatch = fuzzyLookup(clean, PROPERTY_WORDS, 2);
    if (propMatch) { result.properties.push(propMatch.value); continue; }

    result.unknownWords.push(clean);
  }

  if (rangeMatch) {
    const s = parseInt(rangeMatch[1]), e = parseInt(rangeMatch[2]);
    if (s > 0 && e > 0 && e >= s) {
      const resi: number[] = [];
      for (let i = s; i <= e; i++) resi.push(i);
      result.targets.push({sel:{resi},label:`residues ${s}–${e}`,priority:12});
    }
  } else if (hasFirst && result.numbers.length >= 1) {
    const end = result.numbers[result.numbers.length - 1];
    const resi: number[] = [];
    for (let i = 1; i <= end; i++) resi.push(i);
    result.targets.push({sel:{resi},label:`residues 1–${end}`,priority:12});
  } else if (hasLast && result.numbers.length >= 1 && info) {
    const n = result.numbers[0];
    const maxR = Math.max(...info.sequence.map(s=>s.resi), 0);
    const resi: number[] = [];
    for (let i = Math.max(1, maxR-n+1); i <= maxR; i++) resi.push(i);
    result.targets.push({sel:{resi},label:`last ${n} residues`,priority:12});
  } else if (result.numbers.length === 1 && result.targets.length === 0) {
    result.targets.push({sel:{resi:result.numbers[0]},label:`residue ${result.numbers[0]}`,priority:8});
  }

  if (result.chains.length > 0 && result.targets.length === 0) {
    if (result.chains.length === 1) {
      result.targets.push({sel:{chain:result.chains[0]},label:`chain ${result.chains[0]}`,priority:11});
    } else {
      result.targets.push({sel:{chain:result.chains},label:`chains ${result.chains.join(',')}`,priority:11});
    }
  }

  if (result.residueNames.length > 0 && result.targets.filter(t=>t.priority>8).length === 0) {
    if (result.residueNames.length === 1) {
      result.targets.push({sel:{resn:result.residueNames[0]},label:`all ${result.residueNames[0]}`,priority:9});
    }
  }

  return result;
}