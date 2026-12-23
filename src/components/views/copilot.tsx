"use client";
import { Chat } from "../copilot";

export function CopilotView() {
  return (
    <div className="-mx-4 -mt-5 -mb-36 flex h-[calc(100dvh-3.5rem-3.5rem-env(safe-area-inset-bottom))] flex-col md:-mx-8 md:-mt-7 md:-mb-24 md:h-dvh">
      <h1 className="sr-only">AI Copilot</h1>
      <Chat />
    </div>
  );
}
