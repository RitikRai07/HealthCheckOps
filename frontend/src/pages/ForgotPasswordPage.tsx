import React, { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CheckCircle2, KeyRound, Lock, Mail } from "lucide-react";
import { BrandLogo } from "@/components/ui/Logo";
import { Button } from "@/components/ui/Button";
import { apiRequest } from "@/lib/api";
import { useToast } from "@/context/ToastContext";

export default function ForgotPasswordPage() {
  const { toast } = useToast();
  const [email, setEmail] = useState("admin@healthcheckops.io");
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [step, setStep] = useState<"request" | "reset" | "done">("request");
  const [demoToken, setDemoToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleRequestToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string; demo_reset_token: string | null }>("/api/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      setDemoToken(res.demo_reset_token);
      if (res.demo_reset_token) {
        setToken(res.demo_reset_token);
      }
      setStep("reset");
      toast("Reset token generated", { description: res.message, type: "info" });
    } catch (err) {
      toast("Request failed", { description: err instanceof Error ? err.message : "", type: "error" });
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await apiRequest("/api/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ email, reset_token: token, new_password: newPassword }),
      });
      setStep("done");
      toast("Password updated", { type: "success" });
    } catch (err) {
      toast("Reset failed", { description: err instanceof Error ? err.message : "", type: "error" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#05070B] ops-grid-bg px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex justify-center">
          <Link to="/"><BrandLogo /></Link>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101B] p-7 shadow-2xl">
          {step === "request" && (
            <>
              <h1 className="text-2xl font-bold mb-1">Reset your password</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
                Enter your email to generate a local password reset token.
              </p>
              <form onSubmit={handleRequestToken} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Email Address</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>
                <Button type="submit" disabled={loading} className="w-full" size="lg">
                  {loading ? "Generating..." : "Generate Reset Token"}
                </Button>
              </form>
            </>
          )}

          {step === "reset" && (
            <>
              <h1 className="text-2xl font-bold mb-1">Set a new password</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">
                Enter the reset token and choose a new password.
              </p>
              {demoToken && (
                <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-600 dark:text-amber-300 font-mono break-all">
                  Reset Token: {demoToken}
                </div>
              )}
              <form onSubmit={handleReset} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Reset Token</label>
                  <div className="relative">
                    <KeyRound className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={token}
                      onChange={(e) => setToken(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2.5 text-sm font-mono focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">New Password</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>
                <Button type="submit" disabled={loading} className="w-full" size="lg">
                  {loading ? "Updating..." : "Update Password"}
                </Button>
              </form>
            </>
          )}

          {step === "done" && (
            <div className="text-center py-4 space-y-4">
              <CheckCircle2 className="h-12 w-12 text-emerald-500 mx-auto" />
              <h2 className="text-xl font-bold">Password Updated</h2>
              <p className="text-sm text-slate-500">You can now sign in with your new credentials.</p>
              <Link to="/login" className="block">
                <Button className="w-full">Go to Sign In</Button>
              </Link>
            </div>
          )}

          <div className="mt-5 text-center">
            <Link to="/login" className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-300">
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Sign In
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
