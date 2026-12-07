import { useCallback, useEffect, useRef, useState } from "react";
import type { SecurityReport } from "@lab/features/security/security.types";
import { parseSecurityReport } from "@lab/features/security/security.report";

export function useSecurityReport() {
  const [report, setReport] = useState<SecurityReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const sequence = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++sequence.current;
    setLoading(true);
    try {
      const response = await fetch("/security-report.json", {
        cache: "no-store",
      });
      if (!response.ok)
        throw new Error(
          "No recorded report available. Run npm run security:report and reload results.",
        );
      const value: unknown = await response.json();
      const result = parseSecurityReport(value);
      if (sequence.current !== request) return;
      setReport(result);
      setError(null);
    } catch (error: unknown) {
      if (sequence.current !== request) return;
      setReport(null);
      setError(
        error instanceof Error ? error.message : "Security report unavailable.",
      );
    } finally {
      if (sequence.current === request) setLoading(false);
    }
  }, []);
  useEffect(() => {
    void refresh();
    return () => {
      sequence.current++;
    };
  }, [refresh]);
  return { report, loading, error, refresh };
}

export type SecurityReportSource = ReturnType<typeof useSecurityReport>;
