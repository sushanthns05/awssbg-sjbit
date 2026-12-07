export type AppErrorCode =
  | "NOT_FOUND"
  | "CLOSED"
  | "FULL"
  | "DUPLICATE"
  | "INVALID_TRANSITION"
  | "CONFLICT"
  | "CAPACITY_BELOW_ALLOCATED"
  | "FORBIDDEN"
  | "RATE_LIMITED"
  | "VALIDATION"
  | "OFFER_ENDED";

const HTTP: Record<AppErrorCode, number> = {
  NOT_FOUND: 404,
  CLOSED: 403,
  FULL: 409,
  DUPLICATE: 409,
  INVALID_TRANSITION: 409,
  CONFLICT: 409,
  CAPACITY_BELOW_ALLOCATED: 409,
  FORBIDDEN: 403,
  RATE_LIMITED: 429,
  VALIDATION: 400,
  OFFER_ENDED: 410,
};

export class AppError extends Error {
  constructor(
    public code: AppErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "AppError";
  }
  get status() {
    return HTTP[this.code];
  }
}

export function isUniqueViolation(e: unknown): e is { code: "P2002"; meta?: { target?: string[] | string } } {
  return typeof e === "object" && e !== null && (e as { code?: string }).code === "P2002";
}
