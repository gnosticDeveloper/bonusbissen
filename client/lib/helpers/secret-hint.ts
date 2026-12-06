export const maskedSecret = (hint: string | null | undefined) => (hint ? `••••${hint}` : null);
