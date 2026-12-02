import React, { createContext, useContext, useState } from "react";

export type TimeRange = "15m" | "1h" | "6h" | "24h" | "7d";
export type RefreshRate = 0 | 1000 | 2000 | 5000 | 15000 | 30000;

interface DashboardContextValue {
  timeRange: TimeRange;
  setTimeRange: (r: TimeRange) => void;
  refreshInterval: RefreshRate;
  setRefreshInterval: (ms: RefreshRate) => void;
  refreshTick: number;
  triggerRefresh: () => void;
  isFullscreen: boolean;
  toggleFullscreen: () => void;
}

const DashboardContext = createContext<DashboardContextValue>({
  timeRange: "24h",
  setTimeRange: () => {},
  refreshInterval: 1000,
  setRefreshInterval: () => {},
  refreshTick: 0,
  triggerRefresh: () => {},
  isFullscreen: false,
  toggleFullscreen: () => {},
});

export function DashboardProvider({ children }: { children: React.ReactNode }) {
  const [timeRange, setTimeRange] = useState<TimeRange>("24h");
  const [refreshInterval, setRefreshInterval] = useState<RefreshRate>(1000);
  const [refreshTick, setRefreshTick] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const triggerRefresh = () => setRefreshTick((t) => t + 1);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  return (
    <DashboardContext.Provider
      value={{
        timeRange,
        setTimeRange,
        refreshInterval,
        setRefreshInterval,
        refreshTick,
        triggerRefresh,
        isFullscreen,
        toggleFullscreen,
      }}
    >
      {children}
    </DashboardContext.Provider>
  );
}

export const useDashboardControls = () => useContext(DashboardContext);
