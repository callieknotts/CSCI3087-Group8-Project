// The password rules for a new account. They match the backend's check
// (backend/presentation/schemas/user.py), so the signup page can tick each one off while the
// person types instead of only saying what was wrong after they submit. The backend still
// checks again, so if the two ever differ the server's message is shown under the field.
//
// Python's isupper / islower / isdigit / isalnum understand every alphabet, so these use
// Unicode classes too (an "É" counts as uppercase, a space counts as a special character).
export const PASSWORD_RULES = [
  { key: 'length', label: 'At least 8 characters', test: (pw) => [...pw].length >= 8 },
  { key: 'upper', label: 'An uppercase letter', test: (pw) => /\p{Lu}/u.test(pw) },
  { key: 'lower', label: 'A lowercase letter', test: (pw) => /\p{Ll}/u.test(pw) },
  { key: 'number', label: 'A number', test: (pw) => /\p{Nd}/u.test(pw) },
  { key: 'special', label: 'A special character (like ! ? # @)', test: (pw) => /[^\p{L}\p{N}]/u.test(pw) },
];

// [{ key, label, met }] for each rule
export function checkPassword(password) {
  return PASSWORD_RULES.map(({ key, label, test }) => ({ key, label, met: test(password) }));
}

export function passwordIsValid(password) {
  return PASSWORD_RULES.every(({ test }) => test(password));
}
