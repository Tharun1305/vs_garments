import { useContext } from "react";
import { AIProviderContext } from "@/context/AIProviderContext";

export function useAIProvider() {
  const ctx = useContext(AIProviderContext);
  if (!ctx) {
    throw new Error("useAIProvider must be used inside AIProviderContextProvider");
  }
  return ctx;
}
