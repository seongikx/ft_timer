import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Reflector } from "@nestjs/core";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { FastifyRequest } from "fastify";
import { z } from "zod";

import type { AuthenticatedUser } from "./auth.types.js";
import { IS_PUBLIC_KEY } from "./public.decorator.js";

type RequestWithUser = FastifyRequest & { user?: AuthenticatedUser };

@Injectable()
export class AuthGuard implements CanActivate {
  private readonly supabase: SupabaseClient | null;

  constructor(
    private readonly reflector: Reflector,
    private readonly config: ConfigService,
  ) {
    const url = this.config.get<string>("SUPABASE_URL");
    const anonKey = this.config.get<string>("SUPABASE_ANON_KEY");
    this.supabase =
      url && anonKey
        ? createClient(url, anonKey, {
            auth: { autoRefreshToken: false, persistSession: false },
          })
        : null;
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const authMode = this.config.get<string>("AUTH_MODE", "supabase");

    if (authMode === "development") {
      const rawId = this.readHeader(request, "x-dev-user-id");
      const rawEmail = this.readHeader(request, "x-dev-user-email");

      let id = this.config.get<string>(
        "DEV_USER_ID",
        "00000000-0000-4000-8000-000000000001",
      );
      if (rawId !== undefined) {
        const parsedId = z.uuid().safeParse(rawId);
        if (!parsedId.success) {
          throw new UnauthorizedException(
            "유효하지 않은 개발 사용자 ID입니다.",
          );
        }
        id = parsedId.data;
      }

      let email = "owner@ftblind.local";
      if (rawEmail !== undefined) {
        const parsedEmail = z.email().safeParse(rawEmail);
        if (!parsedEmail.success) {
          throw new UnauthorizedException(
            "유효하지 않은 개발 사용자 이메일입니다.",
          );
        }
        email = parsedEmail.data;
      }

      request.user = { id, email };
      return true;
    }

    const authorization = request.headers.authorization;
    const token = authorization?.startsWith("Bearer ")
      ? authorization.slice(7)
      : null;
    if (!token || !this.supabase) {
      throw new UnauthorizedException("로그인이 필요합니다.");
    }

    const { data, error } = await this.supabase.auth.getUser(token);
    if (error || !data.user?.email) {
      throw new UnauthorizedException("유효하지 않은 로그인입니다.");
    }

    request.user = { id: data.user.id, email: data.user.email };
    return true;
  }

  private readHeader(
    request: FastifyRequest,
    name: string,
  ): string | undefined {
    const value = request.headers[name];
    return Array.isArray(value) ? value[0] : value;
  }
}
