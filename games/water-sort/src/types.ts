export type WaterDifficulty = 'easy' | 'medium' | 'hard' | 'expert';

export type LiquidColorId =
  | 'crimson'
  | 'azure'
  | 'emerald'
  | 'amber'
  | 'violet'
  | 'coral'
  | 'teal'
  | 'orange'
  | 'indigo'
  | 'lime'
  | 'magenta'
  | 'slate';

export interface LiquidColorDef {
  id: LiquidColorId;
  name: string;
  hex: string;
  rgb: [number, number, number];
}

export const LIQUID_COLORS: readonly LiquidColorDef[] = [
  { id: 'emerald', name: 'Emerald Green', hex: '#008B62', rgb: [0.0, 0.545, 0.384] },
  { id: 'azure', name: 'Sapphire Blue', hex: '#0755C9', rgb: [0.027, 0.333, 0.788] },
  { id: 'crimson', name: 'Ruby Red', hex: '#C51D42', rgb: [0.773, 0.114, 0.259] },
  { id: 'violet', name: 'Amethyst Purple', hex: '#7136B8', rgb: [0.443, 0.212, 0.722] },
  { id: 'amber', name: 'Amber Orange', hex: '#D97706', rgb: [0.851, 0.467, 0.024] },
  { id: 'teal', name: 'Deep Turquoise', hex: '#008F91', rgb: [0.0, 0.561, 0.569] },
  { id: 'indigo', name: 'Midnight Blue', hex: '#252B80', rgb: [0.145, 0.169, 0.502] },
  { id: 'magenta', name: 'Magenta', hex: '#BD287F', rgb: [0.741, 0.157, 0.498] },
  { id: 'coral', name: 'Crimson', hex: '#9D1830', rgb: [0.616, 0.094, 0.188] },
  { id: 'orange', name: 'Burnt Citrine', hex: '#B45309', rgb: [0.706, 0.325, 0.035] },
  { id: 'lime', name: 'Deep Viridian', hex: '#15803D', rgb: [0.082, 0.502, 0.239] },
  { id: 'slate', name: 'Cobalt Ice', hex: '#0369A1', rgb: [0.012, 0.412, 0.631] },
] as const;

export type TubeState = LiquidColorId[];

export interface PourMove {
  from: number;
  to: number;
  color: LiquidColorId;
  amount: number;
  completedDestTube: boolean;
}

export interface LevelConfig {
  level: number;
  difficulty: WaterDifficulty;
  numColors: number;
  emptyTubes: number;
  initialTubes: TubeState[];
  parMoves: number;
  starThresholds: [number, number, number]; // max moves for [1 star (any), 2 stars, 3 stars]
}

export interface LevelProgressRecord {
  completed: boolean;
  stars: 0 | 1 | 2 | 3;
  bestMoves: number | null;
}

export interface WaterSortProgressState {
  unlockedLevel: number;
  crystals: number;
  levels: Record<number, LevelProgressRecord>;
}

export interface WaterSortSettings {
  sfxEnabled: boolean;
  sfxVolume: number;
  graphicsQuality: 'low' | 'medium' | 'high';
}

export interface WaterSortHudState {
  level: number;
  difficulty: WaterDifficulty;
  moves: number;
  parMoves: number;
  undoCount: number;
  canAddExtraTube: boolean;
  extraTubeCost: number;
  crystals: number;
  selectedTube: number | null;
  hintMove: { from: number; to: number } | null;
  isAnimating: boolean;
  completedTubes: number;
  totalColorTubes: number;
}

export interface VictorySummary {
  level: number;
  difficulty: WaterDifficulty;
  moves: number;
  parMoves: number;
  starsEarned: 1 | 2 | 3;
  crystalsEarned: number;
  isBestMoves: boolean;
  nextLevelUnlocked: number | null;
}
