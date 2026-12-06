export interface IntegrationResponse {
  id: string;
  name: string;
  provider: string;
  storefrontId: string;
  keyId: string;
  pointsPerUnit: number;
  currency: string;
  rateLimitPerMinute: number;
  active: boolean;
  createdAt: string;
  secretHint: string | null;
  secret: string | null;
}

export interface IntegrationCreateRequest {
  name: string;
  storefrontId: string;
  pointsPerUnit: string;
  currency: string;
}
