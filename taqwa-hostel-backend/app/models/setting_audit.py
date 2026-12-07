"""Settings audit log (Phase 10).

One row per changed setting field: who changed it, when, and the old
and new values. Financial and sensitive sections (rent, security,
payment accounts, account) are audited; the language preference is a
browser setting and is not audited.
"""

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text, func

from app.core.database import Base


class SettingAuditLog(Base):
    """A single changed setting field."""

    __tablename__ = "setting_audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    hostel_id = Column(Integer, ForeignKey("hostels.id"), nullable=False, index=True)
    admin_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    section = Column(String(50), nullable=False)
    field = Column(String(100), nullable=False)
    old_value = Column(Text, nullable=True)
    new_value = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
