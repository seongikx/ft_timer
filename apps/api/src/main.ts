import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from "@nestjs/platform-fastify";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";

import { AppModule } from "./app.module.js";
import { SafeExceptionFilter } from "./common/filters/safe-exception.filter.js";

const DISPLAY_RATE_WINDOW_MS = 60_000;
const DISPLAY_RATE_LIMIT = 120;
const RATE_BUCKET_CAP = 1_000;

async function bootstrap() {
  const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS ?? 0);
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({
      trustProxy:
        Number.isInteger(trustProxyHops) && trustProxyHops > 0
          ? (_address: string, hop: number) => hop < trustProxyHops
          : false,
    }),
  );
  const config = app.get(ConfigService);

  app.enableShutdownHooks();
  app.useGlobalFilters(new SafeExceptionFilter());
  app.enableCors({
    methods: ["GET", "HEAD", "POST", "PUT", "DELETE", "OPTIONS"],
    origin: config
      .getOrThrow<string>("CORS_ORIGIN")
      .split(",")
      .map((origin) => origin.trim()),
  });
  app.setGlobalPrefix("v1");

  const fastify = app.getHttpAdapter().getInstance();
  const rateBuckets = new Map<string, { count: number; resetAt: number }>();

  fastify.addHook("onRequest", async (request, reply) => {
    const path = request.url.split("?")[0] ?? "";
    if (!path.startsWith("/v1/display-games/")) return;

    const now = Date.now();
    const key = request.ip || "unknown";
    let bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      if (rateBuckets.size >= RATE_BUCKET_CAP) {
        for (const [k, v] of rateBuckets) {
          if (v.resetAt <= now) rateBuckets.delete(k);
        }
        if (rateBuckets.size >= RATE_BUCKET_CAP) {
          const oldest = rateBuckets.keys().next().value;
          if (oldest !== undefined) rateBuckets.delete(oldest);
        }
      }
      bucket = { count: 0, resetAt: now + DISPLAY_RATE_WINDOW_MS };
      rateBuckets.set(key, bucket);
    }

    bucket.count += 1;
    if (bucket.count > DISPLAY_RATE_LIMIT) {
      const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1_000));
      return reply.code(429).header("retry-after", String(retryAfter)).send({
        statusCode: 429,
        message: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.",
      });
    }
  });

  fastify.addHook("onSend", async (_request, reply, payload) => {
    void reply
      .header("x-content-type-options", "nosniff")
      .header("x-frame-options", "DENY")
      .header("referrer-policy", "no-referrer")
      .header("permissions-policy", "camera=(), microphone=(), geolocation=()");
    return payload;
  });

  if (config.get<string>("NODE_ENV") !== "production") {
    const swaggerConfig = new DocumentBuilder()
      .setTitle("FT Blind API")
      .setDescription("홀덤 토너먼트 운영 및 실시간 화면 동기화 API")
      .setVersion("1.0")
      .addBearerAuth()
      .build();
    SwaggerModule.setup(
      "docs",
      app,
      SwaggerModule.createDocument(app, swaggerConfig),
    );
  }

  const host =
    config.get<string>("API_HOST") ||
    (config.get<string>("AUTH_MODE") === "development"
      ? "127.0.0.1"
      : "0.0.0.0");
  await app.listen(config.getOrThrow<number>("API_PORT"), host);
}

await bootstrap();
