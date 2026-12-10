export type UserRole = 'admin' | 'collaborator';
export type VacationType = 'integral' | 'fracionada';
export type VacationStatus = 'pending' | 'approved' | 'rejected';

export const BLUEPRINT_LIMITS = {
  ID_MAX: 128,
  USERNAME_MIN: 3,
  USERNAME_MAX: 60,
  MIN_PASSWORD_LENGTH: 6,
  NAME_MIN: 2,
  NAME_MAX: 100,
  TEAM_MIN: 1,
  TEAM_MAX: 60,
  LABEL_MAX: 60,
  REASON_MAX: 300,
  MAX_PERIODS: 3,
  MIN_BALANCE: 0,
  MAX_BALANCE: 60,
  DEFAULT_BALANCE: 30,
  MIN_FRACTION_DAYS: 5,
  MIN_PRIMARY_FRACTION_DAYS: 14,
  MAX_TEAMS: 30,
  MAX_SIMULTANEOUS: 50,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  USERNAME_PATTERN: /^[a-zA-Z0-9._-]+$/,
  DATE_PATTERN: /^\d{4}-\d{2}-\d{2}$/,
} as const;

export const DEFAULT_TEAMS = [
  'Engenharia',
  'Produto',
  'Design',
  'Comercial',
  'Operações',
];

export interface VacationPeriod {
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  days: number;
}

export interface VacationRequest {
  id: string;
  collaboratorUid: string;
  collaboratorName: string;
  team: string;
  type: VacationType;
  periods: VacationPeriod[];
  totalDays: number;
  status: VacationStatus;
  rejectionReason: string;
  reviewedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EntitlementPeriod {
  id: string;
  collaboratorUid: string;
  minDate: string; // YYYY-MM-DD
  maxDate: string; // YYYY-MM-DD
  balanceDays: number;
  label: string;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TeamMember {
  uid: string;
  username?: string;
  displayName: string;
  team: string;
  vacationBalance: number;
  minVacationDate?: string;
  maxVacationDate?: string;
  role: UserRole;
  isActive: boolean;
  updatedAt?: unknown;
}

export interface GlobalSettings {
  vacationWindowStart: string;
  vacationWindowEnd: string;
  registrationOpenDate: string;
  registrationCloseDate: string;
  maxSimultaneousPerTeam: number;
  teams: string[];
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface TeamConflictInfo {
  collaboratorName: string;
  overlapStart: string;
  overlapEnd: string;
  status: VacationStatus;
}

export interface ValidationResult {
  errors: string[];
  warnings: string[];
  conflicts: TeamConflictInfo[];
  maxSimultaneousWithRequest: number;
  remainingBalanceAfter: number;
}
