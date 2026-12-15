"use client";

import { pageContainerClass } from "@/components/ui/PageContainer";
import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/lib/useAuth";
import { useBeneficiaryWriteGuard } from "@/lib/useBeneficiaryWriteGuard";
import { useToast } from "@/context/ToastContext";
import ResilienceSurveyForm from "@/components/ResilienceSurveyForm";
import { buildKyrProfilePrefill } from "@/lib/kyrFormSchema";

export default function KYRSurveyPage() {
  const { id } = useParams();
  const router = useRouter();
  const { token, isInitializing } = useAuth();
  const { canEdit, permissionsReady } = useBeneficiaryWriteGuard(id, "kyr-form");
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [prefill, setPrefill] = useState({});
  const [lockQuestionIds, setLockQuestionIds] = useState([]);

  useEffect(() => {
    if (isInitializing || !id || id === "undefined" || id === "null") return;

    async function loadBeneficiary() {
      try {
        const headers = token ? { Authorization: `Bearer ${token}` } : {};
        const res = await fetch(`/api/beneficiaries/${id}`, { headers });
        const json = await res.json();
        if (json.success && json.data) {
          const { prefill: nextPrefill, locks } = buildKyrProfilePrefill(json.data);
          setPrefill(nextPrefill);
          setLockQuestionIds(locks);
        }
      } catch (error) {
        console.error("Failed to load beneficiary for survey prefill:", error);
      } finally {
        setLoading(false);
      }
    }

    loadBeneficiary();
  }, [id, token, isInitializing]);

  const handleSubmit = async ({ responses, scores }) => {
    try {
      const res = await fetch(`/api/beneficiaries/${id}/resilience-surveys`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ responses, scores }),
      });

      const data = await res.json();
      if (data.success) {
        toast.success("Survey submitted successfully!");
        router.push(`/participants/${id}?tab=kyr-form`);
      } else {
        toast.error("Error submitting survey: " + data.error);
      }
    } catch (error) {
      console.error("Submission failed", error);
      toast.error("Submission failed. Please try again.");
    }
  };

  if (permissionsReady && !canEdit) {
    return (
      <div className="p-8 text-center text-sm font-semibold text-rose-600">
        You do not have permission to fill this form.
      </div>
    );
  }

  return (
    <div className={pageContainerClass({ maxWidth: "4xl" })}>
      <Link href={`/participants/${id}`} className="flex items-center gap-2 text-primary hover:opacity-80 transition-opacity mb-4 w-fit font-sans font-bold text-sm">
        <span className="material-symbols-outlined text-[18px]">arrow_back</span>
        Back to Participant Profile
      </Link>

      {loading ? (
        <div className="bg-surface-container-lowest rounded-xl shadow-ambient border border-outline-variant/10 p-10 text-center text-sm text-on-surface-variant font-sans">
          Loading KYR form...
        </div>
      ) : (
        <ResilienceSurveyForm
          mode="page"
          prefill={prefill}
          lockQuestionIds={lockQuestionIds}
          onSubmit={handleSubmit}
        />
      )}
    </div>
  );
}
