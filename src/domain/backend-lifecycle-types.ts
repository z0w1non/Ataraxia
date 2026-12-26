export type BackendMode = 'managed' | 'configured' | 'external' | 'remote';
export type BackendCondition = 'uninstalled' | 'acquiring' | 'installing' | 'verifying'
  | 'available' | 'update_available' | 'corrupt' | 'repair_required' | 'insufficient_capacity'
  | 'incompatible' | 'approval_required';
export interface BackendDescriptor {
  id: string;
  mode: BackendMode;
  capabilities: readonly string[];
  version: string | null;
  storageRef: string | null;
}
export interface BackendInspection {
  condition: BackendCondition;
  version?: string | null;
  storageRef?: string | null;
}
