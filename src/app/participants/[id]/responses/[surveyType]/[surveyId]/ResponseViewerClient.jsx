"use client";

import KyrReadOnlyView from "./KyrReadOnlyView";
import CapacityReadOnlyView from "./CapacityReadOnlyView";
import VulnerabilityReadOnlyView from "./VulnerabilityReadOnlyView";
import SolutionPlanReadOnlyView from "./SolutionPlanReadOnlyView";
import { computeCapacityTotalScore, getCapacityMaxScore } from "@/lib/capacityDictionaries";
import { formatDate } from "@/lib/date";

export default function ResponseViewerClient({ surveyType, surveyData, beneficiaryId }) {
  const getSurveyTitle = () => {
    switch (surveyType) {
      case 'kyr': return "Resilience Measurement Tool Survey";
      case 'adaptive': return "Adaptive Capacity Survey";
      case 'absorptive': return "Absorptive Capacity Survey";
      case 'transformative': return "Transformative Capacity Survey";
      case 'vulnerability': return "Vulnerability Assessment";
      case 'solution-plan': return "Solution Plan";
      default: return "Survey Responses";
    }
  };

  const getSurveyIcon = () => {
    switch (surveyType) {
      case 'kyr': return "assignment";
      case 'adaptive': return "trending_up";
      case 'absorptive': return "shield";
      case 'transformative': return "architecture";
      case 'vulnerability': return "warning";
      case 'solution-plan': return "flag";
      default: return "assignment";
    }
  };

  return (
    <div className="bg-surface-container-lowest rounded-xl p-3.5 sm:p-6 lg:p-8 shadow-ambient border border-outline-variant/10 space-y-4 sm:space-y-6 relative overflow-hidden">
      {/* Decorative top border */}
      <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-primary to-secondary"></div>
      
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 pb-4 sm:pb-6 border-b border-surface-container-highest">
        <div className="min-w-0">
          <h2 className="text-lg sm:text-2xl font-bold text-on-surface flex items-start sm:items-center gap-2 font-headline break-words">
            <span className="material-symbols-outlined text-primary text-2xl sm:text-3xl font-bold shrink-0">{getSurveyIcon()}</span>
            <span className="min-w-0 break-words">{getSurveyTitle()}</span>
          </h2>
          <p className="text-xs sm:text-sm text-on-surface-variant font-sans mt-1">
            Submitted on {formatDate(surveyData.surveyDate || surveyData.createdAt || Date.now())}
          </p>
        </div>
        
        {surveyData.overallScore !== undefined && (
          <div className="w-full sm:w-auto bg-surface-container-high px-3 sm:px-4 py-2 rounded-lg text-center shrink-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">Overall Score</p>
            {['adaptive', 'absorptive', 'transformative'].includes(surveyType)
              ? <p className="text-lg sm:text-xl font-bold text-primary">{computeCapacityTotalScore(surveyType, surveyData.responses)?.toFixed(2)} / {getCapacityMaxScore(surveyType)}</p>
              : <p className="text-lg sm:text-xl font-bold text-primary">{parseFloat(surveyData.overallScore).toFixed(2)}</p>
            }
          </div>
        )}
      </div>

      <div className="pt-2">
        {surveyType === 'kyr' && <KyrReadOnlyView responses={surveyData.responses} survey={surveyData} />}
        {(surveyType === 'adaptive' || surveyType === 'absorptive' || surveyType === 'transformative') && 
          <CapacityReadOnlyView type={surveyType} responses={surveyData.responses} />
        }
        {surveyType === 'vulnerability' && <VulnerabilityReadOnlyView responses={surveyData.responses} />}
        {surveyType === 'solution-plan' && <SolutionPlanReadOnlyView planData={surveyData.planData} />}
      </div>
    </div>
  );
}
