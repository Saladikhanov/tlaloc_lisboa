// Pragmatic email check shared by the booking form and the server.
// Not a full RFC parser: rejects the obvious mistakes without a dependency.

const MAX_LENGTH = 254;

export const isValidEmail = (value: string): boolean => {
  const email = value.trim();
  if (!email || email.length > MAX_LENGTH || /\s/.test(email)) {
    return false;
  }
  const parts = email.split("@");
  if (parts.length !== 2) {
    return false;
  }
  const [local, domain] = parts;
  if (!local || local.length > 64 || !domain) {
    return false;
  }
  const labels = domain.split(".");
  return labels.length >= 2 && labels.every((label) => label.length > 0 && !label.startsWith("-") && !label.endsWith("-"));
};
