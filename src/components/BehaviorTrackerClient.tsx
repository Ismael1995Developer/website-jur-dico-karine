"use client";

import BehaviorTracker from "./BehaviorTracker";

export default function BehaviorTrackerClient() {
  // #region agent log
  try {
    fetch("http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        location: "BehaviorTrackerClient.tsx:5",
        message: "BehaviorTrackerClient render start",
        data: {},
        timestamp: Date.now(),
        hypothesisId: "B8",
      }),
    }).catch(() => {});
  } catch {}
  // #endregion
  return <BehaviorTracker />;
}
