"""Migration 0008: profile edit review audit fields.

Adds ``reviewed_at`` (when the admin approved or rejected the request)
and ``request_reason`` (the resident's own reason for asking, kept
separate from ``reason``, which stores the rejection reason) to the
profile_edit_requests table.
"""

from alembic import op
import sqlalchemy as sa


revision = "0008_profile_edit_review"
down_revision = "0007_payment_receipts_reversals"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """Add the review audit columns."""
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing = {c["name"] for c in inspector.get_columns("profile_edit_requests")}
    with op.batch_alter_table("profile_edit_requests", schema=None) as batch_op:
        if "reviewed_at" not in existing:
            batch_op.add_column(sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True))
        if "request_reason" not in existing:
            batch_op.add_column(sa.Column("request_reason", sa.String(length=500), nullable=True))


def downgrade() -> None:
    """Drop the review audit columns."""
    with op.batch_alter_table("profile_edit_requests", schema=None) as batch_op:
        batch_op.drop_column("request_reason")
        batch_op.drop_column("reviewed_at")
