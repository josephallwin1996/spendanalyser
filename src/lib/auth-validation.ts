import { z } from "zod";

export const signupSchema = z.object({
  name: z.string().trim().min(2, "Tell us your name.").max(40, "That name is a little too long."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Enter a valid email address.")),
  password: z
    .string()
    .min(8, "Use at least 8 characters.")
    .max(72, "Keep your password under 72 characters.")
    .regex(/\p{Lu}/u, "Include at least one uppercase letter.")
    .regex(/[\p{P}\p{S}]/u, "Include at least one special character."),
});
