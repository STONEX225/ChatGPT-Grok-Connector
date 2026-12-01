export type ConnectorErrorCode =
  | "INVALID_INPUT"
  | "INVALID_PROVIDER"
  | "CONFIGURATION"
  | "RATE_LIMITED"
  | "TIMEOUT"
  | "ABORTED"
  | "PROVIDER_ERROR"
  | "QUOTA_EXCEEDED"
  | "INVALID_RESPONSE";

export class ConnectorError extends Error {
  constructor(
    message: string,
    public readonly code: ConnectorErrorCode,
    public readonly provider?: string,
    public readonly status?: number,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "ConnectorError";
  }
}

export function getErrorDetails(error: unknown): {
  code: ConnectorErrorCode | "UNKNOWN";
  message: string;
  provider?: string;
  status?: number;
} {
  if (error instanceof ConnectorError) {
    return {
      code: error.code,
      message: error.message,
      ...(error.provider ? { provider: error.provider } : {}),
      ...(error.status ? { status: error.status } : {}),
    };
  }
  return { code: "UNKNOWN", message: error instanceof Error ? error.message : "Unknown error" };
}
