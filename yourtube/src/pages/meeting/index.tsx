import React, { Suspense } from "react";
import Meeting from "@/components/Meeting";

const MeetingPage = () => {
  return (
    <main className="flex-1 min-h-screen bg-zinc-100">
      <Suspense fallback={<div className="p-6 text-sm text-zinc-500">Loading meeting...</div>}>
        <Meeting />
      </Suspense>
    </main>
  );
};

export default MeetingPage;
