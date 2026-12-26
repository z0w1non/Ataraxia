export type CapacityStatus = 'available' | 'insufficient' | 'unknown';
export type GpuState = 'not_required' | 'available' | 'contended' | 'unknown' | 'cpu_only' | 'insufficient';
export interface GpuObservation {
  id: string;
  name: string;
  vendor?: 'nvidia' | 'amd' | 'intel' | 'apple' | 'qualcomm' | 'unknown';
  free_bytes: number | null;
  total_bytes: number | null;
}
export interface MediaCapacitySnapshot {
  gpu_inventory: 'complete' | 'unknown';
  gpus: readonly GpuObservation[];
  ram: { free_bytes: number | null };
  storage: readonly { kind: 'destination' | 'temporary'; volume_id: string | null; free_bytes: number | null }[];
}
export interface MediaCapacityRequirements {
  ram_bytes: number;
  vram_bytes: number;
  storage_bytes: number;
  temporary_bytes: number;
  gpu_id?: string;
}
export interface CapacityCheck {
  kind: 'ram' | 'vram' | 'destination' | 'temporary' | 'shared_storage' | 'unidentified_storage';
  status: CapacityStatus;
  required_bytes: number;
  free_bytes?: number | null;
  gpu_ids?: string[];
}
export interface MediaCapacityAssessment {
  status: CapacityStatus;
  checks: CapacityCheck[];
  gpu_state: GpuState;
  cpu_only: boolean;
  gpu_ids: string[];
  recheck_required: true;
}
