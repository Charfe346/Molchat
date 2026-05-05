// ============================================================
//  3D Molecular Viewer Component (3Dmol.js)
// ============================================================

import { useEffect, useRef, useCallback, forwardRef, useImperativeHandle } from 'react';
import { MoleculeInfo, ViewerHandle } from '../types';
import { detectMoleculeInfo } from '../engine';

interface MolViewerProps {
  onMoleculeLoaded: (info: MoleculeInfo) => void;
  onAtomClick: (atom: any) => void;
  onAtomHover: (atom: any | null) => void;
}

const MolViewer = forwardRef<ViewerHandle, MolViewerProps>(
  ({ onMoleculeLoaded, onAtomClick, onAtomHover }, ref) => {

    const containerRef = useRef<HTMLDivElement>(null);
    const viewerRef = useRef<any>(null);
    const modelRef = useRef<any>(null);
    const molInfoRef = useRef<MoleculeInfo | null>(null);
    const surfacesRef = useRef<any[]>([]);

    // Expose viewer handle to parent
    useImperativeHandle(ref, () => ({
      get viewer() { return viewerRef.current; },
      get model() { return modelRef.current; },
      get molInfo() { return molInfoRef.current; },
      get surfaces() { return surfacesRef.current; },
      set surfaces(s: any[]) { surfacesRef.current = s; },
    }));

    // ── Initialize viewer ──
    useEffect(() => {
      const $3Dmol = window.$3Dmol;
      if (!$3Dmol || !containerRef.current) {
        // Wait for 3Dmol to load
        const interval = setInterval(() => {
          if (window.$3Dmol && containerRef.current) {
            clearInterval(interval);
            initViewer();
          }
        }, 100);
        return () => clearInterval(interval);
      } else {
        initViewer();
      }

      function initViewer() {
        const $3Dmol = window.$3Dmol;
        const viewer = $3Dmol.createViewer(containerRef.current!, {
          backgroundColor: '#0f0f1a',
          antialias: true,
          cartoonQuality: 8,
        });

        viewerRef.current = viewer;

        // Click handler
        viewer.setClickable({}, true, (atom: any) => {
          if (atom) onAtomClick(atom);
        });

        // Hover handler
        viewer.setHoverable(
          {}, true,
          (atom: any) => { if (atom) onAtomHover(atom); },
          () => { onAtomHover(null); }
        );

        // Handle resize
        const resizeObserver = new ResizeObserver(() => {
          viewer.resize();
          viewer.render();
        });
        if (containerRef.current) resizeObserver.observe(containerRef.current);

        return () => resizeObserver.disconnect();
      }
    }, []);

    return (
      <div
        ref={containerRef}
        style={{
          width: '100%',
          height: '100%',
          position: 'relative',
          borderRadius: 12,
          overflow: 'hidden',
        }}
      />
    );
  }
);

export default MolViewer;