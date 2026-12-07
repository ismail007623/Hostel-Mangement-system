"""Migration 0005: application review fields.

Revision ID: 0005_application_review
Revises: 0004_room_capacity_rent
"""

import sqlalchemy as sa
from alembic import op

revision = "0005_application_review"
down_revision = "0004_room_capacity_rent"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """Add reviewed_at and preferred_room_type to applications.

    reviewed_at is when the admin approved or rejected the
    application (NULL while pending). preferred_room_type is the
    applicant's optional room-size preference (e.g. "3-seater").
    """
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    cols = {c["name"] for c in inspector.get_columns("applications")}
    if "reviewed_at" not in cols:
        op.add_column("applications", sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True))
    if "preferred_room_type" not in cols:
        op.add_column("applications", sa.Column("preferred_room_type", sa.String(20), nullable=True))


def downgrade() -> None:
    """Drop reviewed_at and preferred_room_type from applications."""
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    cols = {c["name"] for c in inspector.get_columns("applications")}
    if "reviewed_at" in cols:
        op.drop_column("applications", "reviewed_at")
    if "preferred_room_type" in cols:
        op.drop_column("applications", "preferred_room_type")
