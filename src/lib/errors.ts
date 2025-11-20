export type ErrorOptions = {
  status?: number;
  code?: string;
  details?: Record<string, unknown> | undefined;
};

export class AppError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: Record<string, unknown> | undefined;

  constructor(message: string, options: ErrorOptions = {}) {
    super(message);
    this.status = options.status ?? 500;
    this.code = options.code ?? "internal_error";
    this.details = options.details;
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource not found") {
    super(message, { status: 404, code: "not_found" });
  }
}

export class ConflictError extends AppError {
  constructor(message = "Conflicting state") {
    super(message, { status: 409, code: "conflict" });
  }
}

export class BadRequestError extends AppError {
  constructor(
    message = "Invalid request",
    details?: Record<string, unknown> | undefined,
  ) {
    const baseOptions: ErrorOptions = { status: 400, code: "bad_request" };
    super(message, details ? { ...baseOptions, details } : baseOptions);
  }
}

