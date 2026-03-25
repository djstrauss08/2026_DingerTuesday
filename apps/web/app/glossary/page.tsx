"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BookOpen } from "lucide-react";

export default function GlossaryPage() {
  return (
    <div className="container mx-auto px-4 py-6">
      <div className="mb-6">
        <h1 className="text-title flex items-center gap-2">
          <BookOpen className="h-7 w-7" />
          Glossary
        </h1>
        <p className="text-muted-foreground">
          Stats and terms used across Hitters, Pitchers, and props.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Terms</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <GlossaryItem
              term="HR"
              definition="Home runs — total home runs hit (or allowed for pitchers)."
            />
            <GlossaryItem
              term="PA"
              definition="Plate appearances — times the hitter comes to the plate."
            />
            <GlossaryItem
              term="HR/PA"
              definition="Home run rate — HR per plate appearance."
            />
            <GlossaryItem
              term="ISO"
              definition="Isolated power — SLG minus AVG; raw extra-base power."
            />
            <GlossaryItem
              term="SLG"
              definition="Slugging percentage — total bases per at-bat."
            />
            <GlossaryItem
              term="AVG"
              definition="Batting average — hits per at-bat."
            />
            <GlossaryItem
              term="OBP"
              definition="On-base percentage — times reached base per PA."
            />
            <GlossaryItem
              term="L14"
              definition="Last ~14 days — recent performance window."
            />
            <GlossaryItem
              term="Split"
              definition="Performance vs left- or right-handed pitching."
            />
            <GlossaryItem
              term="Park factor"
              definition="Park effect on run scoring (above 1 tends to favor hitters)."
            />
            <GlossaryItem
              term="ERA"
              definition="Earned run average — earned runs per nine innings (pitchers)."
            />
            <GlossaryItem
              term="HR/9"
              definition="Home runs allowed per nine innings (pitchers)."
            />
            <GlossaryItem
              term="K/9, BB/9"
              definition="Strikeouts or walks per nine innings (pitchers)."
            />
            <GlossaryItem
              term="GB%"
              definition="Ground ball rate — share of batted balls on the ground (pitchers)."
            />
            <GlossaryItem
              term="Best odds"
              definition="Strongest price we show across sportsbooks for that market."
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function GlossaryItem({
  term,
  definition,
}: {
  term: string;
  definition: string;
}) {
  return (
    <div className="p-3 rounded-lg bg-muted/50">
      <div className="font-mono font-medium text-sm">{term}</div>
      <div className="text-sm text-muted-foreground mt-1">{definition}</div>
    </div>
  );
}
