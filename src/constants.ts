// ═══════════════════════════════════════════
//  RESIDUE SETS
// ═══════════════════════════════════════════
export const AA = new Set('ALA,ARG,ASN,ASP,CYS,GLN,GLU,GLY,HIS,ILE,LEU,LYS,MET,PHE,PRO,SER,THR,TRP,TYR,VAL,MSE,SEC,PYL'.split(','));
export const DNA_R = new Set('DA,DT,DG,DC,DU'.split(','));
export const RNA_R = new Set('A,U,G,C,RA,RU,RG,RC'.split(','));
export const WAT = new Set('HOH,WAT,H2O,TIP,SPC'.split(','));
export const IONS = new Set('NA,CL,MG,ZN,CA,FE,MN,CU,K,NI,CO,CD,SO4,PO4,ACT,GOL,EDO,DMS'.split(','));
export const HYDROPHOBIC = new Set('ALA,VAL,LEU,ILE,PRO,PHE,TRP,MET'.split(','));
export const POLAR = new Set('SER,THR,ASN,GLN,TYR,CYS'.split(','));
export const POS = new Set('ARG,LYS,HIS'.split(','));
export const NEG = new Set('ASP,GLU'.split(','));
export const AROMATIC = new Set('PHE,TYR,TRP,HIS'.split(','));
export const SMALL = new Set('GLY,ALA,SER,CYS,VAL,THR,PRO'.split(','));
export const LARGE = new Set('PHE,TYR,TRP,ARG,LYS,HIS,GLU,GLN'.split(','));

export const CHAIN_COL = ['#FF4136','#0074D9','#2ECC40','#FFDC00','#FF851B','#B10DC9','#39CCCC','#F012BE','#01FF70','#85144b'];

export const AA3to1: Record<string,string> = {
  ALA:'A',ARG:'R',ASN:'N',ASP:'D',CYS:'C',GLN:'Q',GLU:'E',GLY:'G',HIS:'H',
  ILE:'I',LEU:'L',LYS:'K',MET:'M',PHE:'F',PRO:'P',SER:'S',THR:'T',TRP:'W',
  TYR:'Y',VAL:'V',
};

// ═══════════════════════════════════════════
//  COLORS (FR + EN + common misspellings)
// ═══════════════════════════════════════════
export const COLORS: Record<string,string> = {
  red:'red',blue:'blue',green:'green',yellow:'yellow',orange:'orange',purple:'purple',
  magenta:'magenta',cyan:'cyan',white:'white',black:'black',gray:'gray',grey:'gray',
  pink:'pink',salmon:'salmon',lime:'lime',teal:'teal',gold:'gold',brown:'brown',
  coral:'coral',violet:'violet',navy:'navy',maroon:'maroon',skyblue:'skyblue',
  olive:'olive',silver:'silver',tan:'tan',crimson:'crimson',indigo:'indigo',
  turquoise:'turquoise',beige:'wheat',lavender:'lavender',plum:'plum',
  rouge:'red',bleu:'blue',vert:'green',jaune:'yellow',blanc:'white',
  noir:'black',gris:'gray',rose:'pink',saumon:'salmon',doré:'gold',
  brun:'brown',marron:'brown',corail:'coral',lilas:'violet',
  turquoise2:'turquoise',ivoire:'ivory',creme:'wheat',argent:'silver',
  rad:'red',rd:'red',ble:'blue',blu:'blue',grn:'green',gren:'green',
  yelow:'yellow',yello:'yellow',orang:'orange',purpl:'purple',
  roug:'red',blau:'blue',gree:'green',
};

export const DOMAIN_COLORS = [
  '#FF6B6B','#4ECDC4','#45B7D1','#96CEB4','#FFEAA7',
  '#DDA0DD','#98D8C8','#F7DC6F','#BB8FCE','#85C1E9',
];

export const SAMPLES = [
  {id:'1CRN',name:'Crambin',desc:'Small protein'},
  {id:'1UBQ',name:'Ubiquitin',desc:'Protein 76 res'},
  {id:'1BNA',name:'B-DNA',desc:'DNA duplex'},
  {id:'1EHZ',name:'tRNA Phe',desc:'Transfer RNA'},
  {id:'4HHB',name:'Hemoglobin',desc:'Prot-Prot tetramer'},
  {id:'6LU7',name:'SARS-CoV2 Mpro',desc:'Prot + Drug'},
  {id:'1BL0',name:'Homeodomain-DNA',desc:'Prot-DNA'},
  {id:'2HYY',name:'BACE1+Inhibitor',desc:'Prot-Drug'},
  {id:'6M0J',name:'Spike-ACE2',desc:'Prot-Prot'},
  {id:'1GID',name:'Ribosome frag',desc:'RNA-Protein'},
];