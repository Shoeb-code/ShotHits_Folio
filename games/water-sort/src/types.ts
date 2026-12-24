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
  { id: 'crimson', name: 'Ruby Red', hex: '#EF4444', rgb: [0.94, 0.24, 0.27] },
  { id: 'azure', name: 'Sky Azure', hex: '#0EA5E9', rgb: [0.06, 0.65, 0.92] },
  { id: 'emerald', name: 'Jade Emerald', hex: '#10B981', rgb: [0.06, 0.74, 0.51] },
  { id: 'amber', name: 'Solar Amber', hex: '#F59E0B', rgb: [0.96, 0.64, 0.05] },
  { id: 'violet', name: 'Amethyst Violet', hex: '#8B5CF6', rgb: [0.55, 0.36, 0.96] },
  { id: 'coral', name: 'Rose Coral', hex: '#FB7185', rgb: [0.98, 0.44, 0.55] },
  { id: 'teal', name: 'Lagoon Teal', hex: '#14B8A6', rgb: [0.08, 0.74, 0.66] },
  { id: 'orange', name: 'Tangerine', hex: '#F97316', rgb: [0.98, 0.45, 0.09] },
  { id: 'indigo', name: 'Cobalt Indigo', hex: '#6366F1', rgb: [0.38, 0.4, 0.95] },
  { id: 'lime', name: 'Citrus Lime', hex: '#84CC16', rgb: [0.52, 0.82, 0.09] },
  { id: 'magenta', name: 'Orchid Pink', hex: '#E879F9', rgb: [0.9, 0.44, 0.96] },
  { id: 'slate', name: 'Frost Silver', hex: '#94A3B8', rgb: [0.64, 0.72, 0.84] },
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
