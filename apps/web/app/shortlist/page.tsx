"use client";

import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { OddsDisplay } from "@/components/odds-display";
import { shortlistStore } from "@/lib/storage/shortlist";
import { formatTimeAgo } from "@/lib/utils";
import {
  Bookmark,
  Trash2,
  ExternalLink,
  StickyNote,
  AlertCircle,
} from "lucide-react";
import type { ShortlistItem, OddsSnapshot } from "@/lib/types";
import { format, parseISO } from "date-fns";

async function fetchOddsForPlayer(
  playerId: string,
  date: string
): Promise<OddsSnapshot | null> {
  try {
    const res = await fetch(`/api/player/${playerId}?date=${date}`);
    if (!res.ok) return null;
    const data = await res.json();
    return data.player.odds || null;
  } catch {
    return null;
  }
}

export default function ShortlistPage() {
  const [items, setItems] = useState<ShortlistItem[]>([]);
  const [editingNote, setEditingNote] = useState<string | null>(null);
  const [noteValue, setNoteValue] = useState("");

  useEffect(() => {
    setItems(shortlistStore.getAll());
  }, []);

  const handleRemove = (playerId: string, date: string) => {
    shortlistStore.remove(playerId, date);
    setItems(shortlistStore.getAll());
  };

  const handleUpdateNote = (playerId: string, date: string) => {
    shortlistStore.updateNote(playerId, date, noteValue);
    setItems(shortlistStore.getAll());
    setEditingNote(null);
    setNoteValue("");
  };

  const handleClearAll = () => {
    if (window.confirm("Are you sure you want to clear all saved picks?")) {
      shortlistStore.clear();
      setItems([]);
    }
  };

  const groupedByDate = items.reduce(
    (acc, item) => {
      if (!acc[item.date]) {
        acc[item.date] = [];
      }
      acc[item.date].push(item);
      return acc;
    },
    {} as Record<string, ShortlistItem[]>
  );

  const sortedDates = Object.keys(groupedByDate).sort((a, b) =>
    b.localeCompare(a)
  );

  return (
    <div className="container mx-auto px-4 py-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-title flex items-center gap-2">
            <Bookmark className="h-7 w-7" />
            Shortlist
          </h1>
          <p className="text-muted-foreground">
            {items.length} saved pick{items.length !== 1 ? "s" : ""}
          </p>
        </div>
        {items.length > 0 && (
          <Button variant="outline" size="sm" onClick={handleClearAll}>
            <Trash2 className="h-4 w-4 mr-2" />
            Clear All
          </Button>
        )}
      </div>

      {items.length === 0 ? (
        <Card>
          <CardContent className="py-12">
            <div className="flex flex-col items-center justify-center text-center">
              <Bookmark className="h-12 w-12 text-muted-foreground mb-4" />
              <h3 className="text-lg font-medium mb-2">No saved picks yet</h3>
              <p className="text-muted-foreground mb-4 max-w-sm">
                Save players from the hitters table by clicking the star icon to
                add them to your shortlist.
              </p>
              <Link href="/hitters">
                <Button>Browse Hitters</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {sortedDates.map((date) => (
            <Card key={date}>
              <CardHeader>
                <CardTitle className="text-lg">
                  {format(parseISO(date), "EEEE, MMMM d, yyyy")}
                  <Badge variant="secondary" className="ml-2">
                    {groupedByDate[date].length}
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {groupedByDate[date].map((item) => (
                    <ShortlistItemCard
                      key={`${item.playerId}-${item.date}`}
                      item={item}
                      onRemove={() => handleRemove(item.playerId, item.date)}
                      onEditNote={() => {
                        setEditingNote(`${item.playerId}-${item.date}`);
                        setNoteValue(item.note || "");
                      }}
                      isEditingNote={
                        editingNote === `${item.playerId}-${item.date}`
                      }
                      noteValue={noteValue}
                      onNoteChange={setNoteValue}
                      onNoteSave={() =>
                        handleUpdateNote(item.playerId, item.date)
                      }
                      onNoteCancel={() => {
                        setEditingNote(null);
                        setNoteValue("");
                      }}
                    />
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function ShortlistItemCard({
  item,
  onRemove,
  onEditNote,
  isEditingNote,
  noteValue,
  onNoteChange,
  onNoteSave,
  onNoteCancel,
}: {
  item: ShortlistItem;
  onRemove: () => void;
  onEditNote: () => void;
  isEditingNote: boolean;
  noteValue: string;
  onNoteChange: (value: string) => void;
  onNoteSave: () => void;
  onNoteCancel: () => void;
}) {
  const { data: odds, isLoading } = useQuery({
    queryKey: ["shortlist-odds", item.playerId, item.date],
    queryFn: () => fetchOddsForPlayer(item.playerId, item.date),
    staleTime: 60 * 1000,
  });

  return (
    <div className="flex items-start gap-4 p-4 rounded-lg border bg-card">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <Link
            href={`/player/${item.playerId}?date=${item.date}`}
            className="font-medium hover:underline"
          >
            {item.playerName}
          </Link>
          <Badge variant="outline">{item.team}</Badge>
        </div>

        <div className="flex items-center gap-3 mt-2">
          <div className="text-sm">
            {isLoading ? (
              <span className="text-muted-foreground">Loading odds...</span>
            ) : odds ? (
              <OddsDisplay odds={odds} compact />
            ) : (
              <span className="text-muted-foreground flex items-center gap-1">
                <AlertCircle className="h-3 w-3" />
                No odds
              </span>
            )}
          </div>
          {odds?.isStale && (
            <Badge variant="stale" className="text-[10px]">
              Stale
            </Badge>
          )}
        </div>

        {isEditingNote ? (
          <div className="mt-3 flex items-center gap-2">
            <Input
              value={noteValue}
              onChange={(e) => onNoteChange(e.target.value)}
              placeholder="Add a note..."
              className="flex-1 h-8"
              autoFocus
            />
            <Button size="sm" onClick={onNoteSave}>
              Save
            </Button>
            <Button size="sm" variant="ghost" onClick={onNoteCancel}>
              Cancel
            </Button>
          </div>
        ) : item.note ? (
          <div
            className="mt-2 text-sm text-muted-foreground flex items-start gap-1 cursor-pointer hover:text-foreground"
            onClick={onEditNote}
          >
            <StickyNote className="h-3 w-3 mt-0.5 shrink-0" />
            <span>{item.note}</span>
          </div>
        ) : null}

        <div className="mt-2 text-xs text-muted-foreground">
          Saved {formatTimeAgo(item.savedAt)}
        </div>
      </div>

      <div className="flex items-center gap-1">
        {!isEditingNote && !item.note && (
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={onEditNote}
          >
            <StickyNote className="h-4 w-4" />
          </Button>
        )}
        <Link href={`/player/${item.playerId}?date=${item.date}`}>
          <Button variant="ghost" size="icon" className="h-8 w-8">
            <ExternalLink className="h-4 w-4" />
          </Button>
        </Link>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-destructive hover:text-destructive"
          onClick={onRemove}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
