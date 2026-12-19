/** 8–72 characters with a lowercase letter, an uppercase letter, a digit and a symbol (same rule as the production app). */
export const PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,72}$/;

/** The rules of `PASSWORD_PATTERN` split one by one, for live feedback while typing. */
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
