// services/moleculeStructureService.ts — Tomorrow v4.32 (Day 36 — Phase 3 STEM Lab)
// Pure TypeScript 2D/3D Molecule Structure Engine (0 heavy WebGL libs, Node & Browser/WKWebView).
// Combines:
// 1. 12 offline 3D academic presets (realistic bond angles & lengths, 0ms).
// 2. Pure TS SMILES -> 2D molecular graph parser & layout engine (input-guarded <= 256 chars, <= 120 atoms).
// 3. PubChem 3D/2D conformer JSON parser & /api/proxy fetcher with RAM LRU Cache (<= 60 entries).
// 4. 3D Euler rotation + perspective + Painter's Algorithm SVG projection & clean standalone SVG export.

import { fetchViaEdgeProxy } from './edgeProxyService';
import { getElementByZ, findElementByQuery } from './periodicTableService';
import { VI_CHEM_NAME_MAP } from './pubchemService';

export interface MoleculeAtom {
  id: number;
  element: string;
  x: number;
  y: number;
  z: number;
  charge?: number;
}

export interface MoleculeBond {
  from: number; // atom id
  to: number;   // atom id
  order: 1 | 2 | 3 | 4; // 4 = aromatic
}

export type MoleculeSource =
  | 'LOCAL_3D_PRESET'
  | 'LOCAL_SMILES_2D'
  | 'PUBCHEM_3D'
  | 'PUBCHEM_2D';

export interface MoleculeStructure {
  name: string;
  formula: string;
  smiles?: string;
  cid?: number;
  iupacName?: string;
  molecularWeight?: number;
  atoms: MoleculeAtom[];
  bonds: MoleculeBond[];
  has3DCoords: boolean;
  source: MoleculeSource;
}

export interface SmilesParseResult {
  ok: boolean;
  structure?: MoleculeStructure;
  error?: string;
}

export interface ProjectedAtom {
  id: number;
  element: string;
  charge?: number;
  sx: number;
  sy: number;
  z: number;
  radius: number;
  color: string;
  strokeColor: string;
  textColor: string;
  showLabel: boolean;
  depthFactor: number; // 0..1 (1 = closest)
}

export interface ProjectedBond {
  from: number;
  to: number;
  order: 1 | 2 | 3 | 4;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  z: number;
  fromColor: string;
  toColor: string;
  width: number;
  depthFactor: number;
}

export interface ProjectedDrawItem {
  kind: 'atom' | 'bond';
  z: number;
  atom?: ProjectedAtom;
  bond?: ProjectedBond;
}

export interface MoleculeProjectionOptions {
  mode?: '2d' | '3d';
  rotX?: number;
  rotY?: number;
  zoom?: number;
  width?: number;
  height?: number;
  showHydrogens?: boolean;
  themeMode?: 'dark' | 'light';
}

export interface MoleculeProjectionResult {
  mode: '2d' | '3d';
  width: number;
  height: number;
  atoms: ProjectedAtom[];
  bonds: ProjectedBond[];
  drawList: ProjectedDrawItem[]; // Sorted by Painter's Algorithm (z ascending: far -> near)
  visibleElements: string[];
}

// ============================================================================
// 0. HELPER UTILITIES & CPK COLOR SYSTEM (EMBER MONOCHROME HARMONIZED)
// ============================================================================

function foldText(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

function centerAtoms(atoms: MoleculeAtom[]): MoleculeAtom[] {
  if (atoms.length === 0) return [];
  let sx = 0;
  let sy = 0;
  let sz = 0;
  for (const a of atoms) {
    sx += Number.isFinite(a.x) ? a.x : 0;
    sy += Number.isFinite(a.y) ? a.y : 0;
    sz += Number.isFinite(a.z) ? a.z : 0;
  }
  const cx = sx / atoms.length;
  const cy = sy / atoms.length;
  const cz = sz / atoms.length;
  return atoms.map((a) => ({
    ...a,
    x: Number(((Number.isFinite(a.x) ? a.x : 0) - cx).toFixed(4)),
    y: Number(((Number.isFinite(a.y) ? a.y : 0) - cy).toFixed(4)),
    z: Number(((Number.isFinite(a.z) ? a.z : 0) - cz).toFixed(4)),
  }));
}

export function getCpkColor(
  element: string,
  themeMode: 'dark' | 'light' = 'dark'
): { fill: string; stroke: string; text: string } {
  const isDark = themeMode === 'dark';
  const el = element || 'C';
  switch (el) {
    case 'C':
      return isDark
        ? { fill: '#52525B', stroke: '#A1A1AA', text: '#F4F4F5' }
        : { fill: '#3F3F46', stroke: '#18181B', text: '#FFFFFF' };
    case 'H':
      return isDark
        ? { fill: '#E4E4E7', stroke: '#A1A1AA', text: '#18181B' }
        : { fill: '#F4F4F5', stroke: '#71717A', text: '#18181B' };
    case 'O':
      return isDark
        ? { fill: '#DC4C46', stroke: '#F28B86', text: '#FFFFFF' }
        : { fill: '#C53030', stroke: '#9B2C2C', text: '#FFFFFF' };
    case 'N':
      return isDark
        ? { fill: '#4B7BEC', stroke: '#8AB4F8', text: '#FFFFFF' }
        : { fill: '#2B59C3', stroke: '#1E40AF', text: '#FFFFFF' };
    case 'S':
      return isDark
        ? { fill: '#D4A72C', stroke: '#F2D06B', text: '#18181B' }
        : { fill: '#B78A16', stroke: '#85610A', text: '#FFFFFF' };
    case 'P':
      return isDark
        ? { fill: '#D97736', stroke: '#F4A974', text: '#FFFFFF' }
        : { fill: '#C05621', stroke: '#9C4221', text: '#FFFFFF' };
    case 'Cl':
    case 'F':
      return isDark
        ? { fill: '#3FA36C', stroke: '#7BD3A2', text: '#FFFFFF' }
        : { fill: '#2F855A', stroke: '#22543D', text: '#FFFFFF' };
    case 'Br':
      return isDark
        ? { fill: '#A84B31', stroke: '#D67C63', text: '#FFFFFF' }
        : { fill: '#8C3B24', stroke: '#662817', text: '#FFFFFF' };
    case 'I':
      return isDark
        ? { fill: '#865FC5', stroke: '#B79CED', text: '#FFFFFF' }
        : { fill: '#6B46C1', stroke: '#553C9A', text: '#FFFFFF' };
    case 'Na':
    case 'K':
    case 'Li':
      return isDark
        ? { fill: '#8E7CC3', stroke: '#BDB0E0', text: '#FFFFFF' }
        : { fill: '#6D5CAE', stroke: '#4C3D87', text: '#FFFFFF' };
    default:
      return isDark
        ? { fill: '#71717A', stroke: '#D4D4D8', text: '#FFFFFF' }
        : { fill: '#64748B', stroke: '#334155', text: '#FFFFFF' };
  }
}

function getAtomBaseRadius(element: string): number {
  switch (element) {
    case 'H':
      return 0.62;
    case 'C':
    case 'N':
    case 'O':
    case 'F':
      return 1.0;
    case 'S':
    case 'P':
    case 'Cl':
    case 'Na':
    case 'K':
      return 1.18;
    case 'Br':
    case 'I':
    case 'Fe':
      return 1.26;
    default:
      return 1.06;
  }
}

function buildPreset(
  name: string,
  formula: string,
  smiles: string,
  cid: number,
  iupacName: string,
  molecularWeight: number,
  rawAtoms: Array<[number, string, number, number, number]>,
  rawBonds: Array<[number, number, 1 | 2 | 3 | 4]>
): MoleculeStructure {
  const atoms: MoleculeAtom[] = centerAtoms(
    rawAtoms.map(([id, element, x, y, z]) => ({ id, element, x, y, z }))
  );
  const bonds: MoleculeBond[] = rawBonds.map(([from, to, order]) => ({ from, to, order }));
  return Object.freeze({
    name,
    formula,
    smiles,
    cid,
    iupacName,
    molecularWeight,
    atoms,
    bonds,
    has3DCoords: true,
    source: 'LOCAL_3D_PRESET' as const,
  });
}

// ============================================================================
// 1. 12 OFFLINE 3D ACADEMIC PRESETS (REALISTIC BOND ANGLES & LENGTHS, 0ms)
// ============================================================================

export const LOCAL_3D_MOLECULES: Readonly<Record<string, MoleculeStructure>> = Object.freeze({
  water: buildPreset(
    'Nước (Water)',
    'H2O',
    'O',
    962,
    'oxidane',
    18.015,
    [
      [1, 'O', 0.0, 0.0, 0.0],
      [2, 'H', 0.757, 0.586, 0.0],
      [3, 'H', -0.757, 0.586, 0.0],
    ],
    [
      [1, 2, 1],
      [1, 3, 1],
    ]
  ),

  methane: buildPreset(
    'Metan (Methane)',
    'CH4',
    'C',
    297,
    'methane',
    16.043,
    [
      [1, 'C', 0.0, 0.0, 0.0],
      [2, 'H', 0.629, 0.629, 0.629],
      [3, 'H', -0.629, -0.629, 0.629],
      [4, 'H', -0.629, 0.629, -0.629],
      [5, 'H', 0.629, -0.629, -0.629],
    ],
    [
      [1, 2, 1],
      [1, 3, 1],
      [1, 4, 1],
      [1, 5, 1],
    ]
  ),

  ammonia: buildPreset(
    'Amoniac (Ammonia)',
    'NH3',
    'N',
    222,
    'azane',
    17.031,
    [
      [1, 'N', 0.0, 0.0, 0.115],
      [2, 'H', 0.0, 0.938, -0.268],
      [3, 'H', 0.812, -0.469, -0.268],
      [4, 'H', -0.812, -0.469, -0.268],
    ],
    [
      [1, 2, 1],
      [1, 3, 1],
      [1, 4, 1],
    ]
  ),

  co2: buildPreset(
    'Cacbon đioxit (CO₂)',
    'CO2',
    'O=C=O',
    280,
    'carbon dioxide',
    44.009,
    [
      [1, 'C', 0.0, 0.0, 0.0],
      [2, 'O', -1.163, 0.0, 0.0],
      [3, 'O', 1.163, 0.0, 0.0],
    ],
    [
      [1, 2, 2],
      [1, 3, 2],
    ]
  ),

  ethanol: buildPreset(
    'Etanol (Ethanol)',
    'C2H5OH',
    'CCO',
    702,
    'ethanol',
    46.069,
    [
      [1, 'C', -1.186, -0.231, 0.0],
      [2, 'C', 0.259, 0.228, 0.0],
      [3, 'O', 1.148, -0.884, 0.0],
      [4, 'H', -1.856, 0.631, 0.0],
      [5, 'H', -1.404, -0.834, 0.889],
      [6, 'H', -1.404, -0.834, -0.889],
      [7, 'H', 0.453, 0.842, 0.888],
      [8, 'H', 0.453, 0.842, -0.888],
      [9, 'H', 2.054, -0.556, 0.0],
    ],
    [
      [1, 2, 1],
      [2, 3, 1],
      [1, 4, 1],
      [1, 5, 1],
      [1, 6, 1],
      [2, 7, 1],
      [2, 8, 1],
      [3, 9, 1],
    ]
  ),

  benzene: buildPreset(
    'Benzen (Benzene)',
    'C6H6',
    'c1ccccc1',
    241,
    'benzene',
    78.114,
    [
      [1, 'C', 1.395, 0.0, 0.0],
      [2, 'C', 0.6975, 1.208, 0.0],
      [3, 'C', -0.6975, 1.208, 0.0],
      [4, 'C', -1.395, 0.0, 0.0],
      [5, 'C', -0.6975, -1.208, 0.0],
      [6, 'C', 0.6975, -1.208, 0.0],
      [7, 'H', 2.482, 0.0, 0.0],
      [8, 'H', 1.241, 2.149, 0.0],
      [9, 'H', -1.241, 2.149, 0.0],
      [10, 'H', -2.482, 0.0, 0.0],
      [11, 'H', -1.241, -2.149, 0.0],
      [12, 'H', 1.241, -2.149, 0.0],
    ],
    [
      [1, 2, 4],
      [2, 3, 4],
      [3, 4, 4],
      [4, 5, 4],
      [5, 6, 4],
      [6, 1, 4],
      [1, 7, 1],
      [2, 8, 1],
      [3, 9, 1],
      [4, 10, 1],
      [5, 11, 1],
      [6, 12, 1],
    ]
  ),

  acetic_acid: buildPreset(
    'Axit axetic (Acetic Acid)',
    'CH3COOH',
    'CC(=O)O',
    176,
    'acetic acid',
    60.052,
    [
      [1, 'C', -1.394, -0.055, 0.0],
      [2, 'C', 0.095, 0.129, 0.0],
      [3, 'O', 0.696, 1.186, 0.0],
      [4, 'O', 0.779, -1.047, 0.0],
      [5, 'H', -1.874, 0.922, 0.0],
      [6, 'H', -1.724, -0.608, 0.884],
      [7, 'H', -1.724, -0.608, -0.884],
      [8, 'H', 1.728, -0.858, 0.0],
    ],
    [
      [1, 2, 1],
      [2, 3, 2],
      [2, 4, 1],
      [1, 5, 1],
      [1, 6, 1],
      [1, 7, 1],
      [4, 8, 1],
    ]
  ),

  acetone: buildPreset(
    'Axeton (Acetone)',
    'C3H6O',
    'CC(=O)C',
    180,
    'propan-2-one',
    58.08,
    [
      [1, 'C', 0.0, 0.185, 0.0],
      [2, 'O', 0.0, 1.404, 0.0],
      [3, 'C', -1.287, -0.614, 0.0],
      [4, 'C', 1.287, -0.614, 0.0],
      [5, 'H', -2.142, 0.062, 0.0],
      [6, 'H', -1.345, -1.251, 0.887],
      [7, 'H', -1.345, -1.251, -0.887],
      [8, 'H', 2.142, 0.062, 0.0],
      [9, 'H', 1.345, -1.251, 0.887],
      [10, 'H', 1.345, -1.251, -0.887],
    ],
    [
      [1, 2, 2],
      [1, 3, 1],
      [1, 4, 1],
      [3, 5, 1],
      [3, 6, 1],
      [3, 7, 1],
      [4, 8, 1],
      [4, 9, 1],
      [4, 10, 1],
    ]
  ),

  sulfuric_acid: buildPreset(
    'Axit sunfuric (Sulfuric Acid)',
    'H2SO4',
    'OS(=O)(=O)O',
    1118,
    'sulfuric acid',
    98.079,
    [
      [1, 'S', 0.0, 0.0, 0.0],
      [2, 'O', 0.0, 1.21, 0.78],
      [3, 'O', 0.0, -1.21, 0.78],
      [4, 'O', 1.26, 0.0, -0.96],
      [5, 'O', -1.26, 0.0, -0.96],
      [6, 'H', 1.98, 0.42, -0.45],
      [7, 'H', -1.98, -0.42, -0.45],
    ],
    [
      [1, 2, 2],
      [1, 3, 2],
      [1, 4, 1],
      [1, 5, 1],
      [4, 6, 1],
      [5, 7, 1],
    ]
  ),

  glucose: buildPreset(
    'Glucozơ (β-D-Glucose)',
    'C6H12O6',
    'OC[C@H]1OC(O)[C@H](O)[C@@H](O)[C@@H]1O',
    5793,
    '(2R,3R,4S,5S,6R)-6-(hydroxymethyl)oxane-2,3,4,5-tetrol',
    180.156,
    [
      // Chair pyranose ring (C1-C2-C3-C4-C5-O5)
      [1, 'C', 1.38, -0.32, 0.24],   // C1
      [2, 'C', 0.68, -1.24, -0.75],  // C2
      [3, 'C', -0.78, -1.24, -0.33], // C3
      [4, 'C', -1.42, 0.14, -0.25],  // C4
      [5, 'C', -0.64, 0.99, 0.74],   // C5
      [6, 'O', 0.74, 0.94, 0.34],    // O5 ring oxygen
      // Substituents
      [7, 'O', 2.74, -0.26, -0.11],  // O1 (equatorial beta)
      [8, 'O', 1.31, -2.51, -0.78],  // O2
      [9, 'O', -1.48, -2.12, -1.21], // O3
      [10, 'O', -2.79, 0.08, 0.13],  // O4
      [11, 'C', -1.16, 2.42, 0.85],  // C6
      [12, 'O', -0.44, 3.18, 1.81],  // O6
      // Hydrogens (axial/hydroxyl)
      [13, 'H', 1.34, -0.68, 1.28],
      [14, 'H', 0.73, -0.84, -1.77],
      [15, 'H', -0.84, -1.65, 0.69],
      [16, 'H', -1.39, 0.56, -1.27],
      [17, 'H', -0.71, 0.56, 1.75],
      [18, 'H', 3.16, -1.08, 0.16],
      [19, 'H', 0.91, -3.02, -1.49],
      [20, 'H', -2.38, -2.14, -0.86],
      [21, 'H', -3.21, 0.94, 0.04],
      [22, 'H', -2.21, 2.44, 1.15],
      [23, 'H', -1.08, 2.91, -0.13],
      [24, 'H', -0.82, 4.06, 1.85],
    ],
    [
      [1, 2, 1], [2, 3, 1], [3, 4, 1], [4, 5, 1], [5, 6, 1], [6, 1, 1],
      [1, 7, 1], [2, 8, 1], [3, 9, 1], [4, 10, 1], [5, 11, 1], [11, 12, 1],
      [1, 13, 1], [2, 14, 1], [3, 15, 1], [4, 16, 1], [5, 17, 1],
      [7, 18, 1], [8, 19, 1], [9, 20, 1], [10, 21, 1],
      [11, 22, 1], [11, 23, 1], [12, 24, 1],
    ]
  ),

  aspirin: buildPreset(
    'Aspirin (Axit axetylsalixylic)',
    'C9H8O4',
    'CC(=O)Oc1ccccc1C(=O)O',
    2244,
    '2-acetyloxybenzoic acid',
    180.159,
    [
      // Benzene ring
      [1, 'C', -0.62, 1.24, 0.02],
      [2, 'C', 0.78, 1.22, 0.04],
      [3, 'C', 1.48, 0.01, 0.01],
      [4, 'C', 0.79, -1.21, -0.05],
      [5, 'C', -0.60, -1.19, -0.07],
      [6, 'C', -1.31, 0.02, -0.03],
      // Carboxyl group on C6
      [7, 'C', -2.81, 0.06, -0.05],
      [8, 'O', -3.45, 1.09, -0.18],
      [9, 'O', -3.42, -1.14, 0.08],
      // Acetoxy group on C1
      [10, 'O', -1.28, 2.46, 0.06],
      [11, 'C', -1.04, 3.24, 1.15],
      [12, 'O', -0.35, 2.86, 2.07],
      [13, 'C', -1.76, 4.56, 1.06],
      // Hydrogens
      [14, 'H', 1.32, 2.16, 0.08],
      [15, 'H', 2.56, 0.01, 0.03],
      [16, 'H', 1.34, -2.14, -0.08],
      [17, 'H', -1.15, -2.12, -0.12],
      [18, 'H', -4.38, -1.04, 0.06],
      [19, 'H', -1.55, 5.15, 1.95],
      [20, 'H', -2.84, 4.41, 0.99],
      [21, 'H', -1.43, 5.12, 0.18],
    ],
    [
      [1, 2, 4], [2, 3, 4], [3, 4, 4], [4, 5, 4], [5, 6, 4], [6, 1, 4],
      [6, 7, 1], [7, 8, 2], [7, 9, 1], [9, 18, 1],
      [1, 10, 1], [10, 11, 1], [11, 12, 2], [11, 13, 1],
      [2, 14, 1], [3, 15, 1], [4, 16, 1], [5, 17, 1],
      [13, 19, 1], [13, 20, 1], [13, 21, 1],
    ]
  ),

  caffeine: buildPreset(
    'Caffein (Caffeine)',
    'C8H10N4O2',
    'Cn1cnc2c1c(=O)n(C)c(=O)n2C',
    2519,
    '1,3,7-trimethylpurine-2,6-dione',
    194.194,
    [
      // Xanthine fused bicyclic core
      [1, 'N', -1.32, 0.88, 0.0],   // N1
      [2, 'C', -1.35, -0.52, 0.0],  // C2
      [3, 'N', -0.14, -1.18, 0.0],  // N3
      [4, 'C', 1.04, -0.49, 0.0],   // C4
      [5, 'C', 1.04, 0.89, 0.0],    // C5
      [6, 'C', -0.15, 1.63, 0.0],   // C6
      [7, 'N', 2.34, 1.32, 0.0],    // N7
      [8, 'C', 3.09, 0.19, 0.0],    // C8
      [9, 'N', 2.34, -0.92, 0.0],   // N9
      // Carbonyl oxygens
      [10, 'O', -2.41, -1.14, 0.0], // O2
      [11, 'O', -0.19, 2.86, 0.0],  // O6
      // Three methyl carbons
      [12, 'C', -2.62, 1.56, 0.0],  // CH3 on N1
      [13, 'C', -0.16, -2.65, 0.0], // CH3 on N3
      [14, 'C', 2.82, 2.70, 0.0],   // CH3 on N7
      // Hydrogens
      [15, 'H', 4.17, 0.19, 0.0],
      [16, 'H', -2.51, 2.64, 0.0],
      [17, 'H', -3.18, 1.25, 0.89],
      [18, 'H', -3.18, 1.25, -0.89],
      [19, 'H', 0.85, -3.05, 0.0],
      [20, 'H', -0.68, -3.01, 0.89],
      [21, 'H', -0.68, -3.01, -0.89],
      [22, 'H', 3.91, 2.73, 0.0],
      [23, 'H', 2.46, 3.22, 0.89],
      [24, 'H', 2.46, 3.22, -0.89],
    ],
    [
      [1, 2, 1], [2, 3, 1], [3, 4, 1], [4, 5, 2], [5, 6, 1], [6, 1, 1],
      [5, 7, 1], [7, 8, 1], [8, 9, 2], [9, 4, 1],
      [2, 10, 2], [6, 11, 2],
      [1, 12, 1], [3, 13, 1], [7, 14, 1],
      [8, 15, 1],
      [12, 16, 1], [12, 17, 1], [12, 18, 1],
      [13, 19, 1], [13, 20, 1], [13, 21, 1],
      [14, 22, 1], [14, 23, 1], [14, 24, 1],
    ]
  ),
});

export const PRESET_QUICK_CHIPS: ReadonlyArray<{ key: string; label: string }> = Object.freeze([
  { key: 'water', label: 'H2O' },
  { key: 'methane', label: 'CH4' },
  { key: 'benzene', label: 'Benzene' },
  { key: 'ethanol', label: 'Ethanol' },
  { key: 'aspirin', label: 'Aspirin' },
  { key: 'caffeine', label: 'Caffeine' },
]);

const MOLECULE_SYNONYM_MAP: Readonly<Record<string, string>> = Object.freeze({
  water: 'water',
  nuoc: 'water',
  h2o: 'water',
  oxidane: 'water',
  methane: 'methane',
  metan: 'methane',
  ch4: 'methane',
  ammonia: 'ammonia',
  amoniac: 'ammonia',
  nh3: 'ammonia',
  co2: 'co2',
  'carbon dioxide': 'co2',
  'cacbon dioxit': 'co2',
  'khi cacbonic': 'co2',
  ethanol: 'ethanol',
  etanol: 'ethanol',
  'ruou etylic': 'ethanol',
  'ancol etylic': 'ethanol',
  'con etylic': 'ethanol',
  c2h5oh: 'ethanol',
  c2h6o: 'ethanol',
  benzene: 'benzene',
  benzen: 'benzene',
  c6h6: 'benzene',
  'acetic acid': 'acetic_acid',
  'axit axetic': 'acetic_acid',
  'acid axetic': 'acetic_acid',
  'giam an': 'acetic_acid',
  ch3cooh: 'acetic_acid',
  c2h4o2: 'acetic_acid',
  acetone: 'acetone',
  axeton: 'acetone',
  c3h6o: 'acetone',
  ch3coch3: 'acetone',
  'sulfuric acid': 'sulfuric_acid',
  'axit sunfuric': 'sulfuric_acid',
  'acid sunfuric': 'sulfuric_acid',
  h2so4: 'sulfuric_acid',
  glucose: 'glucose',
  glucozo: 'glucose',
  'duong nho': 'glucose',
  c6h12o6: 'glucose',
  aspirin: 'aspirin',
  'axit axetylsalixylic': 'aspirin',
  'acetylsalicylic acid': 'aspirin',
  c9h8o4: 'aspirin',
  caffeine: 'caffeine',
  caffein: 'caffeine',
  cafein: 'caffeine',
  c8h10n4o2: 'caffeine',
});

export function resolveLocalMoleculePresetKey(queryOrKey: string): string | null {
  const folded = foldText(queryOrKey).replace(/[?"'“”‘’()]+/g, '').trim();
  if (!folded) return null;
  if (LOCAL_3D_MOLECULES[folded]) return folded;
  if (MOLECULE_SYNONYM_MAP[folded]) return MOLECULE_SYNONYM_MAP[folded];
  return null;
}

export function getLocalMoleculePreset(queryOrKey: string): MoleculeStructure | null {
  const key = resolveLocalMoleculePresetKey(queryOrKey);
  return key ? LOCAL_3D_MOLECULES[key] : null;
}

// ============================================================================
// 2. PURE TYPESCRIPT SMILES -> 2D MOLECULAR GRAPH PARSER & LAYOUT ENGINE
// ============================================================================

const MAX_SMILES_LENGTH = 256;
const MAX_SMILES_ATOMS = 120;
const ALLOWED_SMILES_CHARS = /^[A-Za-z0-9@+\-\[\]\(\)=#:$\\/.%]+$/;

interface ParsedSmilesAtom {
  id: number;
  element: string;
  aromatic: boolean;
  charge: number;
  explicitH: number | null;
  isBracket: boolean;
}

interface ParsedSmilesBond {
  from: number;
  to: number;
  order: 1 | 2 | 3 | 4;
}

const ORGANIC_DEFAULT_VALENCE: Readonly<Record<string, number[]>> = {
  B: [3],
  C: [4],
  N: [3, 5],
  O: [2],
  P: [3, 5],
  S: [2, 4, 6],
  F: [1],
  Cl: [1],
  Br: [1],
  I: [1],
};

function parseBracketAtom(inner: string): {
  ok: boolean;
  element?: string;
  aromatic?: boolean;
  charge?: number;
  explicitH?: number;
  error?: string;
} {
  let idx = 0;
  // Optional isotope digits
  while (idx < inner.length && /\d/.test(inner[idx])) idx++;

  if (idx >= inner.length) {
    return { ok: false, error: 'Khối ngoặc vuông SMILES trống nguyên tố.' };
  }

  let element = '';
  let aromatic = false;
  const ch = inner[idx];
  if (ch >= 'a' && ch <= 'z') {
    aromatic = true;
    const twoLower = inner.slice(idx, idx + 2);
    if (twoLower === 'se' || twoLower === 'as') {
      element = twoLower[0].toUpperCase() + twoLower[1];
      idx += 2;
    } else if ('bcnops'.includes(ch)) {
      element = ch.toUpperCase();
      idx += 1;
    } else {
      return { ok: false, error: `Nguyên tử thơm không hợp lệ trong SMILES: [${inner}]` };
    }
  } else if (ch >= 'A' && ch <= 'Z') {
    const nextCh = inner[idx + 1];
    if (nextCh && nextCh >= 'a' && nextCh <= 'z') {
      const sym2 = ch + nextCh;
      if (findElementByQuery(sym2)?.symbol === sym2) {
        element = sym2;
        idx += 2;
      } else {
        element = ch;
        idx += 1;
      }
    } else {
      element = ch;
      idx += 1;
    }
    if (findElementByQuery(element)?.symbol !== element) {
      return { ok: false, error: `Ký hiệu nguyên tố không hợp lệ trong SMILES: ${element}` };
    }
  } else {
    return { ok: false, error: `Cú pháp nguyên tử SMILES không hợp lệ: [${inner}]` };
  }

  // Optional chirality @ or @@
  while (idx < inner.length && inner[idx] === '@') idx++;

  // Optional explicit hydrogens H or H<digit>
  let explicitH = 0;
  if (idx < inner.length && inner[idx] === 'H') {
    idx++;
    let hDigits = '';
    while (idx < inner.length && /\d/.test(inner[idx])) {
      hDigits += inner[idx++];
    }
    explicitH = hDigits ? parseInt(hDigits, 10) : 1;
  }

  // Optional formal charge: +, -, +2, -2, ++, --
  let charge = 0;
  if (idx < inner.length && (inner[idx] === '+' || inner[idx] === '-')) {
    const sign = inner[idx] === '+' ? 1 : -1;
    idx++;
    let cDigits = '';
    while (idx < inner.length && /\d/.test(inner[idx])) {
      cDigits += inner[idx++];
    }
    if (cDigits) {
      charge = sign * parseInt(cDigits, 10);
    } else {
      let extra = 1;
      while (idx < inner.length && inner[idx] === (sign > 0 ? '+' : '-')) {
        extra++;
        idx++;
      }
      charge = sign * extra;
    }
  }

  // Optional atom class :digits
  if (idx < inner.length && inner[idx] === ':') {
    idx++;
    while (idx < inner.length && /\d/.test(inner[idx])) idx++;
  }

  if (idx !== inner.length) {
    return { ok: false, error: `Ký tự thừa trong khối ngoặc SMILES: [${inner}]` };
  }

  return { ok: true, element, aromatic, charge, explicitH };
}

function computeFormulaFromSmiles(atoms: ParsedSmilesAtom[], bonds: ParsedSmilesBond[]): {
  formula: string;
  molecularWeight: number;
} {
  const counts: Record<string, number> = {};
  const bondSum = new Map<number, number>();
  for (const b of bonds) {
    const w = b.order === 4 ? 1.5 : b.order;
    bondSum.set(b.from, (bondSum.get(b.from) || 0) + w);
    bondSum.set(b.to, (bondSum.get(b.to) || 0) + w);
  }

  for (const a of atoms) {
    counts[a.element] = (counts[a.element] || 0) + 1;
    if (a.isBracket) {
      if ((a.explicitH || 0) > 0) {
        counts.H = (counts.H || 0) + (a.explicitH || 0);
      }
    } else {
      const valences = ORGANIC_DEFAULT_VALENCE[a.element];
      if (valences) {
        const used = Math.ceil(bondSum.get(a.id) || 0);
        const target = valences.find((v) => v >= used) ?? valences[valences.length - 1];
        const impH = Math.max(0, target - used);
        if (impH > 0) counts.H = (counts.H || 0) + impH;
      }
    }
  }

  // Hill system: C first, then H, then alphabetical
  const keys = Object.keys(counts).filter((k) => counts[k] > 0);
  const ordered: string[] = [];
  if (counts.C) {
    ordered.push('C');
    if (counts.H) ordered.push('H');
    for (const k of keys.sort()) {
      if (k !== 'C' && k !== 'H') ordered.push(k);
    }
  } else {
    ordered.push(...keys.sort());
  }

  let formula = '';
  let mw = 0;
  for (const sym of ordered) {
    const cnt = counts[sym];
    formula += cnt > 1 ? `${sym}${cnt}` : sym;
    const el = findElementByQuery(sym);
    if (el) mw += el.atomicMass * cnt;
  }

  return {
    formula: formula || 'Unknown',
    molecularWeight: Math.round(mw * 1000) / 1000,
  };
}

/**
 * Finds simple small rings (size 3..8) using BFS shortest-path cycle detection for each non-tree edge.
 */
function findSmallRings(
  atomIds: number[],
  adj: Map<number, Array<{ to: number; order: 1 | 2 | 3 | 4 }>>
): number[][] {
  const rings: number[][] = [];
  const seenKeys = new Set<string>();
  const visited = new Set<number>();
  const parent = new Map<number, number>();
  const backEdges: Array<[number, number]> = [];

  for (const start of atomIds) {
    if (visited.has(start)) continue;
    const stack: number[] = [start];
    visited.add(start);
    parent.set(start, -1);

    while (stack.length > 0) {
      const u = stack.pop()!;
      for (const nb of adj.get(u) || []) {
        if (!visited.has(nb.to)) {
          visited.add(nb.to);
          parent.set(nb.to, u);
          stack.push(nb.to);
        } else if (parent.get(u) !== nb.to && u < nb.to) {
          backEdges.push([u, nb.to]);
        }
      }
    }
  }

  for (const [u, v] of backEdges) {
    // Shortest path between u and v without direct edge (u, v)
    const queue: number[] = [u];
    const prev = new Map<number, number>([[u, -1]]);
    let found = false;
    while (queue.length > 0 && !found) {
      const cur = queue.shift()!;
      for (const nb of adj.get(cur) || []) {
        if ((cur === u && nb.to === v) || (cur === v && nb.to === u)) continue;
        if (!prev.has(nb.to)) {
          prev.set(nb.to, cur);
          if (nb.to === v) {
            found = true;
            break;
          }
          queue.push(nb.to);
        }
      }
    }
    if (found) {
      const cycle: number[] = [];
      let cur: number | undefined = v;
      while (cur !== undefined && cur !== -1) {
        cycle.push(cur);
        cur = prev.get(cur);
      }
      if (cycle.length >= 3 && cycle.length <= 8) {
        const key = [...cycle].sort((a, b) => a - b).join(',');
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          rings.push(cycle);
        }
      }
    }
  }

  return rings.sort((a, b) => b.length - a.length);
}

/**
 * Generates clean 2D coordinates (z = 0) for a molecular graph:
 * - Regular polygon layout for 3..8-membered rings (crisp benzene/heterocycles)
 * - 120° alternating chain layout and 180° around triple bonds
 * - Disconnected component horizontal separation (e.g. [Na+].[Cl-])
 * - Light non-bonded overlap repulsion (<= 12 iterations) + centroid centering
 */
function layout2DCoordinates(
  atoms: ParsedSmilesAtom[],
  bonds: ParsedSmilesBond[]
): MoleculeAtom[] {
  const BOND_LEN = 1.5;
  const adj = new Map<number, Array<{ to: number; order: 1 | 2 | 3 | 4 }>>();
  for (const a of atoms) adj.set(a.id, []);
  for (const b of bonds) {
    adj.get(b.from)?.push({ to: b.to, order: b.order });
    adj.get(b.to)?.push({ to: b.from, order: b.order });
  }

  // Split into connected components
  const visitedComp = new Set<number>();
  const components: number[][] = [];
  for (const a of atoms) {
    if (visitedComp.has(a.id)) continue;
    const comp: number[] = [];
    const q: number[] = [a.id];
    visitedComp.add(a.id);
    while (q.length > 0) {
      const u = q.shift()!;
      comp.push(u);
      for (const nb of adj.get(u) || []) {
        if (!visitedComp.has(nb.to)) {
          visitedComp.add(nb.to);
          q.push(nb.to);
        }
      }
    }
    components.push(comp);
  }

  const pos = new Map<number, { x: number; y: number }>();
  let componentOffsetX = 0;

  for (const comp of components) {
    const compSet = new Set(comp);
    const placed = new Set<number>();
    const rings = findSmallRings(comp, adj);

    // 1. Place primary ring first if component contains rings
    if (rings.length > 0) {
      const firstRing = rings[0];
      const n = firstRing.length;
      const radius = BOND_LEN / (2 * Math.sin(Math.PI / n));
      for (let i = 0; i < n; i++) {
        const angle = (2 * Math.PI * i) / n - Math.PI / 2;
        pos.set(firstRing[i], {
          x: radius * Math.cos(angle),
          y: radius * Math.sin(angle),
        });
        placed.add(firstRing[i]);
      }

      // Place additional fused/spiro rings sharing >= 2 placed atoms
      for (let pass = 0; pass < rings.length; pass++) {
        for (const ring of rings.slice(1)) {
          const unplaced = ring.filter((id) => !placed.has(id));
          if (unplaced.length === 0) continue;
          const shared = ring.filter((id) => placed.has(id));
          if (shared.length >= 2) {
            // Find two consecutive placed atoms along the ring
            let idxA = -1;
            let idxB = -1;
            for (let i = 0; i < ring.length; i++) {
              const next = (i + 1) % ring.length;
              if (placed.has(ring[i]) && placed.has(ring[next])) {
                idxA = i;
                idxB = next;
                break;
              }
            }
            if (idxA !== -1 && idxB !== -1) {
              const pA = pos.get(ring[idxA])!;
              const pB = pos.get(ring[idxB])!;
              const mx = (pA.x + pB.x) / 2;
              const my = (pA.y + pB.y) / 2;
              const dx = pB.x - pA.x;
              const dy = pB.y - pA.y;
              const edgeLen = Math.hypot(dx, dy) || BOND_LEN;
              const n = ring.length;
              const apothem = (edgeLen / 2) / Math.tan(Math.PI / n);
              // Pick outward normal away from existing placed centroid
              let cx = 0;
              let cy = 0;
              for (const pid of placed) {
                cx += pos.get(pid)!.x;
                cy += pos.get(pid)!.y;
              }
              cx /= placed.size;
              cy /= placed.size;
              let nx = -dy / edgeLen;
              let ny = dx / edgeLen;
              if ((mx + nx * apothem - cx) ** 2 + (my + ny * apothem - cy) ** 2 <
                  (mx - nx * apothem - cx) ** 2 + (my - ny * apothem - cy) ** 2) {
                nx = -nx;
                ny = -ny;
              }
              const rCenterX = mx + nx * apothem;
              const rCenterY = my + ny * apothem;
              const rRadius = Math.hypot(pA.x - rCenterX, pA.y - rCenterY) || BOND_LEN;
              const aAngle = Math.atan2(pA.y - rCenterY, pA.x - rCenterX);
              const bAngle = Math.atan2(pB.y - rCenterY, pB.x - rCenterX);
              let stepAngle = bAngle - aAngle;
              while (stepAngle > Math.PI) stepAngle -= 2 * Math.PI;
              while (stepAngle < -Math.PI) stepAngle += 2 * Math.PI;
              const dir = stepAngle >= 0 ? 1 : -1;
              const deltaTheta = (dir * 2 * Math.PI) / n;

              for (let k = 1; k < n; k++) {
                const ri = (idxA + k) % n;
                if (!placed.has(ring[ri])) {
                  const theta = aAngle + k * deltaTheta;
                  pos.set(ring[ri], {
                    x: rCenterX + rRadius * Math.cos(theta),
                    y: rCenterY + rRadius * Math.sin(theta),
                  });
                  placed.add(ring[ri]);
                }
              }
            }
          }
        }
      }
    }

    // 2. BFS placement for remaining chain / substituent atoms
    if (placed.size === 0) {
      pos.set(comp[0], { x: 0, y: 0 });
      placed.add(comp[0]);
    }

    const queue: number[] = Array.from(placed);
    const parentAngle = new Map<number, number>();
    let zigSign = 1;

    while (queue.length > 0) {
      const u = queue.shift()!;
      const pU = pos.get(u)!;
      const neighbors = adj.get(u) || [];
      const placedNbs = neighbors.filter((nb) => placed.has(nb.to));
      const unplacedNbs = neighbors.filter((nb) => !placed.has(nb.to));
      if (unplacedNbs.length === 0) continue;

      // Determine base outgoing direction opposite to existing placed neighbors
      let baseAngle = parentAngle.get(u) ?? 0;
      if (placedNbs.length > 0) {
        let vx = 0;
        let vy = 0;
        for (const pnb of placedNbs) {
          const pN = pos.get(pnb.to)!;
          const d = Math.hypot(pN.x - pU.x, pN.y - pU.y) || 1;
          vx += (pN.x - pU.x) / d;
          vy += (pN.y - pU.y) / d;
        }
        baseAngle = Math.atan2(-vy, -vx);
      }

      const hasTripleAtU = neighbors.some((nb) => nb.order === 3);

      unplacedNbs.forEach((nb, idx) => {
        let angle: number;
        if (hasTripleAtU || nb.order === 3) {
          angle = placedNbs.length > 0 ? baseAngle : 0;
        } else if (placedNbs.length === 0) {
          // Root atom of a chain
          if (unplacedNbs.length === 1) {
            angle = Math.PI / 6; // 30°
          } else {
            angle = -Math.PI / 6 + (idx * 2 * Math.PI) / unplacedNbs.length;
          }
        } else if (placedNbs.length === 1 && unplacedNbs.length === 1) {
          // Alternating 120° zigzag chain
          const offset = (zigSign * Math.PI) / 3; // ±60° from straight continuation = 120° bond angle
          zigSign = -zigSign;
          angle = baseAngle + offset;
        } else if (unplacedNbs.length === 1) {
          angle = baseAngle;
        } else {
          // Spread multiple branches symmetrically around baseAngle
          const spread = unplacedNbs.length === 2 ? (2 * Math.PI) / 3 : Math.PI;
          const startA = baseAngle - spread / 2;
          angle = startA + (spread * idx) / (unplacedNbs.length - 1);
        }

        pos.set(nb.to, {
          x: pU.x + BOND_LEN * Math.cos(angle),
          y: pU.y + BOND_LEN * Math.sin(angle),
        });
        placed.add(nb.to);
        parentAngle.set(nb.to, angle);
        queue.push(nb.to);
      });
    }

    // 3. Light non-bonded overlap repulsion (<= 12 iterations) within component
    const bondedSet = new Set<string>();
    for (const b of bonds) {
      bondedSet.add(`${Math.min(b.from, b.to)}:${Math.max(b.from, b.to)}`);
    }
    const MIN_DIST = 0.95;
    for (let iter = 0; iter < 12; iter++) {
      let moved = false;
      for (let i = 0; i < comp.length; i++) {
        for (let j = i + 1; j < comp.length; j++) {
          const aId = comp[i];
          const bId = comp[j];
          if (bondedSet.has(`${Math.min(aId, bId)}:${Math.max(aId, bId)}`)) continue;
          const pA = pos.get(aId)!;
          const pB = pos.get(bId)!;
          let dx = pB.x - pA.x;
          let dy = pB.y - pA.y;
          let dist = Math.hypot(dx, dy);
          if (dist < MIN_DIST) {
            if (dist < 1e-4) {
              dx = 0.05;
              dy = 0.05;
              dist = Math.hypot(dx, dy);
            }
            const push = (MIN_DIST - dist) * 0.35;
            const ux = dx / dist;
            const uy = dy / dist;
            pA.x -= ux * push;
            pA.y -= uy * push;
            pB.x += ux * push;
            pB.y += uy * push;
            moved = true;
          }
        }
      }
      if (!moved) break;
    }

    // 4. Offset disconnected components side-by-side cleanly
    let minX = Infinity;
    let maxX = -Infinity;
    let avgY = 0;
    for (const id of compSet) {
      const p = pos.get(id)!;
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      avgY += p.y;
    }
    avgY /= comp.length;
    const shiftX = componentOffsetX - minX;
    for (const id of compSet) {
      const p = pos.get(id)!;
      p.x += shiftX;
      p.y -= avgY;
    }
    componentOffsetX += Math.max(0.8, maxX - minX) + 2.4;
  }

  const rawAtoms: MoleculeAtom[] = atoms.map((a) => {
    const p = pos.get(a.id) || { x: 0, y: 0 };
    return {
      id: a.id,
      element: a.element,
      x: Number.isFinite(p.x) ? p.x : 0,
      y: Number.isFinite(p.y) ? p.y : 0,
      z: 0,
      charge: a.charge !== 0 ? a.charge : undefined,
    };
  });

  return centerAtoms(rawAtoms);
}

/**
 * Pure TypeScript SMILES -> 2D Molecular Graph parser.
 * Strictly guarded (length <= 256, atoms <= 120, valid SMILES alphabet), never throws.
 */
export function parseSmilesTo2DGraph(smiles: string, displayName?: string): SmilesParseResult {
  const cleaned = (smiles || '').trim();
  if (!cleaned) {
    return { ok: false, error: 'Chuỗi SMILES không được để trống.' };
  }
  if (cleaned.length > MAX_SMILES_LENGTH) {
    return {
      ok: false,
      error: `Chuỗi SMILES vượt giới hạn an toàn (${MAX_SMILES_LENGTH} ký tự).`,
    };
  }
  if (!ALLOWED_SMILES_CHARS.test(cleaned)) {
    return {
      ok: false,
      error: 'Chuỗi SMILES chứa ký tự không hợp lệ.',
    };
  }

  const atoms: ParsedSmilesAtom[] = [];
  const bonds: ParsedSmilesBond[] = [];
  const branchStack: Array<number | null> = [];
  const ringOpen = new Map<number, { atomId: number; order: 1 | 2 | 3 | 4 | null }>();

  let prevAtomId: number | null = null;
  let pendingBondOrder: 1 | 2 | 3 | 4 | null = null;
  let i = 0;

  while (i < cleaned.length) {
    const ch = cleaned[i];

    // Disconnect (salt / multiple components)
    if (ch === '.') {
      if (pendingBondOrder !== null) {
        return { ok: false, error: 'Liên kết không hợp lệ trước dấu tách phân tử ".".' };
      }
      prevAtomId = null;
      i++;
      continue;
    }

    // Branch open
    if (ch === '(') {
      if (prevAtomId === null) {
        return { ok: false, error: 'Dấu mở nhánh "(" không có nguyên tử gốc phía trước.' };
      }
      branchStack.push(prevAtomId);
      i++;
      continue;
    }

    // Branch close
    if (ch === ')') {
      if (branchStack.length === 0) {
        return { ok: false, error: 'Dấu đóng nhánh ")" không khớp với "(".' };
      }
      if (pendingBondOrder !== null) {
        return { ok: false, error: 'Liên kết lơ lửng trước dấu đóng nhánh ")".' };
      }
      prevAtomId = branchStack.pop() ?? null;
      i++;
      continue;
    }

    // Bond symbols
    if (ch === '-' || ch === '=' || ch === '#' || ch === ':' || ch === '/' || ch === '\\') {
      if (prevAtomId === null) {
        return { ok: false, error: `Ký hiệu liên kết "${ch}" đứng đầu không hợp lệ.` };
      }
      pendingBondOrder =
        ch === '=' ? 2 : ch === '#' ? 3 : ch === ':' ? 4 : 1;
      i++;
      continue;
    }

    // Ring closure digits: 1..9 or %10..%99
    if ((ch >= '0' && ch <= '9') || ch === '%') {
      if (prevAtomId === null) {
        return { ok: false, error: 'Số đóng vòng SMILES không có nguyên tử phía trước.' };
      }
      let ringNum = -1;
      if (ch === '%') {
        const two = cleaned.slice(i + 1, i + 3);
        if (!/^\d{2}$/.test(two)) {
          return { ok: false, error: 'Số đóng vòng %NN không hợp lệ.' };
        }
        ringNum = parseInt(two, 10);
        i += 3;
      } else {
        ringNum = parseInt(ch, 10);
        i++;
      }

      const openInfo = ringOpen.get(ringNum);
      if (!openInfo) {
        ringOpen.set(ringNum, { atomId: prevAtomId, order: pendingBondOrder });
      } else {
        if (openInfo.atomId === prevAtomId) {
          return { ok: false, error: 'Vòng SMILES tự nối vào chính một nguyên tử.' };
        }
        const a1 = atoms[openInfo.atomId - 1];
        const a2 = atoms[prevAtomId - 1];
        const order: 1 | 2 | 3 | 4 =
          pendingBondOrder ?? openInfo.order ?? (a1.aromatic && a2.aromatic ? 4 : 1);
        bonds.push({ from: openInfo.atomId, to: prevAtomId, order });
        ringOpen.delete(ringNum);
      }
      pendingBondOrder = null;
      continue;
    }

    // Bracket atom [...]
    let newAtom: ParsedSmilesAtom | null = null;
    if (ch === '[') {
      const closeIdx = cleaned.indexOf(']', i + 1);
      if (closeIdx === -1) {
        return { ok: false, error: 'Thiếu dấu đóng ngoặc vuông "]" trong SMILES.' };
      }
      const inner = cleaned.slice(i + 1, closeIdx);
      const parsed = parseBracketAtom(inner);
      if (!parsed.ok || !parsed.element) {
        return { ok: false, error: parsed.error || 'Khối ngoặc SMILES không hợp lệ.' };
      }
      newAtom = {
        id: atoms.length + 1,
        element: parsed.element,
        aromatic: Boolean(parsed.aromatic),
        charge: parsed.charge || 0,
        explicitH: parsed.explicitH ?? 0,
        isBracket: true,
      };
      i = closeIdx + 1;
    } else if (ch >= 'a' && ch <= 'z') {
      // Lowercase aromatic organic atom
      if (!'bcnops'.includes(ch)) {
        return { ok: false, error: `Ký tự nguyên tử thường không hợp lệ trong SMILES: "${ch}"` };
      }
      newAtom = {
        id: atoms.length + 1,
        element: ch.toUpperCase(),
        aromatic: true,
        charge: 0,
        explicitH: null,
        isBracket: false,
      };
      i++;
    } else if (ch >= 'A' && ch <= 'Z') {
      // Organic subset: Cl, Br before C, B, N, O, P, S, F, I
      const two = cleaned.slice(i, i + 2);
      if (two === 'Cl' || two === 'Br') {
        newAtom = {
          id: atoms.length + 1,
          element: two,
          aromatic: false,
          charge: 0,
          explicitH: null,
          isBracket: false,
        };
        i += 2;
      } else if ('BCNOPSF I'.replace(' ', '').includes(ch)) {
        newAtom = {
          id: atoms.length + 1,
          element: ch,
          aromatic: false,
          charge: 0,
          explicitH: null,
          isBracket: false,
        };
        i++;
      } else {
        return {
          ok: false,
          error: `Nguyên tố "${ch}" ngoài tập hữu cơ phải đặt trong ngoặc vuông [${ch}].`,
        };
      }
    } else {
      return { ok: false, error: `Token SMILES không nhận diện được tại vị trí ${i}: "${ch}"` };
    }

    if (atoms.length >= MAX_SMILES_ATOMS) {
      return {
        ok: false,
        error: `Phân tử vượt giới hạn an toàn (${MAX_SMILES_ATOMS} nguyên tử nặng).`,
      };
    }

    atoms.push(newAtom);

    if (prevAtomId !== null) {
      const prevAtom = atoms[prevAtomId - 1];
      const order: 1 | 2 | 3 | 4 =
        pendingBondOrder ?? (prevAtom.aromatic && newAtom.aromatic ? 4 : 1);
      bonds.push({ from: prevAtomId, to: newAtom.id, order });
    }

    prevAtomId = newAtom.id;
    pendingBondOrder = null;
  }

  if (atoms.length === 0) {
    return { ok: false, error: 'Không tìm thấy nguyên tử nào trong chuỗi SMILES.' };
  }
  if (branchStack.length > 0) {
    return { ok: false, error: 'Thiếu dấu đóng nhánh ")" trong SMILES.' };
  }
  if (ringOpen.size > 0) {
    return {
      ok: false,
      error: `Vòng số ${Array.from(ringOpen.keys()).join(', ')} chưa được khép trong SMILES.`,
    };
  }
  if (pendingBondOrder !== null) {
    return { ok: false, error: 'Ký hiệu liên kết lơ lửng ở cuối chuỗi SMILES.' };
  }

  const laidOutAtoms = layout2DCoordinates(atoms, bonds);
  const { formula, molecularWeight } = computeFormulaFromSmiles(atoms, bonds);

  return {
    ok: true,
    structure: {
      name: displayName || `SMILES: ${cleaned}`,
      formula,
      smiles: cleaned,
      molecularWeight,
      atoms: laidOutAtoms,
      bonds: bonds.map((b) => ({ ...b })),
      has3DCoords: false,
      source: 'LOCAL_SMILES_2D',
    },
  };
}

// ============================================================================
// 3. PUBCHEM 3D/2D CONFORMER JSON PARSER & /api/proxy FETCHER + RAM LRU CACHE
// ============================================================================

interface RawPubChemCompound {
  id?: { id?: { cid?: number } };
  atoms?: {
    aid?: number[];
    element?: number[];
    charge?: Array<{ aid: number; value: number }>;
  };
  bonds?: {
    aid1?: number[];
    aid2?: number[];
    order?: number[];
  };
  coords?: Array<{
    aid?: number[];
    conformers?: Array<{
      x?: number[];
      y?: number[];
      z?: number[];
    }>;
  }>;
  props?: Array<{
    urn?: { label?: string; name?: string };
    value?: { sval?: string; fval?: number };
  }>;
}

interface RawPubChemRecordPayload {
  PC_Compounds?: RawPubChemCompound[];
}

export interface PubChemConformerFallbackMeta {
  name?: string;
  formula?: string;
  smiles?: string;
  cid?: number;
  iupacName?: string;
  molecularWeight?: number;
}

/**
 * Pure parser for PubChem PUG-REST record JSON (`PC_Compounds[0]`), supporting both 3D & 2D conformers.
 * Maps atomic numbers via periodicTableService and centers coordinates around (0, 0, 0).
 */
export function parsePubChemConformerJson(
  rawJson: unknown,
  fallbackMeta: PubChemConformerFallbackMeta = {}
): MoleculeStructure | null {
  const payload = rawJson as RawPubChemRecordPayload | null | undefined;
  const comp = payload?.PC_Compounds?.[0];
  if (!comp?.atoms?.aid || !comp.atoms.element || !comp.coords?.[0]?.conformers?.[0]) {
    return null;
  }

  const aids = comp.atoms.aid;
  const elements = comp.atoms.element;
  const conf = comp.coords[0].conformers[0];
  const coordAids = comp.coords[0].aid || aids;
  const xs = conf.x || [];
  const ys = conf.y || [];
  const zs = conf.z || [];

  if (aids.length === 0 || aids.length !== elements.length || xs.length < aids.length || ys.length < aids.length) {
    return null;
  }

  // Check if real 3D coordinates exist
  const hasZArray = Array.isArray(zs) && zs.length >= aids.length;
  const hasNonZeroZ = hasZArray && zs.some((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) > 1e-4);

  const coordByAid = new Map<number, { x: number; y: number; z: number }>();
  for (let i = 0; i < coordAids.length; i++) {
    coordByAid.set(coordAids[i], {
      x: Number.isFinite(xs[i]) ? xs[i] : 0,
      y: Number.isFinite(ys[i]) ? ys[i] : 0,
      z: hasZArray && Number.isFinite(zs[i]) ? zs[i] : 0,
    });
  }

  const chargeByAid = new Map<number, number>();
  for (const ch of comp.atoms.charge || []) {
    if (typeof ch.aid === 'number' && typeof ch.value === 'number' && ch.value !== 0) {
      chargeByAid.set(ch.aid, ch.value);
    }
  }

  const rawAtoms: MoleculeAtom[] = [];
  const atomCount: Record<string, number> = {};
  let calcMw = 0;

  for (let i = 0; i < aids.length; i++) {
    const aid = aids[i];
    const zNum = elements[i];
    const elInfo = getElementByZ(zNum);
    const sym = elInfo?.symbol || 'C';
    const c = coordByAid.get(aid) || { x: 0, y: 0, z: 0 };
    rawAtoms.push({
      id: aid,
      element: sym,
      x: c.x,
      y: c.y,
      z: hasNonZeroZ ? c.z : 0,
      charge: chargeByAid.get(aid),
    });
    atomCount[sym] = (atomCount[sym] || 0) + 1;
    if (elInfo) calcMw += elInfo.atomicMass;
  }

  const bonds: MoleculeBond[] = [];
  const aid1 = comp.bonds?.aid1 || [];
  const aid2 = comp.bonds?.aid2 || [];
  const orders = comp.bonds?.order || [];
  for (let i = 0; i < aid1.length && i < aid2.length; i++) {
    const rawOrder = orders[i] ?? 1;
    const mappedOrder: 1 | 2 | 3 | 4 =
      rawOrder === 2 ? 2 : rawOrder === 3 ? 3 : rawOrder === 4 ? 4 : 1;
    bonds.push({
      from: aid1[i],
      to: aid2[i],
      order: mappedOrder,
    });
  }

  // Extract optional props (Formula, IUPAC, SMILES, Molecular Weight)
  let extractedFormula = fallbackMeta.formula || '';
  let extractedIupac = fallbackMeta.iupacName;
  let extractedSmiles = fallbackMeta.smiles;
  let extractedMw = fallbackMeta.molecularWeight;

  for (const p of comp.props || []) {
    const label = p.urn?.label || '';
    const pname = p.urn?.name || '';
    if (label === 'Molecular Formula' && p.value?.sval && !extractedFormula) {
      extractedFormula = p.value.sval;
    } else if (label === 'IUPAC Name' && pname === 'Preferred' && p.value?.sval && !extractedIupac) {
      extractedIupac = p.value.sval;
    } else if (label === 'SMILES' && (pname === 'Canonical' || pname === 'Connectivity') && p.value?.sval && !extractedSmiles) {
      extractedSmiles = p.value.sval;
    } else if (label === 'Molecular Weight' && !extractedMw) {
      const val = p.value?.fval ?? (p.value?.sval ? Number(p.value.sval) : undefined);
      if (typeof val === 'number' && Number.isFinite(val)) extractedMw = val;
    }
  }

  if (!extractedFormula) {
    const keys = Object.keys(atomCount);
    const ordered = atomCount.C
      ? ['C', ...(atomCount.H ? ['H'] : []), ...keys.filter((k) => k !== 'C' && k !== 'H').sort()]
      : keys.sort();
    extractedFormula = ordered.map((k) => (atomCount[k] > 1 ? `${k}${atomCount[k]}` : k)).join('');
  }

  const cid = comp.id?.id?.cid ?? fallbackMeta.cid;
  const centered = centerAtoms(rawAtoms);

  return {
    name: fallbackMeta.name || extractedIupac || extractedFormula || (cid ? `CID ${cid}` : 'Phân tử'),
    formula: extractedFormula,
    smiles: extractedSmiles,
    cid,
    iupacName: extractedIupac,
    molecularWeight: extractedMw ?? Math.round(calcMw * 100) / 100,
    atoms: centered,
    bonds,
    has3DCoords: hasNonZeroZ,
    source: hasNonZeroZ ? 'PUBCHEM_3D' : 'PUBCHEM_2D',
  };
}

// RAM LRU Cache (<= 60 molecules; never persisted to AsyncStorage!)
const MAX_MOLECULE_CACHE = 60;
const moleculeRamCache = new Map<string, MoleculeStructure>();

function getCachedMolecule(cacheKey: string): MoleculeStructure | null {
  const hit = moleculeRamCache.get(cacheKey);
  if (!hit) return null;
  // Refresh LRU recency
  moleculeRamCache.delete(cacheKey);
  moleculeRamCache.set(cacheKey, hit);
  return hit;
}

function setCachedMolecule(cacheKey: string, value: MoleculeStructure): void {
  if (moleculeRamCache.has(cacheKey)) {
    moleculeRamCache.delete(cacheKey);
  } else if (moleculeRamCache.size >= MAX_MOLECULE_CACHE) {
    const oldestKey = moleculeRamCache.keys().next().value;
    if (oldestKey !== undefined) moleculeRamCache.delete(oldestKey);
  }
  moleculeRamCache.set(cacheKey, value);
}

export function clearMoleculeRamCache(): void {
  moleculeRamCache.clear();
}

export interface FetchMoleculeInput {
  query?: string;
  smiles?: string;
  cid?: number;
  presetKey?: string;
  timeoutMs?: number;
}

export interface FetchMoleculeResult {
  ok: boolean;
  structure?: MoleculeStructure;
  fromCache?: boolean;
  error?: string;
}

/**
 * Fetches or builds a 2D/3D MoleculeStructure:
 * 1. RAM LRU Cache (<= 60 molecules)
 * 2. Local 3D Preset (0ms, 100% offline)
 * 3. Direct SMILES 2D parser (if smiles only & no cid/query)
 * 4. PubChem PUG-REST via /api/proxy (3D first -> graceful 2D fallback -> SMILES 2D fallback)
 */
export async function fetchMoleculeStructure(
  input: FetchMoleculeInput
): Promise<FetchMoleculeResult> {
  const rawQuery = (input.query || '').trim();
  const rawSmiles = (input.smiles || '').trim();
  const presetCandidate = input.presetKey || rawQuery;
  const timeoutMs = typeof input.timeoutMs === 'number' && input.timeoutMs > 0 ? input.timeoutMs : 4500;

  // 1. Check Local 3D Presets first (0ms offline)
  const localPresetKey = presetCandidate ? resolveLocalMoleculePresetKey(presetCandidate) : null;
  if (localPresetKey && !input.cid) {
    return {
      ok: true,
      structure: LOCAL_3D_MOLECULES[localPresetKey],
      fromCache: true,
    };
  }
  if (input.cid) {
    const presetByCid = Object.values(LOCAL_3D_MOLECULES).find((m) => m.cid === input.cid);
    if (presetByCid) {
      return { ok: true, structure: presetByCid, fromCache: true };
    }
  }

  // 2. Check RAM LRU Cache
  const cacheKey = input.cid
    ? `cid:${input.cid}`
    : rawSmiles && !rawQuery
      ? `smiles:${rawSmiles}`
      : `q:${foldText(rawQuery || rawSmiles)}`;

  const cached = getCachedMolecule(cacheKey);
  if (cached) {
    return { ok: true, structure: cached, fromCache: true };
  }

  // 3. Direct SMILES parse when user explicitly supplies SMILES without CID or named lookup
  if (rawSmiles && !input.cid && !rawQuery) {
    const parsed = parseSmilesTo2DGraph(rawSmiles);
    if (parsed.ok && parsed.structure) {
      setCachedMolecule(cacheKey, parsed.structure);
      return { ok: true, structure: parsed.structure, fromCache: false };
    }
    return { ok: false, error: parsed.error || 'Không thể phân tích chuỗi SMILES.' };
  }

  // 4. PubChem PUG-REST via /api/proxy (record_type=3d -> fallback record_type=2d)
  const foldedQuery = foldText(rawQuery);
  const resolvedName = VI_CHEM_NAME_MAP[foldedQuery] || rawQuery;

  const basePath = input.cid
    ? `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${input.cid}/JSON`
    : resolvedName
      ? `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(resolvedName)}/JSON`
      : null;

  if (basePath) {
    const fallbackMeta: PubChemConformerFallbackMeta = {
      name: rawQuery || resolvedName || (input.cid ? `CID ${input.cid}` : undefined),
      cid: input.cid,
      smiles: rawSmiles || undefined,
    };

    try {
      const res3d = await fetchViaEdgeProxy<RawPubChemRecordPayload>(`${basePath}?record_type=3d`, {
        profile: 'SCIENCE_STATIC',
        category: 'science',
        format: 'json',
        timeoutMs,
      });
      if (res3d.ok && res3d.data) {
        const parsed3d = parsePubChemConformerJson(res3d.data, fallbackMeta);
        if (parsed3d) {
          setCachedMolecule(cacheKey, parsed3d);
          return { ok: true, structure: parsed3d, fromCache: Boolean(res3d.fromL1Cache) };
        }
      }

      // Graceful 2D conformer fallback
      const res2d = await fetchViaEdgeProxy<RawPubChemRecordPayload>(`${basePath}?record_type=2d`, {
        profile: 'SCIENCE_STATIC',
        category: 'science',
        format: 'json',
        timeoutMs,
      });
      if (res2d.ok && res2d.data) {
        const parsed2d = parsePubChemConformerJson(res2d.data, fallbackMeta);
        if (parsed2d) {
          setCachedMolecule(cacheKey, parsed2d);
          return { ok: true, structure: parsed2d, fromCache: Boolean(res2d.fromL1Cache) };
        }
      }
    } catch {
      // Fall through cleanly to SMILES 2D fallback below
    }
  }

  // 5. Offline SMILES 2D fallback if smiles is provided or query itself is valid SMILES
  const smilesToTry = rawSmiles || (/[=#()\[\]1-9]/.test(rawQuery) && !/\s/.test(rawQuery) ? rawQuery : '');
  if (smilesToTry) {
    const parsedSmiles = parseSmilesTo2DGraph(smilesToTry, rawQuery || undefined);
    if (parsedSmiles.ok && parsedSmiles.structure) {
      setCachedMolecule(cacheKey, parsedSmiles.structure);
      return { ok: true, structure: parsedSmiles.structure, fromCache: false };
    }
  }

  return {
    ok: false,
    error: `Không tìm thấy cấu trúc phân tử cho "${rawQuery || rawSmiles || input.cid}".`,
  };
}

// ============================================================================
// 4. 3D/2D PROJECTION ENGINE (PAINTER'S ALGORITHM) & CLEAN SVG EXPORTER
// ============================================================================

/**
 * Projects MoleculeStructure into 2D screen coordinates with 3D Euler rotation (rotX, rotY),
 * gentle perspective, and Painter's Algorithm z-sorting.
 * Guarantees 100% finite numeric outputs (no NaN / Infinity, even for 1-atom molecules).
 */
export function projectMoleculeView(
  structure: MoleculeStructure,
  options: MoleculeProjectionOptions = {}
): MoleculeProjectionResult {
  const width = Number.isFinite(options.width) && (options.width || 0) > 40 ? options.width! : 360;
  const height = Number.isFinite(options.height) && (options.height || 0) > 40 ? options.height! : 240;
  const requestedMode = options.mode ?? (structure.has3DCoords ? '3d' : '2d');
  const mode: '2d' | '3d' = requestedMode === '3d' && structure.has3DCoords ? '3d' : '2d';
  const rotX = mode === '3d' && Number.isFinite(options.rotX) ? options.rotX! : 0;
  const rotY = mode === '3d' && Number.isFinite(options.rotY) ? options.rotY! : 0;
  const zoom = Number.isFinite(options.zoom) && (options.zoom || 0) > 0.2 ? Math.min(3.5, options.zoom!) : 1;
  const themeMode = options.themeMode ?? 'dark';
  const showHydrogens = options.showHydrogens ?? (mode === '3d');

  // Filter non-polar C-bonded hydrogens when showHydrogens === false (skeletal readability)
  const atomById = new Map<number, MoleculeAtom>(structure.atoms.map((a) => [a.id, a]));
  const hasCarbon = structure.atoms.some((a) => a.element === 'C');
  const hiddenIds = new Set<number>();

  if (!showHydrogens && hasCarbon && structure.atoms.length > 5) {
    const bondedTo = new Map<number, string[]>();
    for (const b of structure.bonds) {
      const a1 = atomById.get(b.from);
      const a2 = atomById.get(b.to);
      if (a1 && a2) {
        if (!bondedTo.has(a1.id)) bondedTo.set(a1.id, []);
        if (!bondedTo.has(a2.id)) bondedTo.set(a2.id, []);
        bondedTo.get(a1.id)!.push(a2.element);
        bondedTo.get(a2.id)!.push(a1.element);
      }
    }
    for (const a of structure.atoms) {
      if (a.element === 'H') {
        const nbs = bondedTo.get(a.id) || [];
        if (nbs.length === 1 && nbs[0] === 'C') {
          hiddenIds.add(a.id);
        }
      }
    }
  }

  const activeAtoms = structure.atoms.filter((a) => !hiddenIds.has(a.id));
  const activeBonds = structure.bonds.filter((b) => !hiddenIds.has(b.from) && !hiddenIds.has(b.to));

  // Center active atoms
  const centered = centerAtoms(activeAtoms);

  // Rotate in 3D: Y-axis then X-axis
  const cosY = Math.cos(rotY);
  const sinY = Math.sin(rotY);
  const cosX = Math.cos(rotX);
  const sinX = Math.sin(rotX);

  const rotated = centered.map((a) => {
    const x1 = a.x * cosY + a.z * sinY;
    const z1 = -a.x * sinY + a.z * cosY;
    const y2 = a.y * cosX - z1 * sinX;
    const z2 = a.y * sinX + z1 * cosX;
    return {
      ...a,
      rx: Number.isFinite(x1) ? x1 : 0,
      ry: Number.isFinite(y2) ? y2 : 0,
      rz: Number.isFinite(z2) ? z2 : 0,
    };
  });

  // Compute safe bounding radius (floor at 1.2 so single-atom molecules never divide by 0)
  let maxExtent = 1.2;
  for (const a of rotated) {
    const r = Math.hypot(a.rx, a.ry, a.rz);
    if (Number.isFinite(r) && r > maxExtent) maxExtent = r;
  }

  const padding = Math.min(width, height) * 0.17;
  const usableRadius = Math.max(24, Math.min(width, height) / 2 - padding);
  const scale = (usableRadius / maxExtent) * zoom;
  const fov = Math.max(8, maxExtent * 4.5);

  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const a of rotated) {
    if (a.rz < minZ) minZ = a.rz;
    if (a.rz > maxZ) maxZ = a.rz;
  }
  const zSpan = Math.max(0.001, maxZ - minZ);

  const projectedAtomMap = new Map<number, ProjectedAtom>();
  const projectedAtoms: ProjectedAtom[] = [];
  const elementSet = new Set<string>();

  for (const a of rotated) {
    const persp = mode === '3d' ? fov / Math.max(1.5, fov - a.rz) : 1;
    const sx = width / 2 + a.rx * scale * persp;
    const sy = height / 2 - a.ry * scale * persp; // invert Y for standard SVG upward cartesian
    const depthFactor = mode === '3d' ? (a.rz - minZ) / zSpan : 0.5;
    const baseR = getAtomBaseRadius(a.element);
    const atomRadius =
      mode === '3d'
        ? Math.max(5.5, Math.min(18, baseR * Math.min(13.5, Math.max(8.5, scale * 0.28)) * (0.82 + 0.34 * depthFactor)))
        : Math.max(6, Math.min(13, baseR * 9.5 * Math.min(1.25, Math.max(0.8, zoom))));
    const cpk = getCpkColor(a.element, themeMode);

    const pAtom: ProjectedAtom = {
      id: a.id,
      element: a.element,
      charge: a.charge,
      sx: Number(sx.toFixed(2)),
      sy: Number(sy.toFixed(2)),
      z: Number(a.rz.toFixed(4)),
      radius: Number(atomRadius.toFixed(2)),
      color: cpk.fill,
      strokeColor: cpk.stroke,
      textColor: cpk.text,
      showLabel: mode === '3d' ? atomRadius >= 7.5 : a.element !== 'C' || activeAtoms.length <= 5 || Boolean(a.charge),
      depthFactor: Number(depthFactor.toFixed(3)),
    };
    projectedAtoms.push(pAtom);
    projectedAtomMap.set(a.id, pAtom);
    elementSet.add(a.element);
  }

  const projectedBonds: ProjectedBond[] = [];
  for (const b of activeBonds) {
    const p1 = projectedAtomMap.get(b.from);
    const p2 = projectedAtomMap.get(b.to);
    if (!p1 || !p2) continue;
    const midZ = (p1.z + p2.z) / 2;
    const depthFactor = (p1.depthFactor + p2.depthFactor) / 2;
    projectedBonds.push({
      from: b.from,
      to: b.to,
      order: b.order,
      x1: p1.sx,
      y1: p1.sy,
      x2: p2.sx,
      y2: p2.sy,
      z: Number(midZ.toFixed(4)),
      fromColor: p1.color,
      toColor: p2.color,
      width: Number((mode === '3d' ? 2.1 + depthFactor * 1.4 : 2.1).toFixed(2)),
      depthFactor: Number(depthFactor.toFixed(3)),
    });
  }

  // Painter's Algorithm: sort combined atoms & bonds by z ascending (far -> near)
  const drawList: ProjectedDrawItem[] = [
    ...projectedBonds.map((bond) => ({ kind: 'bond' as const, z: bond.z, bond })),
    ...projectedAtoms.map((atom) => ({ kind: 'atom' as const, z: atom.z + 0.0001, atom })),
  ].sort((a, b) => a.z - b.z);

  projectedAtoms.sort((a, b) => a.z - b.z);
  projectedBonds.sort((a, b) => a.z - b.z);

  return {
    mode,
    width,
    height,
    atoms: projectedAtoms,
    bonds: projectedBonds,
    drawList,
    visibleElements: Array.from(elementSet),
  };
}

function escapeXml(str: string): string {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatChargeSuffix(charge?: number): string {
  if (!charge) return '';
  if (charge === 1) return '+';
  if (charge === -1) return '-';
  return charge > 0 ? `${charge}+` : `${Math.abs(charge)}-`;
}

/**
 * Generates a clean, self-contained standalone <svg xmlns="http://www.w3.org/2000/svg"> string
 * with zero <script> tags or event handlers, ready for 1-tap copy/export.
 */
export function buildMoleculeSvgString(
  structure: MoleculeStructure,
  options: MoleculeProjectionOptions = {}
): string {
  const themeMode = options.themeMode ?? 'dark';
  const isDark = themeMode === 'dark';
  const proj = projectMoleculeView(structure, options);
  const bg = isDark ? '#111113' : '#FFFFFF';
  const bondStrokeDefault = isDark ? '#A1A1AA' : '#52525B';
  const captionColor = isDark ? '#71717A' : '#71717A';

  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${proj.width} ${proj.height}" width="${proj.width}" height="${proj.height}">`,
    `  <rect width="100%" height="100%" rx="10" fill="${bg}" />`,
  ];

  for (const item of proj.drawList) {
    if (item.kind === 'bond' && item.bond) {
      const b = item.bond;
      const dx = b.x2 - b.x1;
      const dy = b.y2 - b.y1;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * 2.8;
      const ny = (dx / len) * 2.8;
      const opacity = proj.mode === '3d' ? (0.48 + 0.52 * b.depthFactor).toFixed(2) : '0.9';

      if (b.order === 1) {
        parts.push(
          `  <line x1="${b.x1}" y1="${b.y1}" x2="${b.x2}" y2="${b.y2}" stroke="${bondStrokeDefault}" stroke-width="${b.width}" stroke-linecap="round" opacity="${opacity}" />`
        );
      } else if (b.order === 2) {
        parts.push(
          `  <line x1="${(b.x1 + nx).toFixed(2)}" y1="${(b.y1 + ny).toFixed(2)}" x2="${(b.x2 + nx).toFixed(2)}" y2="${(b.y2 + ny).toFixed(2)}" stroke="${bondStrokeDefault}" stroke-width="${(b.width * 0.78).toFixed(2)}" stroke-linecap="round" opacity="${opacity}" />`,
          `  <line x1="${(b.x1 - nx).toFixed(2)}" y1="${(b.y1 - ny).toFixed(2)}" x2="${(b.x2 - nx).toFixed(2)}" y2="${(b.y2 - ny).toFixed(2)}" stroke="${bondStrokeDefault}" stroke-width="${(b.width * 0.78).toFixed(2)}" stroke-linecap="round" opacity="${opacity}" />`
        );
      } else if (b.order === 3) {
        parts.push(
          `  <line x1="${b.x1}" y1="${b.y1}" x2="${b.x2}" y2="${b.y2}" stroke="${bondStrokeDefault}" stroke-width="${(b.width * 0.72).toFixed(2)}" stroke-linecap="round" opacity="${opacity}" />`,
          `  <line x1="${(b.x1 + nx * 1.4).toFixed(2)}" y1="${(b.y1 + ny * 1.4).toFixed(2)}" x2="${(b.x2 + nx * 1.4).toFixed(2)}" y2="${(b.y2 + ny * 1.4).toFixed(2)}" stroke="${bondStrokeDefault}" stroke-width="${(b.width * 0.72).toFixed(2)}" stroke-linecap="round" opacity="${opacity}" />`,
          `  <line x1="${(b.x1 - nx * 1.4).toFixed(2)}" y1="${(b.y1 - ny * 1.4).toFixed(2)}" x2="${(b.x2 - nx * 1.4).toFixed(2)}" y2="${(b.y2 - ny * 1.4).toFixed(2)}" stroke="${bondStrokeDefault}" stroke-width="${(b.width * 0.72).toFixed(2)}" stroke-linecap="round" opacity="${opacity}" />`
        );
      } else {
        // Aromatic bond (solid + dashed parallel)
        parts.push(
          `  <line x1="${(b.x1 + nx * 0.85).toFixed(2)}" y1="${(b.y1 + ny * 0.85).toFixed(2)}" x2="${(b.x2 + nx * 0.85).toFixed(2)}" y2="${(b.y2 + ny * 0.85).toFixed(2)}" stroke="${bondStrokeDefault}" stroke-width="${(b.width * 0.8).toFixed(2)}" stroke-linecap="round" opacity="${opacity}" />`,
          `  <line x1="${(b.x1 - nx * 0.85).toFixed(2)}" y1="${(b.y1 - ny * 0.85).toFixed(2)}" x2="${(b.x2 - nx * 0.85).toFixed(2)}" y2="${(b.y2 - ny * 0.85).toFixed(2)}" stroke="${bondStrokeDefault}" stroke-width="${(b.width * 0.65).toFixed(2)}" stroke-dasharray="3 3" stroke-linecap="round" opacity="${opacity}" />`
        );
      }
    } else if (item.kind === 'atom' && item.atom) {
      const a = item.atom;
      const label = escapeXml(`${a.element}${formatChargeSuffix(a.charge)}`);
      if (proj.mode === '3d') {
        parts.push(
          `  <circle cx="${a.sx}" cy="${a.sy}" r="${a.radius}" fill="${a.color}" stroke="${a.strokeColor}" stroke-width="1.2" />`
        );
        // Subtle 3D specular highlight
        parts.push(
          `  <circle cx="${(a.sx - a.radius * 0.3).toFixed(2)}" cy="${(a.sy - a.radius * 0.3).toFixed(2)}" r="${(a.radius * 0.28).toFixed(2)}" fill="#FFFFFF" opacity="0.28" />`
        );
        if (a.showLabel) {
          const fs = Math.max(7.5, Math.min(11, a.radius * 0.92)).toFixed(1);
          parts.push(
            `  <text x="${a.sx}" y="${(a.sy + Number(fs) * 0.35).toFixed(2)}" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, sans-serif" font-size="${fs}" font-weight="700" fill="${a.textColor}">${label}</text>`
          );
        }
      } else if (a.showLabel) {
        parts.push(
          `  <circle cx="${a.sx}" cy="${a.sy}" r="${Math.max(8, a.radius).toFixed(2)}" fill="${bg}" />`,
          `  <text x="${a.sx}" y="${(a.sy + 4).toFixed(2)}" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, sans-serif" font-size="11" font-weight="700" fill="${a.color}">${label}</text>`
        );
      }
    }
  }

  parts.push(
    `  <text x="10" y="${proj.height - 8}" font-family="ui-monospace, SFMono-Regular, Menlo, sans-serif" font-size="9.5" fill="${captionColor}">${escapeXml(`${structure.name} • ${structure.formula} (${proj.mode.toUpperCase()})`)}</text>`,
    `</svg>`
  );

  return parts.join('\n');
}
