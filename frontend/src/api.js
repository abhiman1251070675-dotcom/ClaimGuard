const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

async function request(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const res = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      if (typeof errBody?.detail === "string") {
        message = errBody.detail;
      } else if (Array.isArray(errBody?.detail) && errBody.detail[0]?.msg) {
        message = errBody.detail[0].msg;
      }
    } catch {
      // keep default status message
    }
    throw new Error(message);
  }

  return res.json();
}

export function getHealth() {
  return request("/api/health");
}

export function getDashboard() {
  return request("/api/dashboard");
}

export function submitClaim(payload) {
  return request("/api/claims/submit", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function getClaims(status) {
  const query = status ? `?status=${encodeURIComponent(status)}` : "";
  return request(`/api/claims${query}`);
}

export function getClaimById(id) {
  return request(`/api/claims/${id}`);
}

export function reviewClaim(id, payload) {
  return request(`/api/claims/${id}/review`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function revertTransaction(txId, payload) {
  return request(`/api/transactions/${txId}/revert`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function getLedger() {
  return request("/api/ledger");
}

export function resetDemo() {
  return request("/api/demo/reset", {
    method: "POST",
  });
}

export function runTestSuite() {
  return request("/api/tests/run", {
    method: "POST",
  });
}
