"""Migration 0006: rent adjustments + cycle snapshots + cycle uniqueness.

Revision ID: 0006_rent_adjustments
Revises: 0005_application_review
"""

import sqlalchemy as sa
from alembic import op

revision = "0006_rent_adjustments"
down_revision = "0005_application_review"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """Add the rent_adjustments table, snapshot columns on rent_cycles,
    and a uniqueness guard so the same resident can never get two
    cycles starting on the same day (duplicate-generation guard)."""
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())
    if "rent_adjustments" not in tables:
        op.create_table(
            "rent_adjustments",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("resident_id", sa.Integer(), sa.ForeignKey("residents.id"), nullable=False),
            sa.Column("rent_cycle_id", sa.Integer(), sa.ForeignKey("rent_cycles.id"), nullable=True),
            sa.Column("hostel_id", sa.Integer(), sa.ForeignKey("hostels.id"), nullable=False),
            # Signed rupees: positive = extra charge, negative = discount.
            sa.Column("amount", sa.Integer(), nullable=False),
            sa.Column("kind", sa.String(20), nullable=False),
            sa.Column("reason", sa.String(500), nullable=False),
            sa.Column("effective_date", sa.Date(), nullable=False),
            sa.Column("created_by", sa.Integer(), sa.ForeignKey("users.id"), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        )
        op.create_index("ix_rent_adjustments_cycle", "rent_adjustments", ["rent_cycle_id"])
        op.create_index("ix_rent_adjustments_resident", "rent_adjustments", ["resident_id"])

    cols = {c["name"] for c in inspector.get_columns("rent_cycles")}
    # Batch mode: SQLite cannot ALTER constraints, so the columns and
    # the uniqueness guard are added by recreating the table there.
    with op.batch_alter_table("rent_cycles") as batch:
        if "base_amount" not in cols:
            batch.add_column(sa.Column("base_amount", sa.Integer(), nullable=True))
        if "extras_amount" not in cols:
            batch.add_column(sa.Column("extras_amount", sa.Integer(), nullable=True))
        existing = {c["name"] for c in inspector.get_unique_constraints("rent_cycles")}
        if "uq_rent_cycle_resident_start" not in existing:
            batch.create_unique_constraint(
                "uq_rent_cycle_resident_start", ["resident_id", "start_date"]
            )

    # Backfill snapshots for cycles created before the columns existed:
    # base = the resident's current rent (best available), extras = rest.
    conn = op.get_bind()
    conn.execute(
        sa.text(
            "UPDATE rent_cycles SET base_amount = "
            "(SELECT monthly_rent FROM residents WHERE residents.id = rent_cycles.resident_id), "
            "extras_amount = total_amount - "
            "(SELECT monthly_rent FROM residents WHERE residents.id = rent_cycles.resident_id) "
            "WHERE base_amount IS NULL"
        )
    )


def downgrade() -> None:
    """Drop the uniqueness guard, snapshot columns and the table."""
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    cols = {c["name"] for c in inspector.get_columns("rent_cycles")}
    existing = {c["name"] for c in inspector.get_unique_constraints("rent_cycles")}
    with op.batch_alter_table("rent_cycles") as batch:
        if "uq_rent_cycle_resident_start" in existing:
            batch.drop_constraint("uq_rent_cycle_resident_start", type_="unique")
        if "base_amount" in cols:
            batch.drop_column("base_amount")
        if "extras_amount" in cols:
            batch.drop_column("extras_amount")
    if "rent_adjustments" in set(inspector.get_table_names()):
        op.drop_table("rent_adjustments")
