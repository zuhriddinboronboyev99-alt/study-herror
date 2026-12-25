const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

async function postJson(path, body) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
  } catch {
    const error = new Error(
      "Backend serverga ulanib bo‘lmadi. server papkasida backendni ishga tushiring (npm run dev)."
    );
    error.code = "backend/unreachable";
    throw error;
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const error = new Error(data?.error || "Server xatosi yuz berdi.");
    error.status = response.status;
    if (data?.retryAfter) error.retryAfter = Number(data.retryAfter);
    throw error;
  }

  return data;
}

export const sendEmailOtp = ({ firstName, lastName, email, password }) =>
  postJson("/api/auth/send-code", { firstName, lastName, email, password });

export const resendEmailOtp = ({ email }) =>
  postJson("/api/auth/resend-code", { email });

export const verifyEmailOtp = ({ email, code }) =>
  postJson("/api/auth/verify-code", { email, code });

export const completeEmailRegistration = ({ email, verificationToken, idToken }) =>
  postJson("/api/auth/complete-registration", { email, verificationToken, idToken });
