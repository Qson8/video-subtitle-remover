import { Hono } from "hono";
import type { Env, TaskRecord } from "./types";

const app = new Hono<{ Bindings: Env }>();

const MAX_BYTES = 15 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/jpg"]);
const TASK_TTL_SEC = 7 * 24 * 3600;
const DEFAULT_DAILY_LIMIT = 30;

type HonoCtx = {
  env: Env;
  req: { header: (n: string) => string | undefined };
  json: (body: unknown, status?: number, headers?: Record<string, string>) => Response;
};

function corsHeaders(c: HonoCtx) {
  const allowed = (c.env.ALLOWED_ORIGINS || "*").split(",").map((s) => s.trim());
  const origin = c.req.header("Origin") || "";
  const allowOrigin =
    allowed.includes("*") || allowed.includes(origin) ? origin || "*" : allowed[0] || "*";
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
  };
}

function json(c: HonoCtx, body: unknown, status = 200) {
  return c.json(body, status, corsHeaders(c));
}

function publicUrl(env: Env, key: string): string {
  const base = env.R2_PUBLIC_BASE.replace(/\/$/, "");
  return `${base}/${key}`;
}

function clientIp(c: { req: { header: (n: string) => string | undefined } }): string {
  return (
    c.req.header("CF-Connecting-IP") ||
    c.req.header("X-Forwarded-For")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

async function saveTask(env: Env, task: TaskRecord): Promise<void> {
  await env.TASKS.put(`task:${task.id}`, JSON.stringify(task), {
    expirationTtl: TASK_TTL_SEC,
  });
}

async function loadTask(env: Env, id: string): Promise<TaskRecord | null> {
  const raw = await env.TASKS.get(`task:${id}`);
  if (!raw) return null;
  return JSON.parse(raw) as TaskRecord;
}

async function verifyTurnstile(env: Env, token: string, ip: string): Promise<boolean> {
  if (!env.TURNSTILE_SECRET_KEY) return true;
  if (!token) return false;

  const body = new URLSearchParams({
    secret: env.TURNSTILE_SECRET_KEY,
    response: token,
    remoteip: ip,
  });

  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const data = (await res.json()) as { success?: boolean };
  return !!data.success;
}

async function checkRateLimit(env: Env, ip: string): Promise<{ ok: boolean; remaining: number }> {
  const limit = parseInt(env.DAILY_FREE_LIMIT || String(DEFAULT_DAILY_LIMIT), 10) || DEFAULT_DAILY_LIMIT;
  const key = `rate:${ip}:${todayKey()}`;
  const raw = await env.TASKS.get(key);
  const count = raw ? parseInt(raw, 10) : 0;
  if (count >= limit) {
    return { ok: false, remaining: 0 };
  }
  await env.TASKS.put(key, String(count + 1), { expirationTtl: 86400 * 2 });
  return { ok: true, remaining: limit - count - 1 };
}

async function peekRateLimit(env: Env, ip: string): Promise<{ remaining: number; dailyLimit: number }> {
  const dailyLimit = parseInt(env.DAILY_FREE_LIMIT || String(DEFAULT_DAILY_LIMIT), 10) || DEFAULT_DAILY_LIMIT;
  const key = `rate:${ip}:${todayKey()}`;
  const raw = await env.TASKS.get(key);
  const count = raw ? parseInt(raw, 10) : 0;
  return { remaining: Math.max(0, dailyLimit - count), dailyLimit };
}

async function createReplicatePrediction(
  env: Env,
  imageUrl: string,
  areas: string,
  mode: string,
): Promise<{ id: string; urls: { get: string }; status?: string; output?: string | string[] }> {
  const res = await fetch("https://api.replicate.com/v1/predictions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.REPLICATE_API_TOKEN}`,
      "Content-Type": "application/json",
      Prefer: "wait=1",
    },
    body: JSON.stringify({
      version: env.REPLICATE_MODEL_VERSION,
      input: { image: imageUrl, areas, mode },
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Replicate 创建任务失败: ${res.status} ${text}`);
  }
  return (await res.json()) as { id: string; urls: { get: string }; status?: string; output?: string | string[] };
}

async function pollReplicate(env: Env, pollUrl: string) {
  const res = await fetch(pollUrl, {
    headers: { Authorization: `Bearer ${env.REPLICATE_API_TOKEN}` },
  });
  if (!res.ok) throw new Error(`Replicate 轮询失败: ${res.status}`);
  return (await res.json()) as { status: string; output?: string | string[]; error?: string };
}

async function finalizeResult(env: Env, task: TaskRecord, outputUrl: string): Promise<TaskRecord> {
  const resImg = await fetch(outputUrl);
  if (!resImg.ok) throw new Error(`下载推理结果失败: ${resImg.status}`);
  const resultKey = `result/${task.id}.png`;
  await env.IMG_BUCKET.put(resultKey, await resImg.arrayBuffer(), {
    httpMetadata: { contentType: "image/png" },
  });
  task.status = "succeeded";
  task.resultKey = resultKey;
  task.downloadUrl = publicUrl(env, resultKey);
  task.updatedAt = Date.now();
  await saveTask(env, task);
  return task;
}

async function syncTask(env: Env, task: TaskRecord): Promise<TaskRecord> {
  if (task.status === "succeeded" || task.status === "failed") return task;
  if (!task.replicatePollUrl) return task;

  const pred = await pollReplicate(env, task.replicatePollUrl);
  if (pred.status === "succeeded") {
    const out = pred.output;
    const url = Array.isArray(out) ? out[0] : out;
    if (!url || typeof url !== "string") {
      task.status = "failed";
      task.error = "推理结果为空";
    } else {
      return finalizeResult(env, task, url);
    }
  } else if (pred.status === "failed" || pred.status === "canceled") {
    task.status = "failed";
    task.error = pred.error || `Replicate 状态: ${pred.status}`;
  } else {
    task.status = "processing";
  }
  task.updatedAt = Date.now();
  await saveTask(env, task);
  return task;
}

app.options("*", (c) => c.body(null, 204, corsHeaders(c)));

app.get("/api/health", async (c) => {
  const ip = clientIp(c);
  const rate = await peekRateLimit(c.env, ip);
  return json(c, {
    ok: true,
    turnstile: !!c.env.TURNSTILE_SECRET_KEY,
    dailyLimit: rate.dailyLimit,
    remaining: rate.remaining,
  });
});

app.post("/api/remove", async (c) => {
  try {
    const ip = clientIp(c);
    const form = await c.req.parseBody();
    const imgFile = form["img"];
    const areas = String(form["areas"] || "0.88,0.99,0.15,0.85");
    const mode = String(form["mode"] || "sttn-auto");
    const turnstile = String(form["turnstile"] || "");

    if (!(imgFile instanceof File)) {
      return json(c, { error: "请上传图片文件" }, 400);
    }
    if (!ALLOWED_TYPES.has(imgFile.type)) {
      return json(c, { error: "仅支持 JPG / PNG" }, 400);
    }
    if (imgFile.size > MAX_BYTES) {
      return json(c, { error: "图片不能超过 15MB" }, 400);
    }
    if (!["sttn-auto", "lama"].includes(mode)) {
      return json(c, { error: "mode 无效" }, 400);
    }

    const turnstileOk = await verifyTurnstile(c.env, turnstile, ip);
    if (!turnstileOk) {
      return json(c, { error: "人机验证失败，请重试" }, 403);
    }

    const rate = await checkRateLimit(c.env, ip);
    if (!rate.ok) {
      return json(c, { error: "今日免费次数已用完，请明天再试" }, 429);
    }

    const id = crypto.randomUUID();
    const ext = imgFile.type.includes("png") ? "png" : "jpg";
    const originKey = `origin/${id}.${ext}`;
    await c.env.IMG_BUCKET.put(originKey, await imgFile.arrayBuffer(), {
      httpMetadata: { contentType: imgFile.type },
    });

    const imageUrl = publicUrl(c.env, originKey);
    const pred = await createReplicatePrediction(c.env, imageUrl, areas, mode);

    const now = Date.now();
    const task: TaskRecord = {
      id,
      status: "processing",
      createdAt: now,
      updatedAt: now,
      originKey,
      replicateId: pred.id,
      replicatePollUrl: pred.urls.get,
      areas,
      mode,
    };

    if (pred.status === "succeeded" && pred.output) {
      const url = Array.isArray(pred.output) ? pred.output[0] : pred.output;
      if (url) {
        const done = await finalizeResult(c.env, task, url);
        return json(c, {
          success: true,
          taskId: id,
          status: "succeeded",
          download: done.downloadUrl,
          remaining: rate.remaining,
        });
      }
    }

    await saveTask(c.env, task);
    return json(c, {
      success: true,
      taskId: id,
      status: task.status,
      pollUrl: `/api/tasks/${id}`,
      remaining: rate.remaining,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "服务器错误";
    return json(c, { error: message }, 500);
  }
});

app.get("/api/tasks/:id", async (c) => {
  try {
    const id = c.req.param("id");
    let task = await loadTask(c.env, id);
    if (!task) return json(c, { error: "任务不存在" }, 404);
    task = await syncTask(c.env, task);
    return json(c, {
      taskId: task.id,
      status: task.status,
      download: task.downloadUrl,
      error: task.error,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "服务器错误";
    return json(c, { error: message }, 500);
  }
});

/** R2 定时清理：删除 7 天前的 origin/ 与 result/ 对象 */
async function cleanupOldR2Objects(bucket: R2Bucket, maxAgeMs: number): Promise<number> {
  const cutoff = Date.now() - maxAgeMs;
  let deleted = 0;
  let cursor: string | undefined;

  do {
    const listed = await bucket.list({ prefix: "origin/", cursor, limit: 200 });
    for (const obj of listed.objects) {
      if (obj.uploaded && obj.uploaded.getTime() < cutoff) {
        await bucket.delete(obj.key);
        deleted++;
      }
    }
    cursor = listed.truncated ? listed.cursor : undefined;
  } while (cursor);

  cursor = undefined;
  do {
    const listed = await bucket.list({ prefix: "result/", cursor, limit: 200 });
    for (const obj of listed.objects) {
      if (obj.uploaded && obj.uploaded.getTime() < cutoff) {
        await bucket.delete(obj.key);
        deleted++;
      }
    }
    cursor = listed.truncated ? listed.cursor : undefined;
  } while (cursor);

  return deleted;
}

export default {
  fetch: app.fetch,
  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(cleanupOldR2Objects(env.IMG_BUCKET, 7 * 24 * 3600 * 1000));
  },
};
