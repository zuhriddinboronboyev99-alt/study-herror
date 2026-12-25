export function visibleErrorMessage(error) {
  const message = typeof error === "string" ? error : error?.message;
  if (typeof message !== "string" || /client is offline/i.test(message)) return "";
  return message;
}
