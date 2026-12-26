"use client";

import Image from "next/image";
import { adaptiveQuestions, absorptiveQuestions, transformativeQuestions } from "@/lib/capacityDictionaries";
import { useState } from "react";

// Helper component to try loading an image with different extensions
function ImageWithFallback({ srcPrefix, alt, sizes, className }) {
  const [ext, setExt] = useState(".png");
  const [error, setError] = useState(false);

  const handleError = () => {
    if (ext === ".png") setExt(".jpg");
    else if (ext === ".jpg") setExt(".webp");
    else if (ext === ".webp") setExt(".avif");
    else if (ext === ".avif") setExt(".jfif");
    else setError(true);
  };

  if (error) {
    return <div className={`flex items-center justify-center bg-surface-container ${className}`}><span className="text-xs text-on-surface-variant px-2 text-center">Image not available</span></div>;
  }

  return (
    <div className={`relative ${className}`}>
      <Image 
        src={`${srcPrefix}${ext}`} 
        alt={alt} 
        fill 
        sizes={sizes}
        className="object-cover rounded"
        onError={handleError}
      />
    </div>
  );
}

export default function CapacityReadOnlyView({ type, responses }) {
  let questions = [];
  if (type === 'adaptive') questions = adaptiveQuestions;
  if (type === 'absorptive') questions = absorptiveQuestions;
  if (type === 'transformative') questions = transformativeQuestions;

  return (
    <div className="space-y-6 sm:space-y-8 font-sans">
      {/* Metadata Section */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 bg-surface-container-low p-3.5 sm:p-4 rounded-xl border border-surface-container-highest">
        <div className="min-w-0">
          <p className="text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1">Facilitator</p>
          <p className="font-semibold text-sm break-words">{responses.facilitator || "N/A"}</p>
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1">Vulnerability Note</p>
          <p className="font-semibold text-sm text-error break-words">{responses.vulnerabilityNote || "None"}</p>
        </div>
      </div>

      {/* Questions Section */}
      <div className="space-y-4 sm:space-y-6">
        <h3 className="text-base sm:text-lg font-bold font-headline border-b border-surface-container-highest pb-2">Survey Responses</h3>
        {questions.map((q) => {
          const selectedValue = responses[q.id];
          const option = q.options.find(o => o.value === parseInt(selectedValue));

          return (
            <div key={q.id} className="p-3.5 sm:p-5 bg-surface-container-lowest rounded-xl border border-surface-container-highest">
              <p className="text-sm sm:text-base font-bold text-on-surface mb-3 sm:mb-4 break-words">{q.id}. {q.text}</p>
              
              {option ? (
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 bg-surface-container-low p-3 rounded-lg border border-primary/30">
                  {option.img && (
                    <div className="flex-shrink-0 w-full h-36 sm:w-32 sm:h-32 rounded-lg overflow-hidden relative shadow-sm">
                       {/* The img path in capacityDictionaries might have an extension or not. Let's just use ImageWithFallback and strip extension if any */}
                       <ImageWithFallback 
                         srcPrefix={option.img.replace(/\.[^/.]+$/, "")} 
                         alt={option.label}
                         sizes="(max-width: 640px) 100vw, 128px"
                         className="w-full h-full"
                       />
                    </div>
                  )}
                  <div className="flex-grow min-w-0">
                    <span className="inline-block px-2 py-1 bg-primary text-on-primary text-[10px] font-bold uppercase rounded mb-2">Selected Answer</span>
                    <p className="text-sm sm:text-lg font-bold text-on-surface break-words">{option.label}</p>
                    <p className="text-xs sm:text-sm text-on-surface-variant mt-1">Score value: {option.score}</p>
                  </div>
                </div>
              ) : (
                <div className="p-3 sm:p-4 bg-surface-container rounded-lg text-on-surface-variant italic text-xs sm:text-sm">
                  No answer provided or invalid answer.
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
