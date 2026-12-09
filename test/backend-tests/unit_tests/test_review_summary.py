from datetime import datetime, timezone
from uuid import uuid4

from entity.ReviewLog import Rating, ReviewLog
from use_case.review.review_summary import resolve_timezone, summarize_reviews


def log(when, rating=Rating.GOOD):
    return ReviewLog(
        id=uuid4(),
        user_id=uuid4(),
        card_id=uuid4(),
        rating=rating,
        reviewed_at=when,
        previous_interval=0,
        next_interval=1,
    )


def test_reviews_are_grouped_by_day_oldest_first_with_again_counted():
    logs = [
        log(datetime(2026, 12, 9, 15, 0, tzinfo=timezone.utc), Rating.AGAIN),
        log(datetime(2026, 12, 7, 10, 0, tzinfo=timezone.utc)),
        log(datetime(2026, 12, 9, 16, 0, tzinfo=timezone.utc), Rating.EASY),
    ]

    assert summarize_reviews(logs) == [
        {"date": "2026-12-07", "reviews": 1, "again": 0},
        {"date": "2026-12-09", "reviews": 2, "again": 1},
    ]


def test_days_follow_the_users_time_zone():
    # 03:00 UTC on Dec 10 is still the evening of Dec 9 in Chicago
    logs = [log(datetime(2026, 12, 10, 3, 0, tzinfo=timezone.utc))]

    assert summarize_reviews(logs, resolve_timezone("America/Chicago"))[0]["date"] == "2026-12-09"
    assert summarize_reviews(logs, timezone.utc)[0]["date"] == "2026-12-10"


def test_times_saved_without_a_zone_are_read_as_utc():
    logs = [log(datetime(2026, 12, 10, 3, 0))]

    assert summarize_reviews(logs, resolve_timezone("America/Chicago"))[0]["date"] == "2026-12-09"


def test_an_unknown_or_missing_time_zone_falls_back_to_utc():
    assert resolve_timezone("Not/AZone") is timezone.utc
    assert resolve_timezone(None) is timezone.utc
    assert resolve_timezone("") is timezone.utc


def test_no_reviews_gives_no_days():
    assert summarize_reviews([]) == []
