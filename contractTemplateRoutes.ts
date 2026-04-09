import type { FastifyInstance } from "fastify";
import { CONTRACT_TEMPLATES } from "./data/contractTemplates.js";

export async function registerContractTemplateRoutes(
  app: FastifyInstance,
): Promise<void> {
  app.get("/v1/contract-templates", async () => ({
    templates: CONTRACT_TEMPLATES.map((t) => ({
      key: t.key,
      title: t.title,
      description: t.description,
      body: t.body,
    })),
  }));
}
