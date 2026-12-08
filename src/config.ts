import { z } from "zod";
const schema = z
  .object({
    API_MODE: z.enum(["local", "agentplace"]).default("local"),
    AGENTPLACE_API_TOKEN: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    ENABLE_DEMO_BOOKING: z.enum(["true", "false"]).default("false"),
    DATABASE_URL: z.url().refine((v) => /^postgres(ql)?:/.test(v)),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    HOST: z.string().default("127.0.0.1"),
    LOG_LEVEL: z
      .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
      .default("info"),
  })
  .superRefine((config, context) => {
    if (config.API_MODE === "agentplace" && !config.AGENTPLACE_API_TOKEN) {
      context.addIssue({
        code: "custom",
        path: ["AGENTPLACE_API_TOKEN"],
        message: "Agentplace mode requires a bearer token",
      });
    }
  });
export function readConfig(env: NodeJS.ProcessEnv = process.env) {
  return schema.parse(env);
}
