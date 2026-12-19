export type AuditUser = { id: string; name: string | null; username: string | null };
type NamedSummary = { id: string; name: string | null };
type ProgramSummary = NamedSummary & { unitLabel: string | null };
type RewardSummary = { id: string; title: string | null };
export type TransactionSummary = {
  id: string;
  program: ProgramSummary | null;
  storefront: NamedSummary | null;
  reward: RewardSummary | null;
};

type DetailsByOperation = {
  SESSION_REVOKE: Record<string, never>;
  STAFF_CREATE: { organization: NamedSummary | null; storefront: NamedSummary | null; role: string | null };
  USER_CREATE: { username: string | null };
  POINTS_GRANT: { points: number; storefront: NamedSummary | null; program: ProgramSummary | null; note: string | null };
  POINTS_CORRECTION: { transaction: TransactionSummary | null; correctedTransaction: TransactionSummary | null; points: number; note: string | null };
  REWARD_CLAIM: { reward: RewardSummary | null; costPoints: number; program: ProgramSummary | null };
  EXCHANGE_VERIFY: { transaction: TransactionSummary | null; code: string | null };
  EXCHANGE_APPROVE: { transaction: TransactionSummary | null; points: number };
  EXCHANGE_CANCEL: { transaction: TransactionSummary | null; points: number; refunded: boolean };
  EXCHANGE_USER_CANCEL: { transaction: TransactionSummary | null; points: number };
  STAFF_ROLE_UPDATE: { previousRole: string | null; newRole: string | null };
  /** `amount` is a plain decimal string (e.g. "1500.00"); `currency` an ISO code. */
  ONLINE_PURCHASE_GRANT: { points: number; program: ProgramSummary | null; orderId: string | null; amount: string | null; currency: string | null };
  /** `points` is how many were taken back, as a positive number. */
  ONLINE_PURCHASE_REFUND: { points: number; program: ProgramSummary | null; orderId: string | null; amount: string | null; currency: string | null };
  STAFF_DEACTIVATE: { role: string | null };
  STAFF_STOREFRONTS_UPDATE: { action: string | null; storefronts: NamedSummary[] };
  USER_UPDATE: { previousName: string | null; name: string | null; previousEmail: string | null; email: string | null };
  USER_DEACTIVATE: Record<string, never>;
  USER_REACTIVATE: Record<string, never>;
  PASSWORD_CHANGE: Record<string, never>;
  /** `null` expiration months means points never expire. */
  POINT_PROGRAM_UPDATE: {
    program: ProgramSummary | null;
    previousName: string | null;
    name: string | null;
    previousActive: boolean;
    active: boolean;
    previousExpirationMonths: number | null;
    expirationMonths: number | null;
  };
  PROGRAM_STOREFRONTS_UPDATE: { program: ProgramSummary | null; action: string | null; storefronts: NamedSummary[] };
  ORGANIZATION_DEACTIVATE: { organization: NamedSummary | null };
};

export type OperationType = keyof DetailsByOperation;
export type AuditRecord = {
  [K in OperationType]: {
    operationId: string;
    operationType: K;
    originatingUser: AuditUser;
    affectedUsers: AuditUser[];
    createdAt: string;
    details: DetailsByOperation[K];
  }
}[OperationType];

export type AuditFilters = {
  originatingUserId?: string;
  affectedUserId?: string;
  operationType?: OperationType;
};
