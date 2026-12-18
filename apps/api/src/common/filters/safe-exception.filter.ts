import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import type { FastifyReply } from "fastify";

const PG_ERROR_MAP: Record<string, { status: number; message: string }> = {
  "23505": {
    status: HttpStatus.CONFLICT,
    message: "이미 존재하거나 충돌하는 데이터입니다.",
  },
  "23503": {
    status: HttpStatus.BAD_REQUEST,
    message: "연결된 데이터가 있어 처리할 수 없습니다.",
  },
  "22P02": {
    status: HttpStatus.BAD_REQUEST,
    message: "잘못된 ID 또는 요청 형식입니다.",
  },
  "22001": {
    status: HttpStatus.BAD_REQUEST,
    message: "입력 값이 허용 범위를 벗어났습니다.",
  },
  "22003": {
    status: HttpStatus.BAD_REQUEST,
    message: "입력 값이 허용 범위를 벗어났습니다.",
  },
};

@Catch()
export class SafeExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(SafeExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const reply = host.switchToHttp().getResponse<FastifyReply>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      void reply
        .status(status)
        .send(
          typeof body === "string"
            ? { statusCode: status, message: body }
            : body,
        );
      return;
    }

    const pgCode = extractPgCode(exception);
    if (pgCode && PG_ERROR_MAP[pgCode]) {
      const mapped = PG_ERROR_MAP[pgCode];
      void reply.status(mapped.status).send({
        statusCode: mapped.status,
        message: mapped.message,
      });
      return;
    }

    this.logger.error(formatSafeError(exception, pgCode));
    void reply.status(HttpStatus.INTERNAL_SERVER_ERROR).send({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: "Internal server error",
    });
  }
}

function extractPgCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  if ("code" in error && typeof error.code === "string") return error.code;
  if (
    "cause" in error &&
    typeof error.cause === "object" &&
    error.cause !== null &&
    "code" in error.cause &&
    typeof error.cause.code === "string"
  ) {
    return error.cause.code;
  }
  return undefined;
}

function formatSafeError(error: unknown, pgCode?: string): string {
  if (typeof error !== "object" || error === null) {
    return `Unhandled non-object exception`;
  }
  const name = error instanceof Error ? error.name : "Error";
  const hasQuery = "query" in error;
  const causeMessage =
    "cause" in error && error.cause instanceof Error
      ? error.cause.message
      : undefined;
  const rawMessage = hasQuery
    ? (causeMessage ?? "Database query failed")
    : error instanceof Error
      ? error.message
      : "Unexpected error";
  const safeMessage = rawMessage.split("\n")[0]?.slice(0, 160) ?? "";
  const frames =
    error instanceof Error && error.stack
      ? error.stack
          .split("\n")
          .map((line) => line.trim())
          .filter((line) => line.startsWith("at "))
          .slice(0, 3)
          .join(" | ")
      : "";
  return `${name}${pgCode ? ` [${pgCode}]` : ""}: ${safeMessage}${frames ? ` (${frames})` : ""}`;
}
