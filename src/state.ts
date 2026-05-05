import type { DomainAnnotation } from './types';

/**
 * Shared mutable state — singleton accessible from any module.
 * Replaces the module-level `let` variables of the monolith.
 */
const state = {
  // Viewer state
  lastSel: {} as any,
  lastColor: null as string | null,
  surfaces: [] as any[],

  // Legend callback (set by exec, used by resolver)
  _setLegendFn: null as ((items: any[]) => void) | null,

  // API / domain state
  currentUniprot: null as string | null,
  cachedFeatures: [] as DomainAnnotation[],
  cachedDomains: [] as DomainAnnotation[],
};

export default state;