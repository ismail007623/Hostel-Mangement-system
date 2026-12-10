"""Migration 0011: room facilities — AC / cooler / geyser flags.

Revision ID: 0011_room_facilities
Revises: 0010_resident_portal
"""

import sqlalchemy as sa
from alembic import op

revision = "0011_room_facilities"
down_revision = "0010_resident_portal"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """Add has_ac / has_cooler / has_geyser to rooms (only when missing).

    These mark what is installed in the room itself (a room property),
    separate from the per-resident extra charges (AC/cooler/geyser
    money a resident pays). Existing rooms get False for all three.
    """
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    cols = {c["name"] for c in inspector.get_columns("rooms")}
    for name in ("has_ac", "has_cooler", "has_geyser"):
        if name not in cols:
            op.add_column(
                "rooms",
                sa.Column(name, sa.Boolean(), nullable=False, server_default=sa.false()),
            )


def downgrade() -> None:
    """Drop has_ac / has_cooler / has_geyser from rooms (only when present)."""
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    cols = {c["name"] for c in inspector.get_columns("rooms")}
    for name in ("has_ac", "has_cooler", "has_geyser"):
        if name in cols:
            op.drop_column("rooms", name)
