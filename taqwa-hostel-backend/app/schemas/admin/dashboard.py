"""Admin dashboard response schemas."""

from pydantic import BaseModel, Field


class DashboardPeriod(BaseModel):
    """Calendar month window for financial KPIs."""

    from_: str = Field(alias="from")
    to: str
    label: str

    model_config = {"populate_by_name": True}


class DashboardResponse(BaseModel):
    """Full admin dashboard snapshot."""

    total_residents: int
    total_seats: int
    vacant_seats: int
    occupied_seats: int
    total_buildings: int
    total_rooms: int
    paid_this_month: int
    paid_amount_this_month: int
    due_count: int
    overdue_count: int
    new_residents_this_month: int
    departed_residents_this_month: int
    occupancy_rate: int | None
    period: dict
    total_expected: int
    collected: int
    pending: int
    overdue: int
    pending_applications_count: int
    pending_payments_count: int
    pending_edit_requests_count: int


class MonthlySeriesPoint(BaseModel):
    """One month in the analytics series."""

    key: str
    label: str
    new_residents: int
    departed_residents: int
    rent_collected: int


class MonthlySeriesResponse(BaseModel):
    """Last N months of resident and rent trends."""

    months: list[MonthlySeriesPoint]


class ActivityItem(BaseModel):
    """One recent activity row."""

    id: str
    type: str
    title: str
    detail: str
    at: str
    href: str


class RecentActivityResponse(BaseModel):
    """Merged recent administrative activity."""

    items: list[ActivityItem]
