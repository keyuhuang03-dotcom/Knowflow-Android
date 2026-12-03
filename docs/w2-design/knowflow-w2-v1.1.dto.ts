/**
 * 知序 KnowFlow W2 共享 DTO · V1.1 联合签核候选版。
 * 与配套 OpenAPI 3.1 草案同步。TypeScript 类型不会执行格式、大小或归属校验。
 * 各状态值、Idempotency-Key 及空值规则见主文档。stateVersion 等待联合批准。
 * WAIT 使用 Retry-After 响应头；状态合并前同时校验会话代号和 stateVersion。
 */

export type ResourceId = string;

export type OperationId = string;

export type UtcTimestamp = string;

export type ResourcePath = string;

export type JobCursor = string;

export type JobStatus = "QUEUED" | "RUNNING" | "READY" | "FAILED" | "CANCELLED";

export type ExecutionMode = "FILE_CHECK" | "FIXTURE";

export type ImageMediaType = "image/jpeg" | "image/png" | "image/webp";

export type StateVersion = number;

export type InputVersion = 1;

export type LoginRequest = {
  username: string;
  password: string;
};

export type SessionUser = {
  id: ResourceId;
  name: string;
};

export type SessionView = {
  user: SessionUser;
  expiresAt: UtcTimestamp;
};

export type TokenSessionView = {
  user: SessionUser;
  expiresAt: UtcTimestamp;
  accessToken: string;
  tokenType: "Bearer";
};

export type AttachmentView = {
  attachmentId: ResourceId;
  state: "READY";
  mediaType: ImageMediaType;
  byteSize: number;
  contentPath: ResourcePath;
};

export type CreateIntakeRequest = {
  attachmentIds: Array<ResourceId>;
};

export type RetryIntakeRequest = {
  inputVersion: InputVersion;
  expectedStateVersion: StateVersion;
};

export type ListIntakeJobsQuery = {
  limit?: number;
  cursor?: JobCursor;
};

export type IntakeJobSummary = {
  jobId: ResourceId;
  batchId: ResourceId;
  executionMode: ExecutionMode;
  status: JobStatus;
  inputVersion: InputVersion;
  stateVersion: StateVersion;
  createdAt: UtcTimestamp;
  updatedAt: UtcTimestamp;
  completedAt: UtcTimestamp | null;
};

export type CreateIntakeView = {
  jobId: ResourceId;
  batchId: ResourceId;
  executionMode: ExecutionMode;
  status: JobStatus;
  inputVersion: InputVersion;
  stateVersion: StateVersion;
  createdAt: UtcTimestamp;
  updatedAt: UtcTimestamp;
  completedAt: UtcTimestamp | null;
  attachmentIds: Array<ResourceId>;
};

export type QueuedIntakeView = {
  jobId: ResourceId;
  batchId: ResourceId;
  executionMode: ExecutionMode;
  status: "QUEUED";
  inputVersion: InputVersion;
  stateVersion: StateVersion;
  createdAt: UtcTimestamp;
  updatedAt: UtcTimestamp;
  completedAt: null;
  attachmentIds: Array<ResourceId>;
};

export type IntakeJobList = {
  items: Array<IntakeJobSummary>;
  nextCursor: JobCursor | null;
};

export type JobFailureCode = "FILE_UNAVAILABLE" | "FILE_INTEGRITY_FAILED" | "WORKER_INTERRUPTED" | "CHECK_FAILED";

export type JobFailure = {
  code: JobFailureCode;
  message: string;
};

export type FileCheckResult = {
  schemaVersion: 1;
  inputVersion: InputVersion;
  verifiedPages: number;
  byteSize: number;
  mode: "FILE_CHECK";
};

export type FixtureResult = {
  schemaVersion: 1;
  inputVersion: InputVersion;
  verifiedPages: number;
  byteSize: number;
  mode: "FIXTURE";
};

export type ActiveIntakeJob = {
  jobId: ResourceId;
  batchId: ResourceId;
  executionMode: ExecutionMode;
  status: "QUEUED" | "RUNNING";
  inputVersion: InputVersion;
  stateVersion: StateVersion;
  createdAt: UtcTimestamp;
  updatedAt: UtcTimestamp;
  completedAt: null;
  attachmentIds: Array<ResourceId>;
  attempts: number;
  maxAttempts: 3;
  pollAfterMs: number;
  canRetry: false;
  result: null;
  error: null;
};

export type QueuedIntakeJob = {
  jobId: ResourceId;
  batchId: ResourceId;
  executionMode: ExecutionMode;
  status: "QUEUED";
  inputVersion: InputVersion;
  stateVersion: StateVersion;
  createdAt: UtcTimestamp;
  updatedAt: UtcTimestamp;
  completedAt: null;
  attachmentIds: Array<ResourceId>;
  attempts: 0;
  maxAttempts: 3;
  pollAfterMs: number;
  canRetry: false;
  result: null;
  error: null;
};

export type ReadyFileCheckJob = {
  jobId: ResourceId;
  batchId: ResourceId;
  executionMode: "FILE_CHECK";
  status: "READY";
  inputVersion: InputVersion;
  stateVersion: StateVersion;
  createdAt: UtcTimestamp;
  updatedAt: UtcTimestamp;
  completedAt: UtcTimestamp;
  attachmentIds: Array<ResourceId>;
  attempts: number;
  maxAttempts: 3;
  pollAfterMs: null;
  canRetry: false;
  result: FileCheckResult;
  error: null;
};

export type ReadyFixtureJob = {
  jobId: ResourceId;
  batchId: ResourceId;
  executionMode: "FIXTURE";
  status: "READY";
  inputVersion: InputVersion;
  stateVersion: StateVersion;
  createdAt: UtcTimestamp;
  updatedAt: UtcTimestamp;
  completedAt: UtcTimestamp;
  attachmentIds: Array<ResourceId>;
  attempts: number;
  maxAttempts: 3;
  pollAfterMs: null;
  canRetry: false;
  result: FixtureResult;
  error: null;
};

export type FailedIntakeJob = {
  jobId: ResourceId;
  batchId: ResourceId;
  executionMode: ExecutionMode;
  status: "FAILED";
  inputVersion: InputVersion;
  stateVersion: StateVersion;
  createdAt: UtcTimestamp;
  updatedAt: UtcTimestamp;
  completedAt: null;
  attachmentIds: Array<ResourceId>;
  attempts: number;
  maxAttempts: 3;
  pollAfterMs: null;
  canRetry: boolean;
  result: null;
  error: JobFailure;
};

export type CancelledIntakeJob = {
  jobId: ResourceId;
  batchId: ResourceId;
  executionMode: ExecutionMode;
  status: "CANCELLED";
  inputVersion: InputVersion;
  stateVersion: StateVersion;
  createdAt: UtcTimestamp;
  updatedAt: UtcTimestamp;
  completedAt: null;
  attachmentIds: Array<ResourceId>;
  attempts: number;
  maxAttempts: 3;
  pollAfterMs: null;
  canRetry: false;
  result: null;
  error: null;
};

export type IntakeJobView = ActiveIntakeJob | ReadyFileCheckJob | ReadyFixtureJob | FailedIntakeJob | CancelledIntakeJob;

export type OperationKind = "UPLOAD_ATTACHMENT" | "CREATE_INTAKE" | "RETRY_INTAKE";

export type AttachmentOperationResult = {
  resourceType: "ATTACHMENT";
  resourceId: ResourceId;
  path: ResourcePath;
};

export type IntakeOperationResult = {
  resourceType: "INTAKE_JOB";
  resourceId: ResourceId;
  path: ResourcePath;
};

export type OperationResult = AttachmentOperationResult | IntakeOperationResult;

export type StagingWaitOperation = {
  operationId: OperationId;
  kind: "UPLOAD_ATTACHMENT";
  state: "STAGING";
  nextAction: "WAIT";
  result: null;
};

export type StagingResendOperation = {
  operationId: OperationId;
  kind: "UPLOAD_ATTACHMENT";
  state: "STAGING";
  nextAction: "RESEND_SAME_FILE";
  result: null;
};

export type StagingOperation = StagingWaitOperation | StagingResendOperation;

export type CommittedUploadOperation = {
  operationId: OperationId;
  kind: "UPLOAD_ATTACHMENT";
  state: "COMMITTED";
  nextAction: null;
  result: AttachmentOperationResult;
};

export type CommittedIntakeOperation = {
  operationId: OperationId;
  kind: "CREATE_INTAKE" | "RETRY_INTAKE";
  state: "COMMITTED";
  nextAction: null;
  result: IntakeOperationResult;
};

export type CommittedOperation = CommittedUploadOperation | CommittedIntakeOperation;

export type RemovedOperation = {
  operationId: OperationId;
  kind: OperationKind;
  state: "REMOVED";
  nextAction: null;
  result: null;
};

export type OperationView = StagingOperation | CommittedOperation | RemovedOperation;

export type ApiErrorCode = "INVALID_REQUEST" | "INVALID_IDEMPOTENCY_KEY" | "INVALID_CURSOR" | "INVALID_CREDENTIALS" | "SESSION_INVALID" | "ORIGIN_NOT_ALLOWED" | "RESOURCE_NOT_FOUND" | "BODY_READ_TIMEOUT" | "IDEMPOTENCY_CONFLICT" | "ATTACHMENT_NOT_READY" | "JOB_STATE_CHANGED" | "JOB_NOT_RETRYABLE" | "RESOURCE_REMOVED" | "REQUEST_TOO_LARGE" | "FILE_TOO_LARGE" | "BATCH_LIMIT_EXCEEDED" | "UNSUPPORTED_MEDIA_TYPE" | "INVALID_IMAGE" | "RATE_LIMITED" | "INTERNAL_ERROR" | "SERVICE_UNAVAILABLE" | "UPLOAD_CAPACITY_REACHED" | "ATTACHMENT_UNAVAILABLE";

export type ApiErrorResponse = {
  error: {
    code: ApiErrorCode;
    message: string;
    requestId: string;
  };
};

export type StagingOperationResponse = {
  data: StagingWaitOperation;
};

export type OperationResponse = {
  data: OperationView;
};

export type SessionResponse = {
  data: SessionView;
};

export type TokenSessionResponse = {
  data: TokenSessionView;
};

export type AttachmentResponse = {
  data: AttachmentView;
};

export type QueuedIntakeResponse = {
  data: QueuedIntakeView;
};

export type CreateIntakeResponse = {
  data: CreateIntakeView;
};

export type IntakeJobListResponse = {
  data: IntakeJobList;
};

export type IntakeJobResponse = {
  data: IntakeJobView;
};

export type QueuedIntakeJobResponse = {
  data: QueuedIntakeJob;
};

/** 传输层的 multipart 附件域。设备文件句柄由 Android 负责人决定。 */
export const uploadFileField = "file" as const;
export const idempotencyHeader = "Idempotency-Key" as const;
export const expectedUserHeader = "X-Expected-User-Id" as const;
export const apiPrefix = "/api/v1" as const;
