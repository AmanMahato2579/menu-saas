import Redis from "ioredis";

interface FallbackAttempt {
  failures: number;
  lockedUntil: number;
}

const fallbackAttempts = new Map<string, FallbackAttempt>();
const fallbackIpWindows = new Map<string, { count: number; resetAt: number }>();

let redis: Redis | null = null;
let redisUnavailable = false;

const START_WINDOW_MS = 30_000;
const MAX_WINDOW_MS = 30 * 60_000;
const MAX_FAILURES = 5;

function getRedis(): Redis | null {
  const url = process.env.REDIS_URL?.trim();
  if (!url) return null;
  if (redisUnavailable) return null;
  if (redis) return redis;

  redis = new Redis(url, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    enableReadyCheck: true,
  });
  redis.on("error", () => {
    redisUnavailable = true;
  });
  return redis;
}

async function redisCommand(command: () => Promise<number>): Promise<number | null> {
  const client = getRedis();
  if (!client) return null;
  try {
    if (client.status === "wait") await client.connect();
    return await command();
  } catch {
    redisUnavailable = true;
    return null;
  }
}

export async function isEmailLoginLocked(email: string): Promise<boolean> {
  const key = email.trim().toLowerCase();
  const result = await redisCommand(async () => {
    const client = getRedis();
    if (!client) return -1;
    return Number(await client.eval(
      "return redis.call('EXISTS', KEYS[1])",
      1,
      `login:email:${key}:lock`,
    ));
  });
  if (result !== null && result >= 0) return result === 1;

  const record = fallbackAttempts.get(key);
  return !!record && record.lockedUntil > Date.now();
}

export async function recordEmailLoginFailure(email: string): Promise<void> {
  const key = email.trim().toLowerCase();
  const result = await redisCommand(async () => {
    const client = getRedis();
    if (!client) return -1;
    return Number(await client.eval(
      `local failures = redis.call('INCR', KEYS[1])
       redis.call('PEXPIRE', KEYS[1], ARGV[4])
       if failures >= tonumber(ARGV[1]) then
         local exponent = failures - tonumber(ARGV[1])
         if exponent > 10 then exponent = 10 end
         local windowMs = tonumber(ARGV[2]) * (2 ^ exponent)
         if windowMs > tonumber(ARGV[3]) then windowMs = tonumber(ARGV[3]) end
         redis.call('PSETEX', KEYS[2], windowMs, '1')
       end
       return failures`,
      2,
      `login:email:${key}:failures`,
      `login:email:${key}:lock`,
      String(MAX_FAILURES),
      String(START_WINDOW_MS),
      String(MAX_WINDOW_MS),
      String(MAX_WINDOW_MS),
    ));
  });
  if (result !== null && result >= 0) return;

  const now = Date.now();
  const record = fallbackAttempts.get(key);
  const failures = (record?.failures ?? 0) + 1;
  const exponent = failures - MAX_FAILURES;
  const windowMs = failures >= MAX_FAILURES
    ? Math.min(START_WINDOW_MS * Math.pow(2, Math.max(0, exponent)), MAX_WINDOW_MS)
    : 0;
  fallbackAttempts.set(key, {
    failures,
    lockedUntil: failures >= MAX_FAILURES ? now + Math.max(windowMs, START_WINDOW_MS) : 0,
  });
}

export async function clearEmailLoginFailures(email: string): Promise<void> {
  const key = email.trim().toLowerCase();
  const cleared = await redisCommand(async () => {
    const client = getRedis();
    if (!client) return -1;
    return Number(await client.del(
      `login:email:${key}:failures`,
      `login:email:${key}:lock`,
    ));
  });
  if (cleared !== null && cleared >= 0) return;
  fallbackAttempts.delete(key);
}

export async function consumeLoginIpWindow(ip: string, limit = 30, windowMs = 60_000): Promise<boolean> {
  const key = ip.trim() || "unknown";
  const allowed = await redisCommand(async () => {
    const client = getRedis();
    if (!client) return -1;
    return Number(await client.eval(
      `local count = redis.call('INCR', KEYS[1])
       if count == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[2]) end
       if count <= tonumber(ARGV[1]) then return 1 end
       return 0`,
      1,
      `login:ip:${key}`,
      String(limit),
      String(windowMs),
    ));
  });
  if (allowed !== null && allowed >= 0) return allowed === 1;

  const now = Date.now();
  const record = fallbackIpWindows.get(key);
  if (!record || record.resetAt <= now) {
    fallbackIpWindows.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (record.count >= limit) return false;
  record.count += 1;
  return true;
}
