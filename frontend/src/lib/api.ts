export const API_BASE = import.meta.env.VITE_API_URL || "";

export function getStoredToken(): string | null {
  return localStorage.getItem("hcops_token");
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401) {
    localStorage.removeItem("hcops_token");
    localStorage.removeItem("hcops_user");
  }

  if (!res.ok) {
    let errMsg = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      errMsg = data.detail || data.message || errMsg;
    } catch {
      // ignore parse error
    }
    throw new Error(errMsg);
  }

  return res.json();
}

export async function downloadCsvReport(reportType: "servers" | "incidents" | "recoveries" | "logs") {
  const token = getStoredToken();
  const res = await fetch(`${API_BASE}/api/reports/export?report_type=${reportType}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    throw new Error("Failed to download CSV report");
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `healthcheckops_${reportType}_report.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
