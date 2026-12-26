"use client";

import { pageContainerClass } from "@/components/ui/PageContainer";
import LeaveSelfServiceView from "@/components/leaves/LeaveSelfServiceView";

export default function LeaveApplicationPage() {
  return (
    <div className={pageContainerClass({ className: "relative flex-grow flex flex-col overflow-y-auto" })}>
      <LeaveSelfServiceView />
    </div>
  );
}
