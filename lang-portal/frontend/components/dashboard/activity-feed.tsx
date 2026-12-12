"use client"

import { useRecentActivities } from "@/hooks/api/useDashboard"
import { RecentActivity } from "@/types/api"

// Map activity types to human-readable titles
const activityTitles: Record<string, string> = {
  "quiz": "Grammar Quiz",
  "flashcards": "Studied Flashcards",
  "chat": "Chat Practice",
  "drawing": "Practiced Writing",
  "speech": "Speech Practice",
  "agent": "Learning Resources",
  "achievement": "Earned Achievement",
  "word_builder": "Word Builder",
}

// Helper function to format relative time
function formatRelativeTime(dateString: string): string {
  // Handle empty or null dates
  if (!dateString) return "Unknown date";

  // Try to parse the date string
  let date: Date;
  try {
    date = new Date(dateString);

    // Check if date is invalid
    if (isNaN(date.getTime())) {
      return "Invalid date";
    }
  } catch (e) {
    return "Invalid date format";
  }

  const now = new Date();
  const diffInMilliseconds = now.getTime() - date.getTime();
  const diffInSeconds = Math.floor(diffInMilliseconds / 1000);

  // If less than a minute, show seconds
  if (diffInSeconds < 60) {
    return diffInSeconds <= 5 ? 'Just now' : `${diffInSeconds} seconds ago`;
  }

  const diffInMinutes = Math.floor(diffInSeconds / 60);
  // If less than an hour, show minutes
  if (diffInMinutes < 60) {
    return `${diffInMinutes} ${diffInMinutes === 1 ? 'minute' : 'minutes'} ago`;
  }

  const diffInHours = Math.floor(diffInMinutes / 60);
  // If less than a day, show hours
  if (diffInHours < 24) {
    return `${diffInHours} ${diffInHours === 1 ? 'hour' : 'hours'} ago`;
  }

  const diffInDays = Math.floor(diffInHours / 24);
  // If less than a week, show days
  if (diffInDays < 7) {
    return diffInDays === 1 ? 'Yesterday' : `${diffInDays} days ago`;
  }

  // Otherwise show the actual date
  const options: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  };
  return date.toLocaleDateString(undefined, options);
}

interface ActivityDisplayItem {
  id: number;
  title: string;
  description: string;
  time: string;
}

export function ActivityFeed() {
  const { data, isLoading, error } = useRecentActivities(10);

  // Transform API data to display format
  const activities: ActivityDisplayItem[] = data?.items?.map((activity: RecentActivity) => {
    const activityType = activity.type || "flashcards";
    return {
      id: activity.id,
      title: activityTitles[activityType] || "Study Session",
      description: activity.description || activity.name || "",
      time: formatRelativeTime(activity.created_at),
    };
  }) || [];

  if (isLoading) {
    return <p className="px-6 py-5 text-sm text-muted-foreground">Loading activity…</p>;
  }

  if (error) {
    return <p className="px-6 py-5 text-sm text-muted-foreground">Couldn&apos;t load recent activity.</p>;
  }

  if (activities.length === 0) {
    return <p className="px-6 py-5 text-sm text-muted-foreground">No activity yet.</p>;
  }

  return (
    <ul className="divide-y">
      {activities.map((activity) => (
        <li key={activity.id} className="flex items-baseline justify-between gap-4 px-6 py-3">
          <div className="min-w-0">
            <p className="text-sm font-medium">{activity.title}</p>
            {activity.description && (
              <p className="truncate text-sm text-muted-foreground">{activity.description}</p>
            )}
          </div>
          <time className="shrink-0 text-xs text-muted-foreground tabular-nums">{activity.time}</time>
        </li>
      ))}
    </ul>
  )
}
