"""Migration 0004: configurable room capacity + room default rent.

Revision ID: 0004_room_capacity_rent
Revises: 0003_extra_charges
"""

import sqlalchemy as sa
from alembic import op

revision = "0004_room_capacity_rent"
down_revision = "0003_extra_charges"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """Add seat_count and default_rent to rooms (only when missing).

    seat_count is an explicit capacity override: when set, seats are
    created from it (1-12) instead of the 2/3/4 room_type. NULL means
    "derive from room_type", so every existing room keeps working.
    default_rent is the room's standard monthly rent, used to prefill
    the Add Resident form; NULL means "no default, type it in".
    """
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    cols = {c["name"] for c in inspector.get_columns("rooms")}
    if "seat_count" not in cols:
        op.add_column("rooms", sa.Column("seat_count", sa.Integer(), nullable=True))
    if "default_rent" not in cols:
        op.add_column("rooms", sa.Column("default_rent", sa.Integer(), nullable=True))


def downgrade() -> None:
    """Drop seat_count and default_rent from rooms (only when present)."""
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    cols = {c["name"] for c in inspector.get_columns("rooms")}
    if "seat_count" in cols:
        op.drop_column("rooms", "seat_count")
    if "default_rent" in cols:
        op.drop_column("rooms", "default_rent")
