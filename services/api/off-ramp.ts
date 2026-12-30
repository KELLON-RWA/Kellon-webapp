import { ApiResponse, apiFetch, handleResponse } from "./index";
import { resolveVerificationType } from "./transfers";

/**
 * --- Offramp Request Interface ---
 * Mapped to the backend OfframpInput:
 * { cryptoAmount, fiatCurrency, cryptoCurrency, chain, bankId, bankDetail, rate, ...metadata }
 */
export interface OfframpInitRequest {
  quoteId?: string;
  batched?: boolean;
  fiatCurrency: string;
  fiatAmount?: number;
  cryptoAmount: number;
  amount?: number;
  cryptoCurrency: string;
  cryptoCurrencyCode?: string; // Compatibility with the current controller aliases
  cryptocurrency?: string;
  asset?: string;
  token?: string;
  chain: string; // Map from networkId
  network?: string; // Optional alias for chain
  rate?: string | number;
  reference?: string;
  narration?: string;
  description?: string;
  receiveAmount?: number;
  receiveCurrency?: string;
  estimatedFiatAmount?: number;
  country?: string | null;

  // Banking & Recipient Info
  bankId?: string; // database UUID for a saved bank
  bankAccountId?: string; // Alias accepted by the latest controller
  bankDetail?: {
    id?: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
    bankCode?: string;
    swift?: string;
    routingNumber?: string;
    iban?: string;
  };
  recipient?: string | object; // Email, phone, or complex object

  // Security / MFA Fields
  verificationCode?: string; // OTP or TOTP code
  verificationType?: "email_otp" | "sms_otp" | "totp" | string;
  verificationCodes?: Record<string, string>;

  paymentMethod?: string;
}

export interface MoneyGramSession {
  sessionId: string;
  sessionToken: string;
  widgetUrl: string;
  walletAddress: string;
  publicKey?: string;
  network: "testnet" | "mainnet";
}

export interface MoneyGramFunding {
  transactionId: string;
  rampsTransactionId: string;
  txHash?: string;
  fundingStatus: "SETTLED" | "QUEUED";
  walletAddress: string;
}

/**
 * --- Offramp Response Interface ---
 */
export interface OfframpResponse {
  id?: string;
  success?: boolean;
  transactionId?: string;
  transactionReference?: string;
  txId?: string;
  orderId?: string;
  reference?: string;
  providerReference?: string;
  checkoutUrl?: string; // e.g. for Moonpay/Transak
  paymentUrl?: string;
  redirectUrl?: string;
  url?: string; // e.g. for MoneyGram
  provider?: string;
  status?: string;
  message?: string;
  // Deposit-address settlement — the client moves the tokens. See hooks/useOfframpFunding.
  depositAddress?: string;
  depositInstructions?: {
    address?: string;
    memo?: string;
    expiresAt?: string;
    network?: string;
    currency?: string;
    amount?: string | number;
  } | null;
  requiredTokenAmount?: number | string;
  feeCall?: { to: string; data: string; value: string };
  tokenAddress?: string;
  fundingTxHash?: string;
  fundingStatus?: string;
  transaction?: {
    id?: string;
    transactionId?: string;
  };
  order?: {
    id?: string;
    transactionId?: string;
    reference?: string;
  };
  // If MFA is needed, backend returns 403 with these:
  code?: "VERIFICATION_REQUIRED";
  verificationType?: "email_otp" | "sms_otp" | "totp" | "otp" | string;
}

type OfframpErrorBody = {
  message?: string;
  code?: string;
  verificationType?: "email_otp" | "sms_otp" | "totp" | "otp" | string;
  availableMethods?: string[];
  action?: string;
  error?:
    | string
    | {
        message?: string;
        code?: string;
        verificationType?: "email_otp" | "sms_otp" | "totp" | "otp" | string;
        availableMethods?: string[];
        action?: string;
      };
};

export class OfframpVerificationRequiredError extends Error {
  verificationType: "email_otp" | "sms_otp" | "totp";
  availableMethods?: string[];
  action?: string;

  constructor(
    message: string,
    verificationType: "email_otp" | "sms_otp" | "totp" = "email_otp",
    availableMethods?: string[],
    action?: string,
  ) {
    super(message);
    this.name = "OfframpVerificationRequiredError";
    this.verificationType = verificationType;
    this.availableMethods = availableMethods;
    this.action = action;
  }
}

/**
 * --- Offramp Service ---
 */
export class OfframpApiError extends Error {
  constructor(
    message: string,
    public code: string | undefined,
    public status: number,
    public body: Record<string, unknown>,
  ) {
    super(message);
    this.name = "OfframpApiError";
  }
}

export interface OfframpTermsSide {
  debit: string;
  payout: string;
  currency: string;
}

export const offrampService = {
  acceptTerms: (transactionId: string) =>
    postAction(
      `/api/offramp/${encodeURIComponent(transactionId)}/accept-terms`,
    ),
  declineTerms: (transactionId: string) =>
    postAction(
      `/api/offramp/${encodeURIComponent(transactionId)}/decline-terms`,
    ),
  initiatePaychant: (body: OfframpInitRequest) =>
    post("/api/offramp/paychant", body),

  initiateTransak: (body: OfframpInitRequest) =>
    post("/api/offramp/transak", body),

  initiateRamp: (body: OfframpInitRequest) => post("/api/offramp/ramp", body),

  initiatePaycrest: (body: OfframpInitRequest) =>
    post("/api/offramp/paycrest", { ...body, batched: true }),

  initiateCentiiv: (body: OfframpInitRequest) =>
    post("/api/offramp/centiiv", { ...body, batched: true }),

  initiateMoonpay: (body: OfframpInitRequest) =>
    post("/api/offramp/moonpay", body),

  initiateQuidax: (body: OfframpInitRequest) =>
    post("/api/offramp/quidax", body),

  initiateRamphub: (body: OfframpInitRequest) =>
    post("/api/offramp/ramphub", body),

  initiateBreez: (body: OfframpInitRequest) =>
    post("/api/offramp/breez", body),

  /** Opens a MoneyGram Ramps widget session for the user's Stellar wallet. */
  initiateMoneyGram: async (): Promise<ApiResponse<MoneyGramSession>> => {
    const res = await apiFetch(
      "/api/offramp/moneygram",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-platform": "web" },
        body: "{}",
      },
      { signed: true },
    );
    return handleOfframpResponse(res) as Promise<ApiResponse<MoneyGramSession>>;
  },

  /** Sends the USDC the widget asked for; the backend reads destination and amount from MoneyGram. */
  fundMoneyGram: async (
    rampsTransactionId: string,
    body: {
      mgiTransactionId?: string;
      verificationCode?: string;
      verificationType?: string;
    } = {},
  ): Promise<ApiResponse<MoneyGramFunding>> => {
    const res = await apiFetch(
      `/api/offramp/moneygram/${encodeURIComponent(rampsTransactionId)}/fund`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-platform": "web" },
        body: JSON.stringify(
          Object.fromEntries(
            Object.entries(body).filter(([, value]) => value !== undefined),
          ),
        ),
      },
      { signed: true },
    );
    return handleOfframpResponse(res) as Promise<ApiResponse<MoneyGramFunding>>;
  },

  getMoneyGramFunding: async (
    rampsTransactionId: string,
  ): Promise<ApiResponse<MoneyGramFunding>> => {
    const res = await apiFetch(
      `/api/offramp/moneygram/${encodeURIComponent(rampsTransactionId)}/fund`,
      { method: "GET" },
    );
    return handleOfframpResponse(res) as Promise<ApiResponse<MoneyGramFunding>>;
  },

  /**
   * Centiiv Fund Destination
   */
  fundCentiiv: async (body: {
    transactionId: string;
  }): Promise<ApiResponse<{ success: boolean }>> => {
    const res = await apiFetch(
      "/api/offramp/centiiv/fund",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
      { signed: true },
    );
    return handleResponse(res);
  },
};

/**
 * --- Internal POST Helper ---
 */
async function post(
  endpoints: string | string[],
  body: OfframpInitRequest,
): Promise<ApiResponse<OfframpResponse>> {
  const candidates = Array.isArray(endpoints) ? endpoints : [endpoints];
  let lastResponse: Response | null = null;
  const requestBody = sanitizeOfframpPayload(body);

  for (const endpoint of candidates) {
    const res = await apiFetch(
      endpoint,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-platform": typeof window !== "undefined" ? "web" : "mobile",
        },
        body: JSON.stringify(requestBody),
      },
      { signed: true },
    );

    if (res.status !== 404 || endpoint === candidates[candidates.length - 1]) {
      return handleOfframpResponse(res);
    }

    lastResponse = res;
  }

  return handleOfframpResponse(lastResponse as Response);
}

async function handleOfframpResponse(
  response: Response,
): Promise<ApiResponse<OfframpResponse>> {
  const json = await response.json().catch(() => null);

  if (!response.ok) {
    const body = (json || {}) as OfframpErrorBody;
    const nestedError =
      typeof body.error === "object" && body.error ? body.error : null;
    const code = nestedError?.code || body.code;
    const message =
      body.message ||
      nestedError?.message ||
      (typeof body.error === "string" ? body.error : undefined) ||
      "Unable to initialize withdrawal";
    const availableMethods =
      body.availableMethods || nestedError?.availableMethods;
    const requestedVerificationType =
      nestedError?.verificationType || body.verificationType;
    const verificationType = requestedVerificationType
      ? requestedVerificationType === "sms_otp"
        ? "sms_otp"
        : requestedVerificationType === "totp"
          ? "totp"
          : "email_otp"
      : resolveVerificationType(availableMethods);
    const action = nestedError?.action || body.action;
    const verificationSignals = [
      code,
      body.message,
      typeof body.error === "string" ? body.error : nestedError?.message,
    ];
    const requiresVerification =
      response.status === 403 &&
      (verificationSignals.some(
        (value) =>
          typeof value === "string" &&
          value.toUpperCase().replaceAll(" ", "_") === "VERIFICATION_REQUIRED",
      ) ||
        Boolean(availableMethods?.length));

    if (requiresVerification) {
      throw new OfframpVerificationRequiredError(
        message === "VERIFICATION_REQUIRED" ? "Verification required" : message,
        verificationType,
        availableMethods,
        action,
      );
    }

    throw new OfframpApiError(message, code, response.status, {
      ...(nestedError || {}),
      ...body,
    });
  }

  return {
    success: true,
    data: json?.data !== undefined ? json.data : json,
    message: json?.message,
  };
}

async function postAction(
  endpoint: string,
): Promise<ApiResponse<OfframpResponse>> {
  const res = await apiFetch(
    endpoint,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    },
    { signed: true },
  );
  return handleOfframpResponse(res);
}

function sanitizeOfframpPayload(
  body: OfframpInitRequest,
): Record<string, unknown> {
  const payload = Object.fromEntries(
    Object.entries(body).filter(([, value]) => value !== undefined),
  );

  if (body.bankDetail) {
    payload.bankDetail = Object.fromEntries(
      Object.entries(body.bankDetail).filter(
        ([, value]) => value !== undefined,
      ),
    );
  }

  return payload;
}
