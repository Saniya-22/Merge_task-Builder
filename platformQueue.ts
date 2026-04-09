import { Queue } from "bullmq";
import { Redis } from "ioredis";
import { PLATFORM_QUEUE_NAME, createRedisConnection } from "@mergetasks/queues";

let queue: Queue | null = null;
let redis: Redis | null = null;

export function getPlatformQueue(): Queue {
  if (!queue) {
    redis = createRedisConnection();
    queue = new Queue(PLATFORM_QUEUE_NAME, { connection: redis });
  }
  return queue;
}

export async function closePlatformQueue(): Promise<void> {
  await queue?.close();
  queue = null;
  if (redis) {
    await redis.quit();
    redis = null;
  }
}
