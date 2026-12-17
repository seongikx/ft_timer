import {
  type ArgumentsHost,
  BadRequestException,
  Logger,
} from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";

import { SafeExceptionFilter } from "./safe-exception.filter.js";

function createMockHost() {
  const send = vi.fn();
  const status = vi.fn().mockReturnValue({ send });
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
    }),
  } as unknown as ArgumentsHost;
  return { host, status, send };
}

describe("SafeExceptionFilter", () => {
  it("normalizes string HttpException responses to JSON objects", () => {
    const filter = new SafeExceptionFilter();
    const { host, status, send } = createMockHost();

    filter.catch(new BadRequestException("잘못된 요청"), host);

    expect(status).toHaveBeenCalledWith(400);
    expect(send).toHaveBeenCalledWith({
      statusCode: 400,
      message: "잘못된 요청",
      error: "Bad Request",
    });
  });

  it("maps direct and cause-wrapped PostgreSQL error codes", () => {
    const filter = new SafeExceptionFilter();

    const cases: [unknown, number][] = [
      [{ code: "23505" }, 409],
      [{ cause: { code: "23503" } }, 400],
      [{ cause: { code: "22P02" } }, 400],
      [{ code: "22003" }, 400],
    ];

    for (const [err, expectedStatus] of cases) {
      const { host, status, send } = createMockHost();
      filter.catch(err, host);
      expect(status).toHaveBeenCalledWith(expectedStatus);
      expect(send).toHaveBeenCalledWith(
        expect.objectContaining({ statusCode: expectedStatus }),
      );
    }
  });

  it("strips SQL query and bound parameters from 500 logs", () => {
    const filter = new SafeExceptionFilter();
    const { host, status, send } = createMockHost();
    const errorSpy = vi
      .spyOn(Logger.prototype, "error")
      .mockImplementation(() => undefined);

    const drizzleLike = Object.assign(
      new Error(
        "Failed query: insert into profiles values ($1)\nparams: secret@example.test",
      ),
      {
        name: "DrizzleQueryError",
        query: "insert into profiles values ($1)",
        params: ["secret@example.test"],
        cause: new Error("connection terminated unexpectedly"),
      },
    );

    filter.catch(drizzleLike, host);

    expect(status).toHaveBeenCalledWith(500);
    expect(send).toHaveBeenCalledWith({
      statusCode: 500,
      message: "Internal server error",
    });
    expect(errorSpy).toHaveBeenCalledTimes(1);
    const logged = String(errorSpy.mock.calls[0]?.[0] ?? "");
    expect(logged).not.toContain("secret@example.test");
    expect(logged).not.toContain("Failed query:");
    expect(logged).toContain("connection terminated unexpectedly");
    errorSpy.mockRestore();
  });
});
