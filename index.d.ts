export interface ShieldOptions {
  apiKey: string;
  baseUrl?: string;
  routerProgramId?: string;
  timeoutMs?: number;
}

export interface Attestation {
  mint: string;
  tier: number;
  score: number;
  issued_at: number;
  expires_at: number;
  domain: string;
  router_program_id: string;
  nonce: string;
}

export interface AttestResult {
  attestation: Attestation;
  signature: string;
  signer: string;
  score: number;
  riskLevel: string;
  decision: 'ALLOW' | 'CHALLENGE' | 'DENY';
  limits: { max_amount_usd?: number };
  reasonCodes: string[];
  charged: number;
  creditsRemaining: number;
  regime: string;
  policyVersion: string;
  raw: any;
}

export interface GateResult {
  allow: boolean;
  challenge: boolean;
  deny: boolean;
  decision: 'ALLOW' | 'CHALLENGE' | 'DENY';
  score: number;
  riskLevel: string;
  limits: { max_amount_usd?: number };
  reasonCodes: string[];
  charged: number;
  creditsRemaining: number;
  attestation: Attestation;
  signature: string;
  signer: string;
  denyReason?: string;
  raw: any;
}

export interface GateParams {
  mint: string;
  amountUsd?: number;
  routerProgramId?: string;
  throwOnDeny?: boolean;
}

export interface QuoteParams {
  score: number;
  tier?: number;
  amountUsd?: number;
}

export interface QuoteResult {
  quote: boolean;
  decision: 'ALLOW' | 'CHALLENGE' | 'DENY';
  reason_codes: string[];
  limits: { max_amount_usd?: number };
  credit_cost: number;
  cost_breakdown: any;
}

export interface BalanceResult {
  api_key: string;
  credits: number;
  total_spent: number;
  wallet_exists: boolean;
}

export interface ShieldClient {
  attest(mint: string, opts?: { routerProgramId?: string }): Promise<AttestResult>;
  attestAndGate(params: GateParams): Promise<GateResult>;
  quote(params: QuoteParams): Promise<QuoteResult>;
  verify(attestationResponse: any): Promise<any>;
  balance(): Promise<BalanceResult>;
  ledger(): Promise<any>;
  whoami(): Promise<any>;
  pricing(): Promise<any>;
  plans(): Promise<any>;
}

export function createShield(opts: ShieldOptions): ShieldClient;
