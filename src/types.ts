export enum CaseStatus {
  CONFIRMED = 'confirmado',
  DISCARDED = 'descartado',
  SUSPECTED = 'suspeito'
}

export interface DengueCase {
  id: string;
  address: string;
  neighborhood: string;
  latitude: number;
  longitude: number;
  markerLatitude?: number;
  markerLongitude?: number;
  rawLatitude?: string;
  rawLongitude?: string;
  operationalStatus: string;
  status: CaseStatus;
  registrationDate: string;
  registrationTime: string;
  observations: string;
  agentName: string;
  agentRole?: string;
}

export interface NeighborhoodStats {
  name: string;
  totalCases: number;
}

export interface HealthAgent {
  name: string;
  phone: string;
  isActive: boolean;
}
