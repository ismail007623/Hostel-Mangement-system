"""Migration 0010: resident portal data.

Adds the lifecycle dates the portal displays for On Notice and
Checked Out residents (notice_date, expected_checkout_date,
checkout_date — all nullable; no admin workflow sets them yet) and
creates resident_transfers, the history of seat moves an admin
makes with the transfer endpoint. Transfers made before this
migration have no rows and cannot be backfilled.
"""

from alembic import op
import sqlalchemy as sa


revision = "0010_resident_portal"
down_revision = "0009_hostel_settings"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """Add lifecycle dates and the transfer history table."""
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing = {c["name"] for c in inspector.get_columns("residents")}
    with op.batch_alter_table("residents", schema=None) as batch_op:
        if "notice_date" not in existing:
            batch_op.add_column(sa.Column("notice_date", sa.Date(), nullable=True))
        if "expected_checkout_date" not in existing:
            batch_op.add_column(sa.Column("expected_checkout_date", sa.Date(), nullable=True))
        if "checkout_date" not in existing:
            batch_op.add_column(sa.Column("checkout_date", sa.Date(), nullable=True))
    if "resident_transfers" not in inspector.get_table_names():
        op.create_table(
            "resident_transfers",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("resident_id", sa.Integer(), nullable=False),
            sa.Column("hostel_id", sa.Integer(), nullable=False),
            sa.Column("from_building_name", sa.String(length=200), nullable=True),
            sa.Column("from_room_number", sa.String(length=50), nullable=True),
            sa.Column("from_seat_label", sa.String(length=20), nullable=True),
            sa.Column("to_building_name", sa.String(length=200), nullable=True),
            sa.Column("to_room_number", sa.String(length=50), nullable=True),
            sa.Column("to_seat_label", sa.String(length=20), nullable=True),
            sa.Column("transferred_by", sa.Integer(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=True),
            sa.ForeignKeyConstraint(["hostel_id"], ["hostels.id"]),
            sa.ForeignKeyConstraint(["resident_id"], ["residents.id"]),
            sa.ForeignKeyConstraint(["transferred_by"], ["users.id"]),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_resident_transfers_resident", "resident_transfers", ["resident_id"])
        op.create_index("ix_resident_transfers_hostel", "resident_transfers", ["hostel_id"])


def downgrade() -> None:
    """Drop the transfer table and the lifecycle dates."""
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "resident_transfers" in inspector.get_table_names():
        existing_indexes = {i["name"] for i in inspector.get_indexes("resident_transfers")}
        for idx in ("ix_resident_transfers_hostel", "ix_resident_transfers_resident"):
            if idx in existing_indexes:
                op.drop_index(idx, table_name="resident_transfers")
        op.drop_table("resident_transfers")
    existing = {c["name"] for c in inspector.get_columns("residents")}
    with op.batch_alter_table("residents", schema=None) as batch_op:
        for col in ("notice_date", "expected_checkout_date", "checkout_date"):
            if col in existing:
                batch_op.drop_column(col)
