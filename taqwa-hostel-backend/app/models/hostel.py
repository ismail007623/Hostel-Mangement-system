"""Hostel model. One row per hostel (Taqwa in Phase 1, more in SaaS).

Settings (rent duration, grace days, security standard) live on the
hostel row so each hostel can have its own values later. Phase 9
added the wider settings surface: public info, rent defaults,
notice period, default extra amounts and policy texts. Payment
accounts and the settings audit log live in their own tables.
"""

import json

from sqlalchemy import Column, DateTime, Integer, String, Text, func

from app.core.database import Base


class Hostel(Base):
    """A hostel, e.g. Taqwa Boys Hostel."""

    __tablename__ = "hostels"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(200), nullable=False, unique=True)
    slug = Column(String(200), nullable=False, unique=True)
    address = Column(String(500), nullable=True)
    contact_phone = Column(String(20), nullable=True)
    description = Column(Text, nullable=True)
    email = Column(String(200), nullable=True)
    whatsapp_number = Column(String(20), nullable=True)
    logo_url = Column(String(500), nullable=True)
    facilities = Column(Text, nullable=True)
    image_urls = Column(Text, nullable=True)
    rent_duration_days = Column(Integer, nullable=False, default=30)
    grace_days = Column(Integer, nullable=False, default=3)
    security_standard = Column(Integer, nullable=False, default=10000)
    default_monthly_rent = Column(Integer, nullable=False, default=8000)
    notice_period_days = Column(Integer, nullable=False, default=30)
    default_ac_amount = Column(Integer, nullable=False, default=0)
    default_cooler_amount = Column(Integer, nullable=False, default=0)
    default_geyser_amount = Column(Integer, nullable=False, default=0)
    rules_text = Column(Text, nullable=True)
    admission_requirements = Column(Text, nullable=True)
    payment_policy = Column(Text, nullable=True)
    notice_policy = Column(Text, nullable=True)
    security_terms = Column(Text, nullable=True)
    hostel_timings = Column(Text, nullable=True)
    checkout_rules = Column(Text, nullable=True)
    refund_policy = Column(Text, nullable=True)
    deduction_policy = Column(Text, nullable=True)
    final_month_policy = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    def facilities_list(self) -> list[str]:
        """Facilities as a list (stored as a JSON array)."""
        try:
            data = json.loads(self.facilities or "[]")
            return [str(item) for item in data if isinstance(data, list) and str(item).strip()]
        except (ValueError, TypeError):
            return []

    def image_url_list(self) -> list[str]:
        """Photo links as a list (stored as a JSON array)."""
        try:
            data = json.loads(self.image_urls or "[]")
            return [str(item) for item in data if isinstance(data, list) and str(item).strip()]
        except (ValueError, TypeError):
            return []
