from datetime import datetime, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from entity.ReviewLog import Rating, ReviewLog


def resolve_timezone(name: str | None):
    """The user's time zone from its IANA name (e.g. 'America/Chicago').
    An empty or unknown name falls back to UTC instead of failing."""
    if not name:
        return timezone.utc
    try:
        return ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError):
        return timezone.utc


def summarize_reviews(logs: list[ReviewLog], tz=timezone.utc) -> list[dict]:
    """Groups a user's reviews by calendar day in their time zone.

    Returns one entry per day that has at least one review, oldest first:
        {"date": "2026-12-09", "reviews": 12, "again": 3}
    The profile page works out streaks, accuracy and the activity calendar
    from these daily totals.
    """
    days: dict[str, dict] = {}

    for log in logs:
        reviewed_at = log.reviewed_at
        # times saved without a zone are UTC
        if reviewed_at.tzinfo is None:
            reviewed_at = reviewed_at.replace(tzinfo=timezone.utc)

        day = reviewed_at.astimezone(tz).date().isoformat()
        entry = days.setdefault(day, {"date": day, "reviews": 0, "again": 0})
        entry["reviews"] += 1

        rating = log.rating.value if isinstance(log.rating, Rating) else str(log.rating)
        if rating == Rating.AGAIN.value:
            entry["again"] += 1

    return [days[day] for day in sorted(days)]


def today_in(tz) -> str:
    return datetime.now(tz).date().isoformat()
