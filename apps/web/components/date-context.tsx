"use client";

import { createContext, useContext, useState, ReactNode } from "react";
import { format } from "date-fns";

type DateContextType = {
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  selectedGameIds: string[];
  setSelectedGameIds: (ids: string[]) => void;
};

const DateContext = createContext<DateContextType | null>(null);

export function DateProvider({ children }: { children: ReactNode }) {
  const [selectedDate, setSelectedDate] = useState(
    format(new Date(), "yyyy-MM-dd")
  );
  const [selectedGameIds, setSelectedGameIds] = useState<string[]>([]);

  return (
    <DateContext.Provider
      value={{
        selectedDate,
        setSelectedDate,
        selectedGameIds,
        setSelectedGameIds,
      }}
    >
      {children}
    </DateContext.Provider>
  );
}

export function useDate() {
  const context = useContext(DateContext);
  if (!context) {
    throw new Error("useDate must be used within a DateProvider");
  }
  return context;
}
