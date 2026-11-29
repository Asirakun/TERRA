export type Point = [number, number];
export type AssetCategory = 'residential' | 'school' | 'health' | 'worship' | 'government' | 'other';
export interface Asset {
  id: string;
  name: string;
  category: AssetCategory;
  isBuilding: boolean;
  isPublicFacility: boolean;
  x: number;
  y: number;
  heightM: number;
}
export interface Dataset {
  id: string;
  name: string;
  version: string;
  mode: 'synthetic';
  crs: string;
  verticalDatum: string;
  width: number;
  height: number;
  cellSizeM: number;
  elevations: number[];
  domain: number[];
  assets: Asset[];
}
export interface Intervention {
  id: string;
  name: string;
  kind: 'levee' | 'raise_area';
  coordinates: Point[];
  heightMm: number;
  enabled: boolean;
}
export interface ScenarioInput {
  waterLevelMm: number;
  subsidenceMm: number;
  interventions: Intervention[];
}
export interface Exposure {
  assetId: string;
  status: 'exposed' | 'not_exposed' | 'unknown';
  depthMm: number | null;
}
export interface Metrics {
  areaInundatedM2: number;
  areaValidM2: number;
  areaUnknownM2: number;
  exposedBuildings: number;
  exposedFacilities: number;
  unknownAssets: number;
  maxDepthMm: number;
  meanDepthMm: number | null;
  inundatedCells: number;
  totalBuildings: number;
  totalFacilities: number;
}
export interface SimulationOutput {
  mask: number[];
  depth: number[];
  effectiveElevation: number[];
  barriers: number[];
  exposure: Exposure[];
  metrics: Metrics;
  warnings: string[];
}
export interface SimulationRun extends SimulationOutput {
  id: string;
  datasetId: string;
  datasetChecksum: string;
  algorithmVersion: string;
  rasterizerVersion: string;
  metricsVersion: string;
  inputHash: string;
  resultChecksum: string;
  input: ScenarioInput;
  createdAt: string;
  durationMs: number;
  verification: 'local_unverified' | 'cloud_verified';
}
export interface Scenario {
  id: string;
  name: string;
  description: string;
  revision: number;
  createdAt: string;
  updatedAt: string;
  input: ScenarioInput;
  run: SimulationRun | null;
  isExample?: boolean;
  revisions?: { revision: number; input: ScenarioInput; run: SimulationRun | null; createdAt: string }[];
}
export interface ReportRecord {
  id: string;
  title: string;
  format: 'pdf' | 'csv' | 'json';
  createdAt: string;
  runId: string;
  comparisonRunId?: string;
}
export type View = 'overview' | 'twin' | 'simulation' | 'mitigation' | 'impact' | 'compare' | 'scenarios' | 'reports' | 'methodology' | 'sources';
export type Layers = { inundation: boolean; buildings: boolean; facilities: boolean; vegetation: boolean; elevation: boolean; interventions: boolean; grid: boolean };
