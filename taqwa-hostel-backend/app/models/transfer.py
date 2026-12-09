"""Resident transfer history.

One row per seat move an admin makes. The from/to labels are stored
as plain text at transfer time so the history stays readable even if
rooms are later renamed or deleted. Transfers made before migration
0010 have no rows and cannot be backfilled.
"""

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, func

from app.core.database import Base


class ResidentTransfer(Base):
    """A resident moved from one seat to another."""

    __tablename__ = "resident_transfers"

    id = Column(Integer, primary_key=True, index=True)
    resident_id = Column(Integer, ForeignKey("residents.id"), nullable=False, index=True)
    hostel_id = Column(Integer, ForeignKey("hostels.id"), nullable=False, index=True)
    from_building_name = Column(String(200), nullable=True)
    from_room_number = Column(String(50), nullable=True)
    from_seat_label = Column(String(20), nullable=True)
    to_building_name = Column(String(200), nullable=True)
    to_room_number = Column(String(50), nullable=True)
    to_seat_label = Column(String(20), nullable=True)
    transferred_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
