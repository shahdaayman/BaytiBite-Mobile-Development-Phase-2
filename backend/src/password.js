export function passwordChecks(password) {
  return (
    typeof password === 'string' && {
      minLength: [...password].length >= 8,
      maxBytes: password.length > 0 && Buffer.byteLength(password, 'utf8') <= 72,
      uppercase: /[A-Z]/.test(password),
      lowercase: /[a-z]/.test(password),
      number: /[0-9]/.test(password),
      special: /[^A-Za-z0-9]/.test(password),
    }
  );
}
export function validPassword(password) {
  const checks = passwordChecks(password);
  return !!checks && Object.values(checks).every(Boolean);
}
