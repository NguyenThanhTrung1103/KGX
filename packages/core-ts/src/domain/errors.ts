// Approved safe error codes (TDD §C.3) and P10 envelope. Estimator codes omitted (OD-01=C).
export const SAFE_ERROR_STATUS = {
  MALFORMED_JSON: 400, INVALID_CURSOR: 400, UNSUPPORTED_TEMPLATE_VERSION: 400,
  AUTH_REQUIRED: 401, SESSION_EXPIRED: 401, INVALID_CREDENTIALS: 401,
  CSRF_INVALID: 403, ORIGIN_FORBIDDEN: 403,
  NOT_FOUND: 404,
  REVISION_CONFLICT: 409, DUPLICATE_PROJECT_SLUG: 409, DUPLICATE_PROJECT_CODE: 409,
  IDEMPOTENCY_PAYLOAD_CONFLICT: 409, HOMEPAGE_REFERENCE_CONFLICT: 409,
  IMPORT_NOT_CONFIRMABLE: 409, IMPORT_PREVIEW_EXPIRED: 409, NOTIFICATION_NOT_RETRYABLE: 409,
  PAYLOAD_TOO_LARGE: 413, IMAGE_PIXEL_LIMIT: 413, CSV_ROW_LIMIT: 413,
  UNSUPPORTED_MEDIA_TYPE: 415, INVALID_IMAGE_CONTENT: 415,
  VALIDATION_FAILED: 422, PUBLICATION_REQUIREMENTS_NOT_MET: 422, MEDIA_NOT_READY: 422,
  MEDIA_REFERENCE_INVALID: 422, URL_CHANGE_ACK_REQUIRED: 422,
  CSV_SCHEMA_INVALID: 422, CSV_DUPLICATE_ROW: 422, REMOTE_SOURCE_FORBIDDEN: 422,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
  // WP-01 scaffold only: marks contract routes whose handler lands in a later WP. Not a business code.
  NOT_IMPLEMENTED: 501,
  DATABASE_BUSY: 503, STORAGE_UNAVAILABLE: 503, DEPENDENCY_TIMEOUT: 503
} as const;

export type SafeErrorCode = keyof typeof SAFE_ERROR_STATUS;

export interface FieldError {
  path: string;
  code: string;
  message: string;
}

export interface ErrorBody {
  error: { code: SafeErrorCode; message: string; requestId: string; fieldErrors?: FieldError[] };
}

// Generic, input-independent Vietnamese messages (never echo request data, SQL, stack or provider bodies).
const MESSAGE_BY_STATUS: Record<number, string> = {
  400: 'Yêu cầu không hợp lệ.',
  401: 'Cần đăng nhập để tiếp tục.',
  403: 'Yêu cầu bị từ chối.',
  404: 'Không tìm thấy nội dung.',
  409: 'Dữ liệu đã thay đổi hoặc bị trùng.',
  413: 'Dữ liệu quá lớn.',
  415: 'Định dạng không được hỗ trợ.',
  422: 'Dữ liệu chưa hợp lệ.',
  429: 'Quá nhiều yêu cầu, vui lòng thử lại sau.',
  500: 'Đã có lỗi hệ thống.',
  501: 'Chức năng đang được xây dựng.',
  503: 'Hệ thống đang bận, vui lòng thử lại sau.'
};

const MAX_FIELD_ERRORS = 100;

// Non-business infrastructure failure (e.g. unexpected DB constraint/syntax error). Client sees only
// INTERNAL_ERROR; `diagnosticCode` (UPPER_SNAKE, no SQL/table/PII) is the only detail that may be logged;
// the original error is kept as `cause` for local debugging and is never serialized.
export class InfrastructureError extends Error {
  readonly diagnosticCode: string;
  constructor(diagnosticCode: string, options?: { cause?: unknown }) {
    super(diagnosticCode, options);
    this.name = 'InfrastructureError';
    this.diagnosticCode = /^[A-Z][A-Z0-9_]{0,63}$/.test(diagnosticCode) ? diagnosticCode : 'DB_UNKNOWN';
  }
}

export class AppError extends Error {
  readonly code: SafeErrorCode;
  readonly status: number;
  readonly fieldErrors: FieldError[] | undefined;

  constructor(code: SafeErrorCode, fieldErrors?: FieldError[]) {
    super(code);
    this.name = 'AppError';
    this.code = code;
    this.status = SAFE_ERROR_STATUS[code];
    this.fieldErrors = fieldErrors?.slice(0, MAX_FIELD_ERRORS);
  }
}

export function toErrorBody(err: unknown, requestId: string): ErrorBody {
  const safe = err instanceof AppError ? err : new AppError('INTERNAL_ERROR');
  const body: ErrorBody = {
    error: { code: safe.code, message: MESSAGE_BY_STATUS[safe.status] ?? 'Đã có lỗi hệ thống.', requestId }
  };
  if (safe.fieldErrors?.length) body.error.fieldErrors = safe.fieldErrors;
  return body;
}
