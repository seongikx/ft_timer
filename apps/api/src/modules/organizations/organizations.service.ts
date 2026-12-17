import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type {
  CreateOrganizationInput,
  OrganizationRole,
  OrganizationSummary,
} from "@ft-timer/contracts";
import { and, eq } from "drizzle-orm";

import type { AuthenticatedUser } from "../../common/auth/auth.types.js";
import { DATABASE } from "../../common/database/database.constants.js";
import type { Database } from "../../common/database/database.module.js";
import { memberships, organizations, profiles } from "../../db/schema.js";

@Injectable()
export class OrganizationsService {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async listForUser(userId: string): Promise<OrganizationSummary[]> {
    const rows = await this.db
      .select({
        id: organizations.id,
        name: organizations.name,
        slug: organizations.slug,
        timezone: organizations.timezone,
        role: memberships.role,
      })
      .from(memberships)
      .innerJoin(
        organizations,
        eq(memberships.organizationId, organizations.id),
      )
      .where(eq(memberships.userId, userId))
      .orderBy(organizations.createdAt);

    return rows;
  }

  async create(
    user: AuthenticatedUser,
    input: CreateOrganizationInput,
  ): Promise<OrganizationSummary> {
    try {
      return await this.db.transaction(async (transaction) => {
        await transaction
          .insert(profiles)
          .values({ id: user.id, email: user.email })
          .onConflictDoUpdate({
            target: profiles.id,
            set: { email: user.email, updatedAt: new Date() },
          });

        const [organization] = await transaction
          .insert(organizations)
          .values({
            name: input.name,
            slug: input.slug,
            timezone: input.timezone,
            ownerUserId: user.id,
          })
          .returning();

        if (!organization) {
          throw new Error("Organization insert returned no row.");
        }

        await transaction.insert(memberships).values({
          organizationId: organization.id,
          userId: user.id,
          role: "OWNER",
        });

        return {
          id: organization.id,
          name: organization.name,
          slug: organization.slug,
          timezone: organization.timezone,
          role: "OWNER",
        };
      });
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        throw new ConflictException("이미 사용 중인 펍 주소입니다.");
      }
      throw error;
    }
  }

  async requireMembership(
    organizationId: string,
    userId: string,
    allowedRoles?: OrganizationRole[],
  ) {
    const [membership] = await this.db
      .select()
      .from(memberships)
      .where(
        and(
          eq(memberships.organizationId, organizationId),
          eq(memberships.userId, userId),
        ),
      )
      .limit(1);

    if (!membership) {
      throw new NotFoundException("펍을 찾을 수 없습니다.");
    }
    if (allowedRoles && !allowedRoles.includes(membership.role)) {
      throw new ForbiddenException("이 작업을 수행할 권한이 없습니다.");
    }
    return membership;
  }

  private isUniqueViolation(error: unknown): boolean {
    if (typeof error !== "object" || error === null) return false;
    if ("code" in error && error.code === "23505") return true;
    if (
      "cause" in error &&
      typeof error.cause === "object" &&
      error.cause !== null &&
      "code" in error.cause &&
      error.cause.code === "23505"
    ) {
      return true;
    }
    return false;
  }
}
