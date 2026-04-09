import "fastify";

declare module "fastify" {
  interface FastifyRequest {
    /** Resolved from WorkOS JWT and/or dev header + tenant (see `resolveAuthUser`). */
    authUser: { id: string; email: string; role: string } | null;
  }
}
