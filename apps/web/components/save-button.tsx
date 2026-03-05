"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Star } from "lucide-react";
import { shortlistStore } from "@/lib/storage/shortlist";
import { cn } from "@/lib/utils";

type SaveButtonProps = {
  playerId: string;
  playerName: string;
  team: string;
  date: string;
  eventId: string;
  size?: "sm" | "default" | "lg" | "icon";
};

export function SaveButton({
  playerId,
  playerName,
  team,
  date,
  eventId,
  size = "icon",
}: SaveButtonProps) {
  const [isSaved, setIsSaved] = useState(false);

  useEffect(() => {
    setIsSaved(shortlistStore.has(playerId, date));
  }, [playerId, date]);

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();

    if (isSaved) {
      shortlistStore.remove(playerId, date);
      setIsSaved(false);
    } else {
      shortlistStore.add({
        playerId,
        playerName,
        team,
        date,
        eventId,
      });
      setIsSaved(true);
    }
  };

  return (
    <Button
      variant="ghost"
      size={size}
      onClick={handleToggle}
      className={cn(
        "transition-colors",
        isSaved && "text-yellow-500 hover:text-yellow-600"
      )}
      aria-label={isSaved ? "Remove from shortlist" : "Add to shortlist"}
    >
      <Star
        className={cn("h-4 w-4", isSaved && "fill-current")}
      />
    </Button>
  );
}
