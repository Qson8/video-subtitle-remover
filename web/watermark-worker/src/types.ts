export type TaskStatus = "queued" | "processing" | "succeeded" | "failed";

export interface TaskRecord {
  id: string;
  status: TaskStatus;
  createdAt: number;
  updatedAt: number;
  originKey: string;
  resultKey?: string;
  downloadUrl?: string;
  replicateId?: string;
  replicatePollUrl?: string;
  areas: string;
  mode: string;
  error?: string;
}

export interface Env {
  IMG_BUCKET: R2Bucket;
  TASKS: KVNamespace;
  REPLICATE_API_TOKEN: string;
  REPLICATE_MODEL_VERSION: string;
  R2_PUBLIC_BASE: string;
  ALLOWED_ORIGINS: string;
  TURNSTILE_SECRET_KEY?: string;
  DAILY_FREE_LIMIT?: string;
}
