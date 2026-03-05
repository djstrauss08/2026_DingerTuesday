"use client";

import { useDate } from "./date-context";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { format, addDays, subDays, parseISO } from "date-fns";

export function DatePicker() {
  const { selectedDate, setSelectedDate } = useDate();

  const handlePrevDay = () => {
    const newDate = subDays(parseISO(selectedDate), 1);
    setSelectedDate(format(newDate, "yyyy-MM-dd"));
  };

  const handleNextDay = () => {
    const newDate = addDays(parseISO(selectedDate), 1);
    setSelectedDate(format(newDate, "yyyy-MM-dd"));
  };

  const handleDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSelectedDate(e.target.value);
  };

  const formattedDisplay = format(parseISO(selectedDate), "EEE, MMM d");

  return (
    <div className="flex items-center gap-1">
      <Button
        variant="ghost"
        size="icon"
        onClick={handlePrevDay}
        className="h-8 w-8"
        aria-label="Previous day"
      >
        <ChevronLeft className="h-4 w-4" />
      </Button>

      <div className="relative">
        <Input
          type="date"
          value={selectedDate}
          onChange={handleDateChange}
          className="w-[140px] sm:w-[160px] text-center h-8 pr-2 appearance-none"
        />
        <span className="absolute inset-0 flex items-center justify-center pointer-events-none bg-background text-sm font-medium sm:hidden">
          {formattedDisplay}
        </span>
      </div>

      <Button
        variant="ghost"
        size="icon"
        onClick={handleNextDay}
        className="h-8 w-8"
        aria-label="Next day"
      >
        <ChevronRight className="h-4 w-4" />
      </Button>
    </div>
  );
}
