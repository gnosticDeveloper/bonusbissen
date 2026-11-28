import { z } from "zod";

/** 8–72 characters with a lowercase letter, an uppercase letter, a digit and a symbol. */
export const PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,72}$/;

/**
 * The rules of `PASSWORD_PATTERN` (and the backend's `UserRegisterRequest` /
 * `SelfPasswordUpdateRequest`) split one by one, for live feedback while typing.
 * `schemas/user.test.ts` checks that meeting all of them equals matching the pattern.
 */
const PASSWORD_REQUIREMENTS = [
  { id: "length", label: "Entre 8 y 72 caracteres", test: (value: string) => value.length >= 8 && value.length <= 72 },
  { id: "lowercase", label: "Una letra minúscula", test: (value: string) => /[a-z]/.test(value) },
  { id: "uppercase", label: "Una letra mayúscula", test: (value: string) => /[A-Z]/.test(value) },
  { id: "digit", label: "Un número", test: (value: string) => /\d/.test(value) },
  { id: "symbol", label: "Un símbolo (por ejemplo ! ? # . -)", test: (value: string) => /[^A-Za-z0-9]/.test(value) },
] as const;

type PasswordRequirementId = (typeof PASSWORD_REQUIREMENTS)[number]["id"];
export type PasswordCheck = { id: PasswordRequirementId; label: string; met: boolean };

export function checkPassword(value: string): PasswordCheck[] {
  return PASSWORD_REQUIREMENTS.map(({ id, label, test }) => ({ id, label, met: test(value) }));
}

/** Static description of the same rules, for places that do not show live feedback. */
export const PASSWORD_RULES_SUMMARY = "Usá entre 8 y 72 caracteres, con mayúscula, minúscula, número y símbolo.";

export const userRegisterSchema = z.object({
  username: z
    .string()
    .trim()
    .min(1, "El nombre de usuario es obligatorio")
    .min(3, "El nombre de usuario debe tener entre 3 y 100 caracteres")
    .max(100, "El nombre de usuario debe tener entre 3 y 100 caracteres")
    .regex(/^[a-zA-Z0-9._-]+$/, "El nombre de usuario solo puede contener letras, números y . _ -"),

  password: z
    .string()
    .min(1, "La contraseña es obligatoria")
    .regex(
      PASSWORD_PATTERN,
      "La contraseña debe tener entre 8 y 72 caracteres e incluir, al menos, una mayúscula, una minúscula, un número y un carácter especial",
    ),

  name: z.string().trim().min(1, "El nombre es obligatorio").max(255, "El nombre no puede superar los 255 caracteres"),

  email: z.email("El email no es válido").trim().min(1, "El email es obligatorio").max(255, "El email no puede superar los 255 caracteres"),
});

export const userLoginSchema = z.object({
  identifier: z.string().trim().min(1, "Ingresá tu usuario o email"),
  password: z.string().min(1, "La contraseña es obligatoria"),
});

/** Body of the auth endpoints that issue an access token; the refresh token arrives as a `Set-Cookie`. */
export const sessionTokenSchema = z.object({ token: z.string() });
