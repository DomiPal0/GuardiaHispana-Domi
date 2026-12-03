export interface AllianceSide {
  name: string;
  rank: string;
  glory: string;
  division: string;
}

export interface WarEntry {
  page: number;
  title: string;
  date: string;
  left: AllianceSide;
  right: AllianceSide;
  result: string;
  stars: [string, string] | string[];
  size: string;
  notes: string;
}

export interface AllianceOverview {
  glory: string;
  rank: string;
  division: string;
}

export interface WarsSnapshot {
  updated_at: string;
  refresh_pages: number;
  alliance: AllianceOverview;
  wars: WarEntry[];
}

export type WarSizeOption = '10v10' | '15v15' | '20v20' | '30v30';

export interface WarPlayer {
  id: string;
  name: string;
  line?: string;
  objective: string;
}

export interface WarPlan {
  updated_at: string;
  warSize: WarSizeOption;
  selectedIds?: string[];
  showOnlySelected?: boolean;
  players: WarPlayer[];
}

export type AppTab = 'historial' | 'sala';
