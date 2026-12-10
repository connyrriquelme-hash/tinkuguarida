import type { AulaRoom } from "./aula-room.js";

export interface Env {
  AULA_ROOM: DurableObjectNamespace<AulaRoom>;
  DB: D1Database;
  ARTIFACTS: R2Bucket;
  AI?: Ai;
  ENVIRONMENT: string;
  PRIVACY_MODE: string;
}
