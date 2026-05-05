export interface ChatMsg {
  id: number;
  role: 'user' | 'bot' | 'info' | 'err';
  text: string;
}

export interface MolInfo {
  pdbId: string;
  hasProtein: boolean;
  hasDNA: boolean;
  hasRNA: boolean;
  hasLigand: boolean;
  hasWater: boolean;
  hasIons: boolean;
  chains: string[];
  ligandNames: string[];
  atomCount: number;
  residueCount: number;
  complexType: string;
  sequence: { chain: string; resi: number; resn: string; ss: string; b: number }[];
}

export interface DomainAnnotation {
  name: string;
  from: number;
  to: number;
  source: string;
  color: string;
  category: string;
}

export interface RCSBSearchResult {
  pdbId: string;
  title: string;
}

export interface TargetDef {
  sel: any;
  label: string;
  priority: number;
}

export interface ParsedEntities {
  actions: string[];
  colors: string[];
  targets: TargetDef[];
  representations: string[];
  properties: string[];
  numbers: number[];
  chains: string[];
  residueNames: string[];
  pdbId: string | null;
  hasNegation: boolean;
  hasOnly: boolean;
  hasAll: boolean;
  hasBy: boolean;
  zoomDir: 'in' | 'out' | null;
  rawText: string;
  unknownWords: string[];
}

export interface LegendItem {
  name: string;
  color: string;
  from: number;
  to: number;
  category: string;
}