export interface LevelData {
  id: number;
  name: string;
  sides: number; // 0 for creative
  minSides?: number;
  maxSides?: number;
  description: string;
  targetShape: string;
  par: number; // Ideal attempts for 3 stars
}

export interface PlayerProgress {
  unlockedLevels: number[]; // IDs of unlocked levels
  stars: Record<number, number>; // Level ID -> Stars earned
  bestError: Record<number, number>; // Level ID -> Smallest closure error
  badges: string[];
}

export interface DroneProgram {
  sides: number;
  length: number;
  angle: number;
}

export type GameView = 'INTRO' | 'MAP' | 'LEVEL' | 'CERTIFICATE';

export interface Badge {
  id: string;
  name: string;
  icon: string;
  description: string;
}

export const BADGES: Badge[] = [
  { id: 'splitter', name: '分割大師', icon: '✂️', description: '在實驗室發現三角形分割規律' },
  { id: 'looper', name: '循環高手', icon: '🔁', description: '成功編寫循環飛行指令' },
  { id: 'engineer', name: '迭代工程師', icon: '🔧', description: '失敗後調整參數並獲得勝利' },
];

export const LEVELS: LevelData[] = [
  { id: 1, sides: 3, name: '三角巡邏區', description: '新手試飛：最穩固的形狀。', targetShape: '三角形', par: 2 },
  { id: 2, sides: 4, name: '方陣基地', description: '直角轉彎，標準作業。', targetShape: '正方形', par: 2 },
  { id: 3, sides: 5, name: '五角大樓', description: '稍微複雜一點的防禦工事。', targetShape: '正五邊形', par: 3 },
  { id: 4, sides: 6, name: '蜂巢核心', description: '大自然的智慧，高效結構。', targetShape: '正六邊形', par: 3 },
  { id: 5, sides: 0, minSides: 3, maxSides: 10, name: '自由飛天', description: '展示你的飛行技巧！', targetShape: '自定義多邊形', par: 5 },
];